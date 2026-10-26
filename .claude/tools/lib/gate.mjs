import path from 'node:path'
import { isCodeFile } from './policy.mjs'

const VALIDATE_CMD = 'node .claude/tools/validate.mjs'

function list(files, max = 10) {
  const shown = files.slice(0, max).map((f) => `  - ${f}`)
  if (files.length > max) shown.push(`  - … +${files.length - max}`)
  return shown.join('\n')
}

// Arquivo removido/movido: vale a data da pasta existente mais próxima (unlink/rename atualizam a pasta).
function parentTime(rel, mtimeOf) {
  let dir = rel
  let t = 0
  do {
    dir = path.posix.dirname(dir)
    t = mtimeOf(dir)
  } while (!t && dir !== '.')
  return t
}

/**
 * Bash/PowerShell não passam pelo rastreio de Edit/Write: arquivos do `git status` com mtime posterior ao início
 * da sessão também contam como editados (inclui edições paralelas feitas fora do Claude). Vale o mais recente.
 */
export function withShellEdits(edits, changed, since, mtimeOf) {
  const out = { ...edits }
  if (!since) return out
  for (const f of changed) {
    // Renomeado (git mv de pasta): os arquivos mantêm as datas; a pasta renomeada ganha ctime novo.
    const t = f.deleted ? parentTime(f.path, mtimeOf) : Math.max(mtimeOf(f.path), f.renamed ? parentTime(f.path, mtimeOf) : 0)
    if (t > since && !(Date.parse(out[f.path]) >= t)) out[f.path] = new Date(t).toISOString()
  }
  return out
}

/**
 * Decide se o Stop deve ser bloqueado: código alterado nesta sessão precisa de evidência de validação
 * posterior à última edição. Cada situação bloqueia no máximo uma vez (acks), para nunca prender o agente em loop.
 */
export function evaluateStop({ state, lastValidation, policy, stopHookActive = false }) {
  if (stopHookActive) return { block: false, why: 'stop_hook_active' }
  const acks = state?.gateAcks || {}
  const edits = Object.entries(state?.edits || {}).filter(([f]) => isCodeFile(f, policy))
  if (!edits.length) return { block: false, why: 'no-code-edits' }

  const files = edits.map(([f]) => f)
  const lastEdit = Math.max(...edits.map(([, ts]) => Date.parse(ts)))
  const validatedAt = lastValidation ? Date.parse(lastValidation.ts) : 0

  if (!lastValidation || validatedAt < lastEdit) {
    const key = `not-validated:${lastEdit}`
    if (acks[key]) return { block: false, why: 'acked' }
    return {
      block: true,
      key,
      reason: [
        'Harness Quality Gate: há código alterado nesta sessão sem validação posterior à última edição:',
        list(files),
        `Rode \`${VALIDATE_CMD}\` (--level quick|standard|full conforme o risco) antes de entregar.`,
        'Se não for possível validar, diga explicitamente NOT VERIFIED e use ⚠️ CONCLUÍDO COM RESSALVAS ou ❌ NÃO CONCLUÍDO.',
        'Se você só está pausando para perguntar algo ao usuário, responda e encerre — este aviso não se repete.',
      ].join('\n'),
    }
  }

  const covered = new Set(lastValidation.files || [])
  const uncovered = files.filter((f) => !covered.has(f))
  if (uncovered.length) {
    const key = `uncovered:${lastValidation.ts}`
    if (acks[key]) return { block: false, why: 'acked' }
    return {
      block: true,
      key,
      reason: `Harness Quality Gate: a última validação não cobriu arquivos alterados nesta sessão:\n${list(uncovered)}\nRode \`${VALIDATE_CMD}\` sem lista de arquivos (cobre todas as alterações) ou declare NOT VERIFIED.`,
    }
  }

  if (lastValidation.status === 'fail') {
    const key = `failed:${lastValidation.ts}`
    if (acks[key]) return { block: false, why: 'acked' }
    const failed = (lastValidation.checks || []).filter((c) => c.status === 'fail').map((c) => `${c.name}${c.app ? ` (${c.app})` : ''}`)
    return {
      block: true,
      key,
      reason: [
        `Harness Quality Gate: a última validação FALHOU (${failed.join(', ') || 'ver log'}).`,
        `Corrija e valide de novo (máx. ${policy.maxReviewLoops} ciclos FIX→TEST→REVIEW) ou finalize com ❌ NÃO CONCLUÍDO / ⚠️ CONCLUÍDO COM RESSALVAS explicando a falha. Nunca declare PASS sobre um check que falhou.`,
      ].join('\n'),
    }
  }

  return { block: false, why: 'validated' }
}
