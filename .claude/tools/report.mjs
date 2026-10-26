#!/usr/bin/env node
// Observability: responde "o que o Harness fez?" a partir dos logs — base factual do relatório de entrega.
//
//   node .claude/tools/report.mjs [--session <id>] [--since <ISO>] [--json]
//
// Padrão: sessão atual (CLAUDE_CODE_SESSION_ID) ou a mais recente do log.
import { parseArgs } from 'node:util'
import { readLog } from './lib/log.mjs'

const { values } = parseArgs({
  options: { session: { type: 'string' }, since: { type: 'string' }, json: { type: 'boolean', default: false } },
})

const activity = readLog('activity')
const session = values.session || process.env.CLAUDE_CODE_SESSION_ID || activity.at(-1)?.session || null
const since = values.since ? Date.parse(values.since) : 0
const mine = (r) => (!session || r.session === session) && Date.parse(r.ts) >= since

const acts = activity.filter(mine)
const validations = readLog('validations').filter(mine)
const guardrails = readLog('guardrails').filter(mine)
const commits = readLog('commits').filter(mine)

const count = (arr, key) => arr.reduce((m, x) => m.set(key(x), (m.get(key(x)) || 0) + 1), new Map())
const VERIFY_CMD = /\b(?:validate\.mjs|vitest|eslint|npm\s+(?:test|run\s+(?:test|lint|build))|vite\s+build|node\s+--(?:test|check)|curl)\b/

const report = {
  session,
  period: acts.length ? { from: acts[0].ts, to: acts.at(-1).ts } : null,
  tools: Object.fromEntries(count(acts, (a) => a.tool)),
  agents: acts.filter((a) => a.tool === 'Agent' || a.tool === 'Task').map((a) => a.target),
  skills: [...new Set(acts.filter((a) => a.tool === 'Skill').map((a) => a.target))],
  // failed: ferramenta que falhou (PostToolUseFailure) — edição não gravada não conta; comando que falhou é marcado.
  filesEdited: [...new Set(acts.filter((a) => ['Edit', 'Write', 'NotebookEdit'].includes(a.tool) && !a.failed).map((a) => a.target))],
  verificationCommands: acts
    .filter((a) => (a.tool === 'Bash' || a.tool === 'PowerShell') && VERIFY_CMD.test(a.target))
    .map((a) => (a.failed ? `[falhou] ${a.target}` : a.target)),
  validations: validations.map((v) => ({
    ts: v.ts,
    level: v.level,
    status: v.status,
    failed: v.checks.filter((c) => c.status === 'fail').map((c) => `${c.name}${c.app ? `[${c.app}]` : ''}`),
    notVerified: v.notVerified?.length || 0,
  })),
  guardrails: guardrails.map((g) => ({ ts: g.ts, decision: g.decision, rules: g.rules, target: g.target })),
  stopGateBlocks: acts.filter((a) => a.tool === 'StopGate').map((a) => a.target),
  commits: commits.map((c) => ({ hash: c.hash?.slice(0, 8), subject: c.subject, files: c.files?.length, precommitOk: c.precommit?.ok ?? null })),
}

if (values.json) {
  console.log(JSON.stringify(report, null, 2))
  process.exit(0)
}

const section = (title, lines) => console.log(`\n## ${title}\n${lines.length ? lines.join('\n') : '- (nenhum)'}`)
console.log(`# Harness — relatório de sessão\nSessão: ${session || '—'}\nPeríodo: ${report.period ? `${report.period.from} → ${report.period.to}` : '—'}`)
section('Tools', Object.entries(report.tools).map(([t, n]) => `- ${t}: ${n}`))
section('Agents', report.agents.map((a) => `- ${a}`))
section('Skills', report.skills.map((s) => `- ${s}`))
section('Arquivos alterados', report.filesEdited.map((f) => `- ${f}`))
section('Comandos de verificação', report.verificationCommands.map((c) => `- \`${c.split('\n')[0].slice(0, 160)}\``))
section(
  `Validações (${report.validations.length} tentativa(s))`,
  report.validations.map((v, i) => `${i + 1}. ${v.ts} · ${v.level} · ${v.status.toUpperCase()}${v.failed.length ? ` · falhas: ${v.failed.join(', ')}` : ''}${v.notVerified ? ` · NOT VERIFIED: ${v.notVerified}` : ''}`),
)
section('Guardrails acionados', report.guardrails.map((g) => `- ${g.decision.toUpperCase()} ${g.rules.join(', ')} — ${String(g.target).split('\n')[0].slice(0, 120)}`))
section('Stop gate', report.stopGateBlocks.map((b) => `- bloqueou: ${b}`))
section('Commits', report.commits.map((c) => `- ${c.hash} ${c.subject} (${c.files} arquivo(s), pre-commit: ${c.precommitOk === null ? '—' : c.precommitOk ? 'PASS' : 'FAIL'})`))
