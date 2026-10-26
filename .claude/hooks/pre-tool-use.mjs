#!/usr/bin/env node
// PreToolUse: guardrails mecânicos antes de Bash/PowerShell e de escritas em arquivo.
// deny → bloqueia; ask → força confirmação do usuário (mesmo com permissão liberada); sem saída → fluxo normal.
import { existsSync, readFileSync } from 'node:fs'
import { applyEdit, evaluateCommand, evaluateFileChange, formatReason } from '../tools/lib/guards.mjs'
import { head } from '../tools/lib/git.mjs'
import { preToolDecision, runHook } from '../tools/lib/hook-io.mjs'
import { appendLog, readState, sessionStateName, writeState } from '../tools/lib/log.mjs'
import { toRel } from '../tools/lib/paths.mjs'
import { loadPolicy } from '../tools/lib/policy.mjs'
import { loadEnvSecrets } from '../tools/lib/secrets.mjs'
import { isGitCommit, runPreCommit } from './pre-commit.mjs'

function readCurrent(absPath) {
  try {
    return existsSync(absPath) ? readFileSync(absPath, 'utf8') : ''
  } catch {
    return ''
  }
}

function evaluateWrite(tool, input, ctx) {
  const absPath = input.file_path || input.notebook_path
  const rel = toRel(absPath, ctx.cwd)
  const current = readCurrent(absPath)
  if (tool === 'Write') return evaluateFileChange({ rel, currentContent: current, nextContent: input.content ?? '' }, ctx)
  if (tool === 'Edit') {
    return evaluateFileChange(
      { rel, currentContent: current, nextContent: applyEdit(current, input), insertedText: input.new_string ?? '' },
      ctx,
    )
  }
  return evaluateFileChange({ rel, currentContent: current, insertedText: input.new_source ?? '' }, ctx)
}

function precommit(command, sessionId, cwd) {
  const r = runPreCommit(command, cwd)
  const name = sessionStateName(sessionId)
  const state = readState(name, {})
  state.precommit = { ts: new Date().toISOString(), ok: r.ok, files: r.files, checks: r.checks }
  state.headBefore = head()
  writeState(name, state)
  if (r.ok) return null
  return {
    decision: 'deny',
    hits: [{ id: 'pre-commit', guardrail: 'git', decision: 'deny', reason: `Pre-commit falhou:\n${r.problems.join('\n\n')}\nCorrija e tente de novo. Não contorne (--no-verify, suppressions, .skip) para passar.` }],
  }
}

// Início da sessão (1º comando de shell): o Stop gate usa para achar código alterado via Bash/PowerShell.
function markSessionStart(sessionId) {
  const name = sessionStateName(sessionId)
  const state = readState(name, {})
  if (!state.startedAt) writeState(name, { ...state, startedAt: new Date().toISOString() })
}

runHook('pre-tool-use', async (input) => {
  const tool = input.tool_name
  const ti = input.tool_input || {}
  const policy = loadPolicy()
  const ctx = { policy, envSecrets: loadEnvSecrets(policy), cwd: input.cwd || process.cwd() }

  let result
  if (tool === 'Bash' || tool === 'PowerShell') {
    markSessionStart(input.session_id)
    result = evaluateCommand(ti.command, { ...ctx, shell: tool })
    if (result.decision !== 'deny' && isGitCommit(ti.command)) result = precommit(ti.command, input.session_id, ctx.cwd) || result
  } else if (tool === 'Edit' || tool === 'Write' || tool === 'NotebookEdit') {
    result = evaluateWrite(tool, ti, ctx)
  } else {
    return null
  }

  if (result.decision === 'allow') return null
  try {
    appendLog('guardrails', {
      session: input.session_id,
      tool,
      decision: result.decision,
      rules: result.hits.map((h) => h.id),
      target: ti.file_path ? toRel(ti.file_path, ctx.cwd) : String(ti.command || ''),
    })
  } catch (err) {
    // A decisão vale mesmo sem log.
    process.stderr.write(`[harness:pre-tool-use] log de guardrails falhou: ${err?.message || err}\n`)
  }
  return preToolDecision(result.decision, formatReason(result))
}, {
  // Fail-closed (ADR-006): sem avaliação das regras, o usuário confirma.
  onError: (message) => preToolDecision('ask', `${message}\nGuardrails indisponíveis nesta chamada: aprove só se souber o que ela faz.`),
})
