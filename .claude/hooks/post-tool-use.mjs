#!/usr/bin/env node
// PostToolUse: observabilidade (activity log), rastreio de edições para o Stop gate,
// verificação rápida de sintaxe, Scope Guardrail e registro de commits. PostToolUseFailure: só o activity log.
import { spawnSync } from 'node:child_process'
import { matchesAny } from '../tools/lib/glob.mjs'
import { head } from '../tools/lib/git.mjs'
import { postToolContext, runHook } from '../tools/lib/hook-io.mjs'
import { appendLog, readState, sessionStateName, writeState } from '../tools/lib/log.mjs'
import { toRel } from '../tools/lib/paths.mjs'
import { isGitCommit } from './pre-commit.mjs'
import { recordCommit } from './post-commit.mjs'

const SCOPE_TTL_MS = 24 * 60 * 60 * 1000
const SCOPE_EXEMPT = /^\.claude\/(?:observability|memory)\//

function target(tool, ti, cwd) {
  if (ti.file_path || ti.notebook_path) return toRel(ti.file_path || ti.notebook_path, cwd) ?? '(fora do projeto)'
  if (ti.command) return String(ti.command)
  if (tool === 'Agent' || tool === 'Task') return `${ti.subagent_type || 'general-purpose'}: ${ti.description || ''}`
  if (tool === 'Skill') return ti.skill || ti.name || ''
  return ''
}

function scopeWarning(rel) {
  const scope = readState('scope', null)
  if (!scope?.paths?.length || Date.now() - Date.parse(scope.ts) > SCOPE_TTL_MS) return null
  if (SCOPE_EXEMPT.test(rel) || matchesAny(rel, scope.paths)) return null
  return `⚠️ Scope Guardrail: ${rel} está fora do escopo planejado ("${scope.task}"). Se a mudança é NECESSÁRIA para a solução, rode \`node .claude/tools/scope.mjs add ${rel}\` e justifique no relatório. Se não é, reverta e registre como "Found but intentionally not changed".`
}

function quickSyntax(absPath, rel) {
  if (!/\.[cm]?js$/.test(rel)) return null
  const r = spawnSync(process.execPath, ['--check', absPath], { encoding: 'utf8', windowsHide: true })
  if (r.status === 0) return null
  return `❌ Erro de sintaxe em ${rel} (node --check):\n${(r.stderr || '').trim().split(/\r?\n/).slice(0, 6).join('\n')}`
}

runHook('post-tool-use', async (input) => {
  const tool = input.tool_name
  const ti = input.tool_input || {}
  const cwd = input.cwd || process.cwd()
  const session = input.session_id
  const failed = input.hook_event_name === 'PostToolUseFailure'

  appendLog('activity', { session, agent: input.agent_type || null, tool, target: target(tool, ti, cwd), ...(failed && { failed: true }) })
  // Ferramenta que falhou: só registra (Edit/Write não gravaram; arquivo alterado por shell o Stop gate acha pelo mtime).
  if (failed) return null

  const notes = []
  const name = sessionStateName(session)

  if (tool === 'Edit' || tool === 'Write' || tool === 'NotebookEdit') {
    const absPath = ti.file_path || ti.notebook_path
    const rel = toRel(absPath, cwd)
    if (rel) {
      const state = readState(name, { session, edits: {} })
      state.edits = { ...state.edits, [rel]: new Date().toISOString() }
      state.updatedAt = new Date().toISOString()
      writeState(name, state)
      notes.push(scopeWarning(rel), quickSyntax(absPath, rel))
    }
  }

  if ((tool === 'Bash' || tool === 'PowerShell') && isGitCommit(ti.command)) {
    const state = readState(name, {})
    const now = head()
    if (now && now !== state.headBefore) recordCommit({ sessionId: session, precommit: state.precommit })
  }

  const text = notes.filter(Boolean).join('\n\n')
  return text ? postToolContext(text) : null
})
