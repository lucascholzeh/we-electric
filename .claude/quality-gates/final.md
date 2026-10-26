# Gate 8 — Final (Definition of Done)

**✅ CONCLUÍDO** — requisito atendido; validação PASS após a última edição; review sem pendência; segurança avaliada
quando relevante; regressão avaliada quando relevante; nenhum NOT VERIFIED que afete critério de aceite.

**⚠️ CONCLUÍDO COM RESSALVAS** — tudo acima, exceto limitação conhecida que **não** impede o uso: NOT VERIFIED
declarado (ex.: UI não vista em 375px), IMPORTANT justificado, Known Issue registrado.

**❌ NÃO CONCLUÍDO** — teste/validação falhando, CRITICAL/HIGH aberto, critério de aceite não atendido,
ou limite de 3 ciclos atingido com problema relevante.

Checklist do Orchestrator antes de responder:
1. A última validação (`.claude/observability/state/last-validation.json`) é posterior à última edição e passou?
2. Cada PASS da resposta final tem um comando/leitura que o sustenta?
3. Pendências e NOT VERIFIED estão listados?
4. Memória atualizada (ADR / Known Issue / Lesson), se aplicável? Escopo limpo (`scope.mjs clear`)?

O hook Stop bloqueia (uma vez) a entrega quando o item 1 não se cumpre.
