# Gate 3 — Tests

**PASS quando:**
- comportamento novo/alterado tem teste (Vitest, `*.test.js` co-localizado) cobrindo happy path + edge cases relevantes;
- `node .claude/tools/validate.mjs --level <risco>` terminou com `Resultado: PASS` **depois** da última edição;
- nenhum teste foi pulado/focado (`.skip`/`.only`) nem lint suprimido para passar.

**FAIL quando:** algum check falhou, a validação é anterior à última edição, ou um teste foi declarado sem ser executado.

**NOT VERIFIED (declarar explicitamente):** itens que o `validate.mjs` lista em "NOT VERIFIED" (UI em 375px,
integração API/DB, pipeline end-to-end) e que não foram verificados manualmente nesta sessão.

**Evidência:** saída do `validate.mjs` (registrada em `observability/logs/validations-*.jsonl`).
