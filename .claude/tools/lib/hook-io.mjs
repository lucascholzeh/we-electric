// Entrada/saída do protocolo de hooks do Claude Code (JSON no stdin, JSON no stdout).
export async function readHookInput() {
  const chunks = []
  for await (const c of process.stdin) chunks.push(c)
  const text = Buffer.concat(chunks).toString('utf8').trim()
  return text ? JSON.parse(text) : {}
}

export function preToolDecision(decision, reason) {
  return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: decision, permissionDecisionReason: reason } }
}

export function postToolContext(text) {
  return { hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: text } }
}

// Falha interna de hook não pode desligar os guardrails em silêncio (ADR-006): o erro vira `systemMessage`
// (visível ao usuário) e `onError` dá a saída segura do evento (pre-tool-use → ask). Stack completo no stderr.
export async function runHook(name, fn, { onError = () => ({}) } = {}) {
  let out = ''
  try {
    const result = await fn(await readHookInput())
    if (result) out = JSON.stringify(result)
  } catch (err) {
    process.stderr.write(`[harness:${name}] erro interno: ${err?.stack || err}\n`)
    const message = `Harness: erro interno no hook ${name} — ${String(err?.message || err).split('\n')[0].slice(0, 300)}`
    out = JSON.stringify({ ...onError(message), systemMessage: message })
  }
  // Só sai depois de o stdout ser escrito por completo (pipes podem ser assíncronos no Windows).
  process.stdout.write(out, () => process.exit(0))
}
