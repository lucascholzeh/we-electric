import { readFileSync } from 'node:fs'
import path from 'node:path'
import { CLAUDE_DIR } from './paths.mjs'

export const POLICY_FILE = path.join(CLAUDE_DIR, 'guardrails', 'policy.json')

const cache = new Map()

function compile(rule) {
  return {
    ...rule,
    re: new RegExp(rule.pattern, rule.flags || ''),
    cwdRe: rule.cwdPattern ? new RegExp(rule.cwdPattern, 'i') : null,
    fileRe: rule.filePattern ? new RegExp(rule.filePattern, 'i') : null,
  }
}

export function loadPolicy(file = POLICY_FILE) {
  if (cache.has(file)) return cache.get(file)
  const raw = JSON.parse(readFileSync(file, 'utf8'))
  const policy = {
    raw,
    commandRules: raw.commandRules.map(compile),
    // Caminhos no Windows não diferenciam maiúsculas: `.CLAUDE/SETTINGS.JSON` é o mesmo arquivo.
    fileRules: raw.fileRules.map((r) => compile({ flags: 'i', ...r })),
    contentRules: raw.contentRules.map(compile),
    secretPatterns: raw.secrets.patterns.map(compile),
    secretEnvKeyRe: new RegExp(raw.secrets.envKeyPattern, 'i'),
    secretAllowPathRe: new RegExp(raw.secrets.allowInPathPattern, 'i'),
    secretPlaceholderRe: new RegExp(raw.secrets.placeholderPattern, 'i'),
    forbiddenCommitRes: raw.git.forbiddenCommitPaths.map((p) => new RegExp(p, 'i')),
    codeFileRe: new RegExp(raw.quality.codeFilePattern, 'i'),
    nonCodePathRe: new RegExp(raw.quality.nonCodePathPattern, 'i'),
    maxReviewLoops: raw.quality.maxReviewLoops ?? 3,
  }
  cache.set(file, policy)
  return policy
}

export function isCodeFile(rel, policy) {
  return policy.codeFileRe.test(rel) && !policy.nonCodePathRe.test(rel)
}
