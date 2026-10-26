import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { PROJECT_DIR, fromRel } from './paths.mjs'
import { relToApp } from './apps.mjs'
import { scanFile } from './secrets.mjs'

const ANSI = /\x1b\[[0-9;?]*[A-Za-z]/g
const LINTABLE = /\.(?:[cm]?js|jsx|vue)$/
const SYNTAX_CHECKABLE = /\.[cm]?js$/

function run(cmd, args, { cwd = PROJECT_DIR, timeout = 600000, shell = false } = {}) {
  const started = Date.now()
  const r = spawnSync(cmd, args, {
    cwd,
    shell,
    timeout,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    windowsHide: true,
    env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1', CI: '1' },
  })
  const output = `${r.stdout || ''}${r.stderr || ''}${r.error ? `\n${r.error.message}` : ''}`.replace(ANSI, '')
  return { ok: r.status === 0, code: r.status, ms: Date.now() - started, output }
}

function tail(text, n = 30) {
  return text.trim().split(/\r?\n/).slice(-n).join('\n')
}

function result(name, app, status, summary, { ms = 0, detail = '' } = {}) {
  return { name, app: app?.name ?? null, status, summary, ms, detail }
}

function vitestSummary(output) {
  return output.split(/\r?\n/).filter((l) => /^\s*(Test Files|Tests)\s/.test(l)).map((l) => l.trim()).join(' · ')
}

export function secretCheck(files, opts) {
  const findings = []
  // .env é o lugar certo para segredos; sua proteção é não ser commitado (forbiddenCommitPaths).
  for (const rel of files.filter((f) => !opts.policy.secretAllowPathRe.test(f))) {
    for (const f of scanFile(fromRel(rel), opts)) findings.push(`${rel}:${f.line} (${f.id})`)
  }
  return findings.length
    ? result('secrets', null, 'fail', `${findings.length} possível(is) credencial(is)`, { detail: findings.join('\n') })
    : result('secrets', null, 'pass', `${files.length} arquivo(s) sem credenciais`)
}

export function syntaxCheck(files) {
  const targets = files.filter((f) => SYNTAX_CHECKABLE.test(f) && existsSync(fromRel(f)))
  if (!targets.length) return result('syntax', null, 'skip', 'nenhum arquivo JS')
  const errors = []
  let ms = 0
  for (const rel of targets) {
    const r = run(process.execPath, ['--check', fromRel(rel)])
    ms += r.ms
    if (!r.ok) errors.push(`${rel}\n${tail(r.output, 8)}`)
  }
  return errors.length
    ? result('syntax', null, 'fail', `${errors.length} arquivo(s) com erro de sintaxe`, { ms, detail: errors.join('\n\n') })
    : result('syntax', null, 'pass', `${targets.length} arquivo(s)`, { ms })
}

export function lint(app, files = null) {
  if (!app.tools?.eslint) return result('lint', app, 'skip', 'ESLint não instalado neste app')
  const targets = files ? files.filter((f) => LINTABLE.test(f) && existsSync(fromRel(f))).map((f) => relToApp(f, app)) : ['.']
  if (!targets.length) return result('lint', app, 'skip', 'nenhum arquivo lintável')
  const r = run(process.execPath, [app.tools.eslint, '--no-warn-ignored', ...targets], { cwd: app.dir })
  const scope = files ? `${targets.length} arquivo(s)` : 'app inteiro'
  return r.ok
    ? result('lint', app, 'pass', scope, { ms: r.ms })
    : result('lint', app, 'fail', `erros de lint (${scope})`, { ms: r.ms, detail: tail(r.output, 40) })
}

export function tests(app, { relatedTo = null } = {}) {
  if (!app.tools?.vitest) {
    return app.scripts?.test
      ? result('tests', app, 'skip', 'script test existe mas Vitest não foi detectado — rode manualmente')
      : result('tests', app, 'skip', 'app sem testes automatizados')
  }
  const args = relatedTo
    ? [app.tools.vitest, 'related', '--run', '--passWithNoTests', ...relatedTo.map((f) => relToApp(f, app))]
    : [app.tools.vitest, 'run']
  const r = run(process.execPath, args, { cwd: app.dir })
  const summary = vitestSummary(r.output) || (relatedTo ? 'testes relacionados' : 'suíte completa')
  return r.ok
    ? result(relatedTo ? 'tests-related' : 'tests', app, 'pass', summary, { ms: r.ms })
    : result(relatedTo ? 'tests-related' : 'tests', app, 'fail', summary || 'falhou', { ms: r.ms, detail: tail(r.output, 50) })
}

export function build(app) {
  if (!app.tools?.vite) return result('build', app, 'skip', 'app sem build')
  const r = run(process.execPath, [app.tools.vite, 'build', '--logLevel', 'warn'], { cwd: app.dir })
  return r.ok
    ? result('build', app, 'pass', 'vite build OK', { ms: r.ms })
    : result('build', app, 'fail', 'vite build falhou', { ms: r.ms, detail: tail(r.output, 40) })
}

export function audit(app) {
  const r = run('npm', ['audit', '--omit=dev', '--audit-level=high'], { cwd: app.dir, shell: true, timeout: 120000 })
  const line = r.output.split(/\r?\n/).find((l) => /vulnerabilit/i.test(l)) || ''
  // Informativo: vulnerabilidades pré-existentes não devem travar a tarefa (registradas em Known Issues).
  return result('audit', app, r.ok ? 'pass' : 'warn', line.trim() || (r.ok ? 'sem vulnerabilidades high+' : 'ver npm audit'), { ms: r.ms })
}

export function harnessTests() {
  const r = run(process.execPath, ['--test', '.claude/tests/*.test.mjs'])
  const summary = r.output.split(/\r?\n/).filter((l) => /^ℹ (tests|pass|fail) /.test(l)).map((l) => l.slice(2)).join(' · ')
  return r.ok
    ? result('harness-tests', null, 'pass', summary || 'OK', { ms: r.ms })
    : result('harness-tests', null, 'fail', summary || 'falhou', { ms: r.ms, detail: tail(r.output, 50) })
}
