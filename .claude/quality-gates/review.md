# Gate 5 — Code Review

**PASS quando:**
- o diff completo foi lido por um revisor que **não** o escreveu (agent `reviewer`) — em LOW, auto-revisão com o checklist da skill `pr-review`;
- zero findings CRITICAL abertos;
- cada IMPORTANT foi corrigido **ou** justificado por escrito (por que não se aplica / custo > benefício);
- correções feitas após o review foram revalidadas (`validate.mjs`) e os findings corrigidos foram re-checados.

**FAIL quando:** CRITICAL aberto, IMPORTANT ignorado sem justificativa, ou review feito sobre um diff desatualizado.

**Limite:** 3 ciclos REVIEW→FIX. No 4º, parar e reportar (ver `skills/orchestrator`).
