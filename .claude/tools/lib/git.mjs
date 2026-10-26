import { spawnSync } from 'node:child_process'
import { PROJECT_DIR } from './paths.mjs'

export function git(args, { cwd = PROJECT_DIR, allowFail = false } = {}) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, windowsHide: true })
  if (r.status !== 0 && !allowFail) throw new Error(`git ${args.join(' ')} falhou: ${(r.stderr || r.error?.message || '').trim()}`)
  return r.status === 0 ? r.stdout : ''
}

// Arquivos alterados no working tree (staged, unstaged e untracked não ignorados).
export function changedFiles() {
  const parts = git(['status', '--porcelain=v1', '-z', '-uall']).split('\0')
  const files = []
  for (let i = 0; i < parts.length; i++) {
    const entry = parts[i]
    if (!entry) continue
    const x = entry[0]
    const y = entry[1]
    files.push({ path: entry.slice(3), deleted: x === 'D' || y === 'D', untracked: x === '?', renamed: x === 'R' })
    if (x === 'R' || x === 'C') i++ // -z: o caminho de origem vem em seguida
  }
  return files
}

export function stagedFiles() {
  return git(['diff', '--cached', '--name-only', '-z', '--diff-filter=ACMR']).split('\0').filter(Boolean)
}

export function trackedModifiedFiles() {
  return git(['diff', '--name-only', '-z', '--diff-filter=ACMR']).split('\0').filter(Boolean)
}

export function filesSince(base) {
  return git(['diff', '--name-only', '-z', '--diff-filter=ACMR', `${base}...HEAD`]).split('\0').filter(Boolean)
}

export function head() {
  return git(['rev-parse', 'HEAD'], { allowFail: true }).trim() || null
}
