import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { OBS_DIR } from './paths.mjs'
import { loadPolicy } from './policy.mjs'
import { loadEnvSecrets, redact } from './secrets.mjs'

export const LOG_DIR = path.join(OBS_DIR, 'logs')
export const STATE_DIR = path.join(OBS_DIR, 'state')

let redactOpts
function redactor() {
  if (!redactOpts) {
    const policy = loadPolicy()
    redactOpts = { policy, envSecrets: loadEnvSecrets(policy) }
  }
  return redactOpts
}

function month(d = new Date()) {
  return d.toISOString().slice(0, 7)
}

const MAX_TARGET = 300

// Streams: activity, guardrails, validations, commits. Um arquivo JSONL por mês. Tudo passa por redação.
// `target` é cortado só DEPOIS da redação: cortar antes partiria um segredo e o padrão deixaria de casar.
export function appendLog(stream, record) {
  mkdirSync(LOG_DIR, { recursive: true })
  const entry = redact({ ts: new Date().toISOString(), ...record }, redactor())
  if (typeof entry.target === 'string') entry.target = entry.target.slice(0, MAX_TARGET)
  appendFileSync(path.join(LOG_DIR, `${stream}-${month()}.jsonl`), `${JSON.stringify(entry)}\n`)
}

export function readLog(stream, { months = 2 } = {}) {
  const now = new Date()
  const keys = []
  for (let i = months - 1; i >= 0; i--) keys.push(month(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1))))
  const out = []
  for (const key of keys) {
    const file = path.join(LOG_DIR, `${stream}-${key}.jsonl`)
    if (!existsSync(file)) continue
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      if (!line.trim()) continue
      try {
        out.push(JSON.parse(line))
      } catch {
        // linha corrompida: ignora
      }
    }
  }
  return out
}

function stateFile(name) {
  return path.join(STATE_DIR, `${String(name).replace(/[^\w.-]/g, '_')}.json`)
}

export function readState(name, fallback = null) {
  try {
    return JSON.parse(readFileSync(stateFile(name), 'utf8'))
  } catch {
    return fallback
  }
}

export function writeState(name, value) {
  mkdirSync(STATE_DIR, { recursive: true })
  writeFileSync(stateFile(name), JSON.stringify(value, null, 2))
}

export function sessionStateName(sessionId) {
  return `session-${sessionId || 'unknown'}`
}
