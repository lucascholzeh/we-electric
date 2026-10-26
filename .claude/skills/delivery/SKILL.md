---
name: delivery
description: Definition of Done do Harness — como decidir se uma tarefa está ✅ CONCLUÍDA, ⚠️ CONCLUÍDA COM RESSALVAS ou ❌ NÃO CONCLUÍDA, auditar a evidência de cada Quality Gate, registrar observabilidade/memória e apresentar a resposta final curta. Use na última etapa do ciclo (Orchestrator inline ou agent delivery).
---

# Delivery

Só entregue com os gates relevantes aprovados (`quality-gates/final.md`). Cada PASS precisa de evidência.

## 1. Auditar evidência

```bash
node .claude/tools/report.mjs          # o que de fato aconteceu nesta sessão (tools, agents, validações, guardrails)
cat .claude/observability/state/last-validation.json
git diff --stat
```

- A última validação é **posterior** à última edição e tem `status: pass`? Cobre todos os arquivos alterados?
- Cada gate que você vai marcar PASS tem comando/leitura correspondente no relatório?
- Os NOT VERIFIED do validate foram verificados manualmente ou serão declarados?

Se algo não tem evidência → o gate é `NOT VERIFIED`, e o status máximo é ⚠️.

## 2. Status

| Status | Quando |
|---|---|
| ✅ CONCLUÍDO | tudo PASS (ou SKIPPED justificado) e nenhum NOT VERIFIED que afete critério de aceite |
| ⚠️ CONCLUÍDO COM RESSALVAS | limitação conhecida que não impede o uso (NOT VERIFIED declarado, IMPORTANT justificado) |
| ❌ NÃO CONCLUÍDO | teste/validação falhando, CRITICAL/HIGH aberto, critério não atendido, 3 ciclos esgotados com falha relevante |

## 3. Registrar (só o que tem valor futuro)

- MEDIUM/HIGH: run report em `.claude/observability/runs/<AAAA-MM-DD>-<slug>.md` (`templates/run-report.md`).
- Decisão arquitetural → ADR em `memory/decisions.md`. Problema fora do escopo → `memory/issues.md`.
  Algo que custou retrabalho → `memory/lessons.md`. Nada de segredos.
- `node .claude/tools/scope.mjs clear`.

## 4. Resposta final

Formato fixo de `templates/final-response.md`: Implementado · Arquivos alterados · Testes · Revisão · Segurança ·
Quality Gates · Pendências · Status. Curta e objetiva — fatos, comandos e resultados; sem narrativa.
Itens "found but intentionally not changed" entram em Pendências.
