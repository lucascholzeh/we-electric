import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { PROJECT_DIR } from './paths.mjs'

const MIN_SECRET_LENGTH = 8

function parseEnvFile(file) {
  const out = []
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/)
    if (!m) continue
    const value = m[2].replace(/^(['"])(.*)\1$/, '$2')
    out.push({ key: m[1], value })
  }
  return out
}

// Só arquivos regulares: um diretório `.env.d/` faria todo hook falhar com EISDIR.
function isFile(p) {
  try {
    return statSync(p).isFile()
  } catch {
    return false
  }
}

function envFiles(dir) {
  const found = []
  const scan = (d) => {
    for (const name of readdirSync(d)) {
      if (/^\.env(?:\.(?!example$|sample$|template$).+)?$/.test(name) && isFile(path.join(d, name))) found.push(path.join(d, name))
    }
  }
  scan(dir)
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory() && entry.name !== 'node_modules' && !entry.name.startsWith('.')) scan(path.join(dir, entry.name))
  }
  return found
}

// Valores reais de segredos dos .env locais (raiz + 1 nível). Nunca são impressos nem logados:
// servem só para detectar vazamento por igualdade de substring.
export function loadEnvSecrets(policy, dir = PROJECT_DIR) {
  const secrets = []
  const seen = new Set()
  const add = (key, value) => {
    // Palavra única curta (ex.: senha local "postgres") geraria falso positivo em qualquer comando que a cite.
    if (!value || value.length < MIN_SECRET_LENGTH || /^[A-Za-z]{1,11}$/.test(value) || seen.has(value)) return
    seen.add(value)
    secrets.push({ key, value })
  }
  for (const file of envFiles(dir)) {
    for (const { key, value } of parseEnvFile(file)) {
      if (!policy.secretEnvKeyRe.test(key)) continue
      add(key, value)
      try {
        const password = decodeURIComponent(new URL(value).password || '')
        if (password.length >= 6) add(`${key}(password)`, password)
      } catch {
        // não é URL
      }
    }
  }
  return secrets
}

// Placeholder é avaliado só na parte sensível (grupo nomeado `secret`), não no match inteiro:
// um host "db.example.com" não deve isentar uma senha real.
function isPlaceholder(p, match, groups, policy) {
  return Boolean(p.checkPlaceholder) && policy.secretPlaceholderRe.test(groups?.secret ?? match)
}

const globals = new WeakMap()
function globalRe(re) {
  if (!globals.has(re)) globals.set(re, new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`))
  return globals.get(re)
}

// Retorna [{ id, line }] — nunca o valor encontrado.
export function scanText(text, { policy, envSecrets = [] }) {
  const findings = []
  if (!text) return findings
  String(text).split(/\r?\n/).forEach((line, i) => {
    for (const p of policy.secretPatterns) {
      // Todos os matches da linha: um placeholder não pode mascarar um segredo real na mesma linha.
      const real = [...line.matchAll(globalRe(p.re))].some((m) => !isPlaceholder(p, m[0], m.groups, policy))
      if (real) findings.push({ id: p.id, line: i + 1 })
    }
    for (const s of envSecrets) {
      if (line.includes(s.value)) findings.push({ id: `env:${s.key}`, line: i + 1 })
    }
  })
  return findings
}

export function scanFile(absPath, opts) {
  if (!existsSync(absPath)) return []
  const st = statSync(absPath)
  if (!st.isFile() || st.size > 1024 * 1024) return []
  const buf = readFileSync(absPath)
  if (buf.includes(0)) return [] // binário
  return scanText(buf.toString('utf8'), opts)
}

export function redact(value, { policy, envSecrets = [] }) {
  if (typeof value === 'string') {
    let out = value
    for (const s of envSecrets) out = out.split(s.value).join('[REDACTED]')
    // Linha a linha, como scanText: padrões ancorados em ^/$ (atribuição sem aspas) valem em cada linha.
    return out
      .split(/(\r?\n)/)
      .map((line) =>
        policy.secretPatterns.reduce(
          (acc, p) =>
            acc.replace(globalRe(p.re), (m, ...rest) => {
              const groups = typeof rest.at(-1) === 'object' ? rest.at(-1) : undefined
              return isPlaceholder(p, m, groups, policy) ? m : '[REDACTED]'
            }),
          line,
        ),
      )
      .join('')
  }
  if (Array.isArray(value)) return value.map((v) => redact(v, { policy, envSecrets }))
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, redact(v, { policy, envSecrets })]))
  }
  return value
}
