---
name: implementation
description: Padrões de implementação do Harness para este repositório — corretude, simplicidade, compatibilidade, segurança, performance e manutenção, reutilizando os padrões existentes e evitando scope creep. Use ao escrever ou corrigir código (Orchestrator inline, implementer ou fixer).
---

# Implementation

Prioridade: **corretude → simplicidade → compatibilidade → segurança → performance → manutenção.**

## Faça

- Siga o padrão existente da camada (`memory/patterns.md`) — mesmo nome de função, mesmo formato de erro, mesmo
  envelope de resposta, mesmo estilo (backend/frontend sem `;`, pipeline com `;`).
- Mudança mínima que atende os critérios de aceite. Leia o arquivo inteiro antes de editar.
- Trate erros no padrão da camada: service lança `Error` com `.status`; controller converte; front mostra estado de erro.
- Valide toda entrada nova com Zod (backend) e trate `null`/vazio/valor inválido nas funções puras do front.
- SQL sempre parametrizado; colunas explícitas; sem N+1 (uma query com `JOIN`/`ANY($1)` em vez de loop de queries).
- UI: mobile-first, alvos ≥44px, helpers de `utils/custos.js` para moeda/número, nenhum nome de fornecedor visível.
- Comentário só quando o *porquê* não é óbvio — combine com a densidade de comentários do arquivo.

## Não faça

- Refatorar, renomear ou reformatar fora do escopo (Scope Guardrail avisa).
- Introduzir dependência sem justificar (Dependency Guardrail pede confirmação).
- Alterar contrato existente (rota, payload, props/emits, colunas) sem necessidade declarada no plano.
- Criar abstração para um único uso ("helper genérico", "factory", "base class") — duplique uma vez, abstraia na terceira.
- Deixar `TODO`, `console.log` de debug, código comentado, `eslint-disable`, `.only/.skip`.
- Escrever segredo em código ou rodar script que escreve no banco "para testar" (produção — KI-001).

## Antes de passar para os testes

1. `git diff` do que você mudou — releia como revisor.
2. Os critérios de aceite estão todos cobertos pelo diff?
3. Algo fora do escopo entrou? Reverta ou justifique.
