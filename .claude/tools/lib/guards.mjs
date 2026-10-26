import { readdirSync } from 'node:fs'
import path from 'node:path'
import { PROJECT_DIR, toPosix } from './paths.mjs'
import { scanText } from './secrets.mjs'

const RANK = { allow: 0, ask: 1, deny: 2 }

function hit(rule) {
  return { id: rule.id, guardrail: rule.guardrail, decision: rule.decision, reason: rule.reason }
}

// Consolida hits: a decisão mais restritiva vence (deny > ask > allow).
export function summarize(hits) {
  const decision = hits.reduce((d, h) => (RANK[h.decision] > RANK[d] ? h.decision : d), 'allow')
  return { decision, hits }
}

export function formatReason(result) {
  const lines = result.hits
    .filter((h) => h.decision === result.decision)
    .map((h) => `[${h.guardrail}/${h.id}] ${h.reason}`)
  return `Harness Guardrail (${result.decision.toUpperCase()}):\n${lines.join('\n')}`
}

const INSTALL_SUBCOMMANDS = {
  npm: new Set(['install', 'i', 'add', 'in', 'ins', 'inst', 'insta', 'instal', 'isnt', 'isnta', 'isntal', 'isntall']),
  pnpm: new Set(['add', 'install', 'i']),
  yarn: new Set(['add']),
  bun: new Set(['add', 'install', 'i']),
}
const FLAGS_WITH_VALUE = new Set(['--prefix', '-C', '--workspace', '-w', '--registry', '--cache', '--tag', '--omit', '--include', '--filter'])

function unquote(t) {
  return t.replace(/^(['"])(.*)\1$/, '$2')
}

// Pacotes que um comando de instalação adicionaria (vazio para `npm install` / `npm ci` puros).
export function detectDependencyInstall(command) {
  const pkgs = []
  for (const segment of String(command).split(/&&|\|\||[;|\n]/)) {
    const tokens = segment.trim().split(/\s+/).map(unquote).filter(Boolean)
    const bin = (tokens[0] || '').replace(/\.(?:cmd|exe)$/i, '').toLowerCase()
    const subs = INSTALL_SUBCOMMANDS[bin]
    if (!subs) continue
    let i = 1
    let sub = null
    for (; i < tokens.length; i++) {
      const t = tokens[i]
      if (FLAGS_WITH_VALUE.has(t)) { i++; continue }
      if (t.startsWith('-')) continue
      sub = t
      i++
      break
    }
    if (!sub || !subs.has(sub)) continue
    for (; i < tokens.length; i++) {
      const t = tokens[i]
      if (FLAGS_WITH_VALUE.has(t)) { i++; continue }
      if (t.startsWith('-')) continue
      pkgs.push(t)
    }
  }
  return pkgs
}

/**
 * Divide o comando em segmentos (&&, ||, ;, |, &, quebra de linha — fora de aspas) e cada segmento em palavras
 * sem aspas. Aproximação suficiente para Bash/PowerShell: não interpreta escapes, $(…) nem heredocs.
 */
export function commandSegments(command) {
  const segments = []
  let words = []
  let word = null
  let quote = null
  const text = String(command ?? '')
  const flushWord = () => {
    if (word !== null) words.push(word)
    word = null
  }
  const flushSegment = () => {
    flushWord()
    if (words.length) segments.push(words)
    words = []
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quote) {
      if (c === quote) quote = null
      else word += c
    } else if (c === '"' || c === "'") {
      quote = c
      word ??= ''
    } else if (c === '&' && /[<>]/.test(text[i - 1] ?? '')) {
      word = (word ?? '') + c // redirecionamento 2>&1
    } else if (';&|\n'.includes(c)) {
      flushSegment()
    } else if (/\s/.test(c)) {
      flushWord()
    } else {
      word = (word ?? '') + c
    }
  }
  flushSegment()
  return segments
}

// Caminho do Git Bash (/c/Users/...) → C:/Users/... no Windows.
export function shellPath(p) {
  return process.platform === 'win32' ? String(p).replace(/^\/([a-zA-Z])(?=\/|$)/, '$1:') : String(p)
}

// [palavras, cwd] de cada segmento, acompanhando `cd`/`Set-Location`/`pushd` anteriores no mesmo comando.
export function segmentsWithCwd(command, cwd = PROJECT_DIR) {
  let dir = shellPath(cwd || PROJECT_DIR)
  return commandSegments(command).map((words) => {
    const at = dir
    if (/^(?:cd|pushd|chdir|Set-Location|sl)$/i.test(words[0] ?? '') && words[1] && !words[1].startsWith('-')) {
      dir = path.resolve(dir, shellPath(words[1]))
    }
    return [words, at]
  })
}

// Diretório que contém .env: a raiz do projeto (ou um ancestral dela) ou um app de 1º nível com .env.
function exposesEnvFiles(dir) {
  const up = path.relative(dir, PROJECT_DIR)
  if (!up.startsWith('..') && !path.isAbsolute(up)) return true
  const rel = path.relative(PROJECT_DIR, dir)
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel) || rel.includes(path.sep)) return false
  try {
    return readdirSync(dir).some((n) => /^\.env/i.test(n))
  } catch {
    return false
  }
}

const GREP_BIN = /^(?:.*[\\/])?(?:grep|egrep|fgrep)(?:\.exe)?$/i
const GREP_LONG_WITH_VALUE = new Set(['--regexp', '--file', '--max-count', '--after-context', '--before-context', '--context', '--directories', '--devices'])
const ENV_NAMES = ['.env', '.env.local']

// Curinga de --include/--exclude (nome de arquivo) → RegExp.
function nameGlob(glob) {
  return new RegExp(`^${glob.replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*+/g, '.*').replace(/\?/g, '.')}$`, 'i')
}

// Operando com curinga: o shell expande dentro da pasta que o contém (`*` na raiz inclui os apps).
function globBase(p) {
  const parts = p.split(/[\\/]/)
  const i = parts.findIndex((s) => /[*?[]/.test(s))
  return i < 0 ? p : parts.slice(0, i).join('/') || '.'
}

// `grep -r` também lê os .env (ocultos e ignorados pelo git): qualquer padrão que case uma linha deles (nome da
// variável, "supabase", "postgres"…) imprime o valor. `rg` pula ocultos/ignorados por padrão; `--include`/`--exclude`
// só isentam quando de fato deixam os .env de fora.
export function grepsEnvFiles(words, cwd = PROJECT_DIR) {
  if (!GREP_BIN.test(words[0] ?? '')) return false
  const args = words.slice(1)
  const recursive = args.some((a) => a === '--recursive' || a === '--dereference-recursive' || /^-[a-zA-Z]*[rR]/.test(a))
  if (!recursive) return false
  const includes = args.filter((a) => a.startsWith('--include=')).map((a) => nameGlob(a.slice(10)))
  const excludes = args.filter((a) => a.startsWith('--exclude=')).map((a) => nameGlob(a.slice(10)))
  const reads = (n) => (!includes.length || includes.some((re) => re.test(n))) && !excludes.some((re) => re.test(n))
  if (!ENV_NAMES.some(reads)) return false
  const operands = []
  let patternGiven = false
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (a === '--') {
      operands.push(...args.slice(i + 1))
      break
    }
    if (a.startsWith('--')) {
      const name = a.split('=')[0]
      if (name === '--regexp' || name === '--file') patternGiven = true
      if (!a.includes('=') && GREP_LONG_WITH_VALUE.has(name)) i++
    } else if (a.startsWith('-') && a.length > 1) {
      const k = a.search(/[efmABCdD]/) // opção curta com valor: -e PAT, -rne PAT, -m5
      if (k > 0 && 'ef'.includes(a[k])) patternGiven = true
      if (k > 0 && k === a.length - 1) i++
    } else {
      operands.push(a)
    }
  }
  const paths = patternGiven ? operands : operands.slice(1)
  return (paths.length ? paths : ['.']).some((p) => exposesEnvFiles(path.resolve(cwd, shellPath(globBase(p)))))
}

// Continuação de linha: `\` no Bash, crase no PowerShell (lá, `\` no fim da linha é só o fim de um caminho).
const CONTINUATION = { Bash: /\\\r?\n/g, PowerShell: /`\r?\n/g }

export function evaluateCommand(command, { cwd = '', policy, envSecrets = [], shell }) {
  const hits = []
  // Junta a continuação antes de aplicar as regras; sem shell conhecido, considera as duas.
  const text = String(command ?? '').replace(CONTINUATION[shell] ?? /[\\`]\r?\n/g, ' ')
  const cwdPosix = toPosix(cwd)
  for (const rule of policy.commandRules) {
    if (rule.cwdRe && !rule.cwdRe.test(cwdPosix)) continue
    if (rule.re.test(text)) hits.push(hit(rule))
  }
  if (segmentsWithCwd(text, cwd).some(([words, dir]) => grepsEnvFiles(words, dir))) {
    hits.push({
      id: 'secret-env-grep',
      guardrail: 'security',
      decision: 'ask',
      reason: 'grep -r a partir da raiz ou de um app também lê os .env e imprimiria as linhas que casarem (DATABASE_URL = Supabase de PRODUÇÃO). Prefira rg (pula ocultos/ignorados), restrinja a src/ ou use --exclude=".env*".',
    })
  }
  const pkgs = detectDependencyInstall(text)
  if (pkgs.length) {
    hits.push({
      id: 'dependency-install',
      guardrail: 'dependencies',
      decision: 'ask',
      reason: `Nova dependência: ${pkgs.join(', ')}. Antes de aprovar, o agente deve justificar: por que é necessária, que problema resolve, impacto (bundle/segurança/manutenção) e por que nenhuma dependência existente resolve.`,
    })
  }
  const secrets = scanText(text, { policy, envSecrets })
  if (secrets.length) {
    hits.push({
      id: 'secret-in-command',
      guardrail: 'security',
      decision: 'ask',
      reason: `O comando contém o que parece ser uma credencial (${[...new Set(secrets.map((s) => s.id))].join(', ')}). Prefira variáveis de ambiente; a credencial ficaria no histórico.`,
    })
  }
  return summarize(hits)
}

function depNames(jsonText) {
  try {
    const pkg = JSON.parse(jsonText)
    return new Set(
      ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'].flatMap((k) => Object.keys(pkg?.[k] || {})),
    )
  } catch {
    return null
  }
}

export function newDependencies(oldJson, newJson) {
  const before = depNames(oldJson || '{}') || new Set()
  const after = depNames(newJson)
  if (!after) return []
  return [...after].filter((d) => !before.has(d))
}

// Linhas que entram no arquivo e ainda não existiam nele.
function addedLines(previous, next) {
  const old = new Set(String(previous ?? '').split(/\r?\n/))
  return String(next ?? '')
    .split(/\r?\n/)
    .filter((l) => !old.has(l))
    .join('\n')
}

/**
 * Avalia uma escrita de arquivo.
 * - rel: caminho relativo à raiz (null = fora do projeto → sem regras)
 * - currentContent: conteúdo atual em disco ('' se não existe)
 * - nextContent: conteúdo resultante completo (quando calculável)
 * - insertedText: trecho novo (new_string do Edit); se ausente, deriva de next − current
 */
export function evaluateFileChange({ rel, currentContent = '', nextContent = null, insertedText = null }, { policy, envSecrets = [] }) {
  const hits = []
  if (!rel) return summarize(hits)
  for (const rule of policy.fileRules) {
    if (rule.re.test(rel)) hits.push(hit(rule))
  }

  const added = insertedText != null ? addedLines(currentContent, insertedText) : addedLines(currentContent, nextContent)

  if (!policy.secretAllowPathRe.test(rel)) {
    const secrets = scanText(added, { policy, envSecrets })
    if (secrets.length) {
      hits.push({
        id: 'secret-in-file',
        guardrail: 'security',
        decision: 'deny',
        reason: `O conteúdo novo contém credencial (${[...new Set(secrets.map((s) => s.id))].join(', ')}). Use variável de ambiente (.env, fora do git) e referencie via process.env.`,
      })
    }
  }

  for (const rule of policy.contentRules) {
    if (rule.fileRe && !rule.fileRe.test(rel)) continue
    if (rule.re.test(added)) hits.push(hit(rule))
  }

  if (/(?:^|\/)package\.json$/.test(rel) && nextContent != null) {
    const newDeps = newDependencies(currentContent, nextContent)
    if (newDeps.length) {
      hits.push({
        id: 'dependency-added',
        guardrail: 'dependencies',
        decision: 'ask',
        reason: `Nova dependência em ${rel}: ${newDeps.join(', ')}. Justifique: necessidade, problema resolvido, impacto e alternativa existente.`,
      })
    }
  }
  return summarize(hits)
}

// Conteúdo resultante de um Edit (old_string → new_string).
export function applyEdit(current, { old_string = '', new_string = '', replace_all = false }) {
  if (!old_string) return new_string
  if (!current.includes(old_string)) return null
  return replace_all ? current.split(old_string).join(new_string) : current.replace(old_string, () => new_string)
}

export function isForbiddenCommitPath(rel, policy) {
  return policy.forbiddenCommitRes.some((re) => re.test(rel))
}
