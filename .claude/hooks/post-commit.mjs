#!/usr/bin/env node
// Post-commit do Harness: registra commit, arquivos, checks do pre-commit e status do Quality Gate.
// Chamado pelo post-tool-use quando um `git commit` do Claude muda o HEAD; manual: node .claude/hooks/post-commit.mjs
import { git, head } from '../tools/lib/git.mjs'
import { appendLog, readState } from '../tools/lib/log.mjs'
import { isMain } from '../tools/lib/paths.mjs'

export function recordCommit({ sessionId = null, precommit = null } = {}) {
  const hash = head()
  if (!hash) return null
  const subject = git(['log', '-1', '--format=%s'], { allowFail: true }).trim()
  const files = git(['show', '--name-only', '--format=', 'HEAD'], { allowFail: true }).split(/\r?\n/).filter(Boolean)
  const v = readState('last-validation', null)
  const record = {
    session: sessionId,
    hash,
    subject,
    files,
    precommit: precommit ? { ok: precommit.ok, checks: precommit.checks } : null,
    lastValidation: v ? { ts: v.ts, level: v.level, status: v.status } : null,
  }
  appendLog('commits', record)
  return record
}

if (isMain(import.meta.url)) {
  const r = recordCommit()
  console.log(r ? `Registrado ${r.hash.slice(0, 8)} — ${r.subject}` : 'Sem HEAD para registrar')
}
