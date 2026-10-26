import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))

// .claude/tools/lib → raiz do projeto (independe de cwd e de CLAUDE_PROJECT_DIR).
export const PROJECT_DIR = path.resolve(here, '..', '..', '..')
export const CLAUDE_DIR = path.join(PROJECT_DIR, '.claude')
// HARNESS_OBS_DIR permite isolar logs/estado (usado pelos testes do Harness).
export const OBS_DIR = process.env.HARNESS_OBS_DIR || path.join(CLAUDE_DIR, 'observability')

export function toPosix(p) {
  return String(p ?? '').replace(/\\/g, '/')
}

// Caminho relativo à raiz, em formato posix; null quando está fora do projeto.
export function toRel(p, base = PROJECT_DIR) {
  if (!p) return null
  const abs = path.isAbsolute(p) ? p : path.resolve(base, p)
  const rel = path.relative(PROJECT_DIR, abs)
  if (rel === '' || rel.startsWith('..') || path.isAbsolute(rel)) return null
  return toPosix(rel)
}

export function fromRel(rel) {
  return path.join(PROJECT_DIR, rel)
}

// true quando o módulo foi executado diretamente (node arquivo.mjs), não importado.
export function isMain(metaUrl) {
  if (!process.argv[1]) return false
  return path.resolve(process.argv[1]).toLowerCase() === fileURLToPath(metaUrl).toLowerCase()
}
