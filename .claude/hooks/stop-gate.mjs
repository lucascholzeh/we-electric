#!/usr/bin/env node
// Stop: impede entrega prematura — código editado na sessão exige evidência de validação (validate.mjs).
import { statSync } from 'node:fs'
import { evaluateStop, withShellEdits } from '../tools/lib/gate.mjs'
import { changedFiles } from '../tools/lib/git.mjs'
import { runHook } from '../tools/lib/hook-io.mjs'
import { appendLog, readState, sessionStateName, writeState } from '../tools/lib/log.mjs'
import { fromRel } from '../tools/lib/paths.mjs'
import { loadPolicy } from '../tools/lib/policy.mjs'

// mv/git mv preservam o mtime; o ctime registra a mudança.
function mtimeOf(rel) {
  try {
    const st = statSync(fromRel(rel))
    return Math.max(st.mtimeMs, st.ctimeMs)
  } catch {
    return 0
  }
}

runHook('stop-gate', async (input) => {
  const name = sessionStateName(input.session_id)
  const state = readState(name, {})
  const stopHookActive = Boolean(input.stop_hook_active)
  // Edit/Write ficam em state.edits; o que Bash/PowerShell alterou vem do git status + mtime.
  const since = Date.parse(state.startedAt)
  const edits = since && !stopHookActive ? withShellEdits(state.edits, changedFiles(), since, mtimeOf) : state.edits
  const result = evaluateStop({
    state: { ...state, edits },
    lastValidation: readState('last-validation', null),
    policy: loadPolicy(),
    stopHookActive,
  })
  if (!result.block) return null

  state.gateAcks = { ...state.gateAcks, [result.key]: new Date().toISOString() }
  writeState(name, state)
  appendLog('activity', { session: input.session_id, tool: 'StopGate', target: result.key })
  return { decision: 'block', reason: result.reason }
})
