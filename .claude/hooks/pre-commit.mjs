#!/usr/bin/env node
// Pre-commit do Harness: roda quando o Claude executa `git commit` (via pre-tool-use) ou manualmente:
//   node .claude/hooks/pre-commit.mjs            → checa o que está staged
import { existsSync, statSync } from 'node:fs'
import path from 'node:path'
import { appForFile, detectApps } from '../tools/lib/apps.mjs'
import { harnessTests, lint, secretCheck, tests } from '../tools/lib/checks.mjs'
import { changedFiles, stagedFiles, trackedModifiedFiles } from '../tools/lib/git.mjs'
import { isForbiddenCommitPath, segmentsWithCwd, shellPath } from '../tools/lib/guards.mjs'
import { PROJECT_DIR, fromRel, isMain, toRel } from '../tools/lib/paths.mjs'
import { loadPolicy } from '../tools/lib/policy.mjs'
import { loadEnvSecrets } from '../tools/lib/secrets.mjs'

// git [opções globais] commit — tolera --no-pager, -c k=v, --git-dir <dir>, git.exe (com caminho/aspas) e maiúsculas.
const GIT_COMMIT_RE = /\bgit(?:\.exe)?['"]?(?:\s+(?:-[Cc]\s+(?:"[^"]*"|'[^']*'|\S+)|--(?:git-dir|work-tree|namespace|super-prefix|config-env)\s+(?:"[^"]*"|'[^']*'|\S+)|-{1,2}[\w-]+(?:=\S*)?))*\s+commit\b/i

export function isGitCommit(command) {
  return GIT_COMMIT_RE.test(String(command ?? ''))
}

const GIT_GLOBAL_WITH_VALUE = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--super-prefix', '--config-env'])
const COMMIT_LONG_WITH_VALUE = new Set(['--message', '--file', '--reuse-message', '--reedit-message', '--author', '--date', '--template', '--fixup', '--squash', '--cleanup', '--trailer'])

function withoutRedirections(args) {
  const out = []
  for (let i = 0; i < args.length; i++) {
    if (!/^\d*[<>]/.test(args[i])) out.push(args[i])
    else if (/^\d*[<>]+$/.test(args[i])) i++ // alvo do redirecionamento na próxima palavra
  }
  return out
}

// `[VAR=x] git [opções globais] <sub> <args>` → { sub, args, cwd } (cwd ajustado por -C).
function parseGit(words, cwd) {
  let i = 0
  while (/^[A-Za-z_]\w*=/.test(words[i] ?? '')) i++
  if (!/^(?:.*[\\/])?git(?:\.exe)?$/i.test(words[i] ?? '')) return null
  let dir = cwd
  for (i++; i < words.length && words[i].startsWith('-'); i++) {
    if (!GIT_GLOBAL_WITH_VALUE.has(words[i])) continue
    if (words[i] === '-C') dir = path.resolve(dir, shellPath(words[i + 1] ?? ''))
    i++
  }
  return i < words.length ? { sub: words[i].toLowerCase(), args: withoutRedirections(words.slice(i + 1)), cwd: dir } : null
}

function addArgs(args) {
  const specs = []
  let literal = false
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (literal || !a.startsWith('-')) specs.push(a)
    else if (a === '--') literal = true
    else if (/^--(?:all|update|no-ignore-removal|pathspec-from-file)\b/.test(a) || /^-[a-zA-Z]*[Au]/.test(a)) return { everything: true }
    else if (a === '--chmod') i++
  }
  return { specs }
}

function commitArgs(args) {
  const specs = []
  let tracked = false
  let literal = false
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (literal || !a.startsWith('-')) {
      specs.push(a)
    } else if (a === '--') {
      literal = true
    } else if (a.startsWith('--')) {
      const name = a.split('=')[0]
      if (name === '--all') tracked = true
      if (name === '--pathspec-from-file') return { everything: true }
      if (!a.includes('=') && COMMIT_LONG_WITH_VALUE.has(name)) i++
    } else {
      // cluster curto: -a, -am MSG, -mMSG, -F arquivo
      for (let k = 1; k < a.length; k++) {
        if (a[k] === 'a') tracked = true
        if ('mFCct'.includes(a[k])) {
          if (k === a.length - 1) i++
          break
        }
      }
    }
  }
  return { specs, tracked }
}

// Pathspecs → arquivos. 'all' quando não dá para resolver com segurança (glob, pathspec mágico, caminho
// inexistente, raiz do projeto): checar todos os alterados é melhor do que não checar nada.
function resolvePathspecs(specs, cwd, present, removed) {
  const files = []
  for (const spec of specs) {
    if (/[*?[\]]/.test(spec) || spec.startsWith(':')) return 'all'
    const abs = path.resolve(cwd, shellPath(spec))
    const up = path.relative(abs, PROJECT_DIR)
    if (!up.startsWith('..') && !path.isAbsolute(up)) return 'all'
    const rel = toRel(abs)
    if (!rel) continue // fora do projeto
    if (!existsSync(abs)) {
      if (!removed.has(rel)) return 'all'
    } else if (statSync(abs).isDirectory()) {
      const prefix = `${rel.toLowerCase()}/`
      files.push(...present.filter((f) => f.toLowerCase().startsWith(prefix)))
    } else {
      files.push(rel)
    }
  }
  return files
}

// Comando que executa outro (bash -c "git commit…", xargs git commit, env X=1 git commit, { git commit; }).
const WRAPPER_RE = /^(?:[({]|(?:.*[\\/])?(?:bash|sh|zsh|cmd|pwsh|powershell|xargs|env|command|nohup|time|sudo|eval|exec|iex|invoke-expression)(?:\.exe)?$)/i

// O que vai entrar no commit: staged ∪ `git add …` do mesmo comando ∪ pathspecs e `-a` do `git commit`,
// com caminhos (aspas, absolutos, relativos ao cwd do comando) resolvidos.
export function filesToCommit(command = '', cwd = PROJECT_DIR) {
  const set = new Set(stagedFiles())
  const status = changedFiles()
  const present = status.filter((f) => !f.deleted).map((f) => f.path)
  const removed = new Set(status.filter((f) => f.deleted).map((f) => f.path))
  let all = false
  let sawCommit = false
  let wrapped = false
  for (const [words, dir] of segmentsWithCwd(command, cwd)) {
    if (WRAPPER_RE.test(words[0] ?? '')) wrapped = true
    const git = parseGit(words, dir)
    // `xargs git add < lista`, `do git add "$f"`: git fora da posição de comando — não dá para resolver.
    if (!git && words.some((w, i) => /^[({]*(?:.*[\\/])?git(?:\.exe)?$/i.test(w) &&words.slice(i + 1).some((x) => /^(?:add|commit)$/i.test(x)))) all = true
    if (git?.sub !== 'add' && git?.sub !== 'commit') continue
    if (git.sub === 'commit') sawCommit = true
    const { specs = [], everything = false, tracked = false } = git.sub === 'add' ? addArgs(git.args) : commitArgs(git.args)
    if (tracked) trackedModifiedFiles().forEach((f) => set.add(f))
    const files = everything ? 'all' : resolvePathspecs(specs, git.cwd, present, removed)
    if (files === 'all') all = true
    else files.forEach((f) => set.add(f))
  }
  // `git commit` dentro de `bash -c`, `xargs` etc.: não dá para saber o que entra. Só texto citando
  // "git commit" (grep, git log --grep, echo) fica com o que está staged.
  if (all || (!sawCommit && wrapped && isGitCommit(command))) present.forEach((f) => set.add(f))
  return [...set].filter(Boolean)
}

export function runPreCommit(command = '', cwd = PROJECT_DIR) {
  const policy = loadPolicy()
  const envSecrets = loadEnvSecrets(policy)
  const files = filesToCommit(command, cwd)
  const problems = []
  const checks = []

  const forbidden = files.filter((f) => isForbiddenCommitPath(f, policy))
  if (forbidden.length) problems.push(`Arquivos proibidos no commit (Git Guardrail):\n${forbidden.map((f) => `  - ${f}`).join('\n')}`)

  const existing = files.filter((f) => existsSync(fromRel(f)))
  const secrets = secretCheck(existing, { policy, envSecrets })
  checks.push(secrets)
  if (secrets.status === 'fail') problems.push(`Possíveis credenciais (Security Guardrail):\n${secrets.detail}`)

  const apps = detectApps()
  const byApp = new Map()
  for (const f of existing) {
    const app = appForFile(f, apps)
    if (app?.stack === 'node') byApp.set(app, [...(byApp.get(app) || []), f])
  }
  for (const [app, appFiles] of byApp) {
    const l = lint(app, appFiles)
    const t = tests(app, { relatedTo: appFiles })
    checks.push(l, t)
    for (const c of [l, t]) if (c.status === 'fail') problems.push(`${c.name} (${app.name}): ${c.summary}\n${c.detail}`)
  }
  if (existing.some((f) => /^\.claude\/(?:(?:hooks|tools|tests|guardrails)\/|settings\.json$)/.test(f))) {
    const h = harnessTests()
    checks.push(h)
    if (h.status === 'fail') problems.push(`harness-tests: ${h.summary}\n${h.detail}`)
  }

  return { ok: problems.length === 0, files, problems, checks: checks.map(({ detail: _d, ...c }) => c) }
}

if (isMain(import.meta.url)) {
  const r = runPreCommit('')
  for (const c of r.checks) console.log(`${c.status.toUpperCase().padEnd(5)} ${c.name}${c.app ? ` (${c.app})` : ''} — ${c.summary}`)
  if (!r.ok) console.log(`\n${r.problems.join('\n\n')}`)
  console.log(`\nPre-commit: ${r.ok ? 'PASS' : 'FAIL'} (${r.files.length} arquivo(s))`)
  process.exit(r.ok ? 0 : 1)
}
