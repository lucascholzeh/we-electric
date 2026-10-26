#!/usr/bin/env node
// Quality Gate runner: executa validações proporcionais ao risco e grava evidência auditável.
//
//   node .claude/tools/validate.mjs [--level quick|standard|full] [--app <nome>] [--base <ref>] [--json] [arquivos...]
//
//   quick    (LOW)    secrets + sintaxe + lint dos arquivos alterados + testes relacionados
//   standard (MEDIUM) quick + suíte completa e build dos apps afetados (regressão)          [padrão]
//   full     (HIGH)   standard + lint/testes/build de TODOS os apps + npm audit + testes do Harness
//
// Sem arquivos explícitos, valida: alterações do working tree ∪ edições desta sessão ∪ (--base...HEAD).
// O resultado alimenta o Stop gate (.claude/observability/state/last-validation.json).
import { existsSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { appForFile, detectApps } from './lib/apps.mjs'
import { audit, build, harnessTests, lint, secretCheck, syntaxCheck, tests } from './lib/checks.mjs'
import { changedFiles, filesSince } from './lib/git.mjs'
import { appendLog, readLog, readState, sessionStateName, writeState } from './lib/log.mjs'
import { fromRel, toPosix, toRel } from './lib/paths.mjs'
import { loadPolicy } from './lib/policy.mjs'
import { loadEnvSecrets } from './lib/secrets.mjs'

const LEVELS = ['quick', 'standard', 'full']
const HARNESS_CODE = /^\.claude\/(?:hooks|tools|tests)\/|^\.claude\/(?:guardrails\/policy|settings)\.json$/
const TEST_FILE = /\.(?:test|spec)\.[cm]?[jt]sx?$/

const { values, positionals } = parseArgs({
  options: {
    level: { type: 'string', default: 'standard' },
    app: { type: 'string', multiple: true, default: [] },
    base: { type: 'string' },
    json: { type: 'boolean', default: false },
    help: { type: 'boolean', short: 'h', default: false },
  },
  allowPositionals: true,
})

if (values.help || !LEVELS.includes(values.level)) {
  console.log('Uso: node .claude/tools/validate.mjs [--level quick|standard|full] [--app <nome>] [--base <ref>] [--json] [arquivos...]')
  process.exit(values.help ? 0 : 2)
}

const started = Date.now()
const level = values.level
const session = process.env.CLAUDE_CODE_SESSION_ID || null
const policy = loadPolicy()
const envSecrets = loadEnvSecrets(policy)
const apps = detectApps()

function candidateFiles() {
  if (positionals.length) return positionals.map((p) => toRel(p, process.cwd()) ?? toPosix(p))
  const set = new Set(changedFiles().map((f) => f.path))
  if (values.base) filesSince(values.base).forEach((f) => set.add(f))
  if (session) Object.keys(readState(sessionStateName(session), {}).edits || {}).forEach((f) => set.add(f))
  return [...set]
}

const files = candidateFiles().sort()
const existing = files.filter((f) => existsSync(fromRel(f)))

const affected = new Map()
for (const f of existing) {
  const app = appForFile(f, apps)
  if (app) affected.set(app, [...(affected.get(app) || []), f])
}
for (const name of values.app) {
  const app = apps.find((a) => a.name === name)
  if (!app) {
    console.error(`App desconhecido: ${name}. Disponíveis: ${apps.map((a) => a.name).join(', ')}`)
    process.exit(2)
  }
  if (!affected.has(app)) affected.set(app, [])
}
if (level === 'full') for (const app of apps) if (!affected.has(app)) affected.set(app, [])

const checks = []
const notVerified = []
checks.push(secretCheck(existing, { policy, envSecrets }))
checks.push(syntaxCheck(existing))

for (const [app, appFiles] of affected) {
  if (app.stack !== 'node') {
    notVerified.push(`${app.name}: stack ${app.stack} sem runner no Harness — rode ${app.hint}`)
    continue
  }
  const fullApp = level === 'full' || values.app.includes(app.name)
  checks.push(fullApp ? lint(app) : lint(app, appFiles))
  if (level === 'quick') {
    if (appFiles.length) checks.push(tests(app, { relatedTo: appFiles }))
  } else {
    checks.push(tests(app))
    if (app.tools.vite) checks.push(build(app))
  }
  if (level === 'full') checks.push(audit(app))
}
if (level === 'full' || existing.some((f) => HARNESS_CODE.test(f))) checks.push(harnessTests())

for (const mc of policy.raw.quality.manualChecks || []) {
  const re = new RegExp(mc.pattern, 'i')
  const hits = existing.filter((f) => !TEST_FILE.test(f) && re.test(f))
  if (hits.length) notVerified.push(`${mc.check} — ${hits.slice(0, 3).join(', ')}${hits.length > 3 ? ` +${hits.length - 3}` : ''}`)
}

const status = checks.some((c) => c.status === 'fail') ? 'fail' : 'pass'
const record = {
  ts: new Date().toISOString(),
  session,
  level,
  files,
  apps: [...affected.keys()].map((a) => a.name),
  status,
  checks: checks.map(({ detail: _d, ...c }) => c),
  notVerified,
  durationMs: Date.now() - started,
}
writeState('last-validation', record)
appendLog('validations', record)
const attempt = session ? readLog('validations').filter((v) => v.session === session).length : null

if (values.json) {
  console.log(JSON.stringify({ ...record, attempt, details: checks.filter((c) => c.detail).map((c) => ({ name: c.name, app: c.app, detail: c.detail })) }, null, 2))
} else {
  const shown = files.slice(0, 8).join(', ') + (files.length > 8 ? ` … +${files.length - 8}` : '')
  console.log(`Harness Quality Gate — nível: ${level}`)
  console.log(`Arquivos (${files.length}): ${shown || '—'}`)
  console.log(`Apps: ${record.apps.join(', ') || '—'}\n`)
  if (!files.length && !affected.size) console.log('Nada a validar: nenhuma alteração detectada.\n')
  for (const c of checks) {
    const label = `${c.name}${c.app ? ` [${c.app}]` : ''}`
    console.log(`  ${c.status.toUpperCase().padEnd(5)} ${label.padEnd(38)} ${c.summary}${c.ms ? `  (${(c.ms / 1000).toFixed(1)}s)` : ''}`)
    if (c.status === 'fail' && c.detail) console.log(c.detail.split('\n').map((l) => `        │ ${l}`).join('\n'))
  }
  if (notVerified.length) console.log(`\nNOT VERIFIED (exige validação manual ou declaração explícita):\n${notVerified.map((n) => `  - ${n}`).join('\n')}`)
  const loops = attempt ? ` · ${attempt}ª validação nesta sessão (referência para o controle de iteração: máx. ${policy.maxReviewLoops} ciclos FIX→TEST→REVIEW por tarefa)` : ''
  console.log(`\nResultado: ${status.toUpperCase()}${loops}`)
  console.log('Evidência: .claude/observability/logs/validations-*.jsonl · .claude/observability/state/last-validation.json')
}
process.exit(status === 'pass' ? 0 : 1)
