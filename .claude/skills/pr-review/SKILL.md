---
name: pr-review
description: Checklist de code review do Harness — revisar um diff como um segundo desenvolvedor revisando um Pull Request (corretude, arquitetura, qualidade, performance, compatibilidade, manutenção) e classificar findings em CRITICAL / IMPORTANT / NICE_TO_HAVE. Use no agent reviewer ou na auto-revisão de tarefas LOW.
---

# PR review

Objetivo: achar o que o implementador **não viu**. Leia o diff inteiro (`git diff` / `git diff --cached` / `git diff <base>...HEAD`)
e, para cada arquivo alterado, o contexto em volta da mudança. Não altere código.

## Checklist

**Correctness** — Resolve os critérios de aceite? Edge cases: null/vazio, 0, negativo, divisão por zero, lista com
1 elemento, empate, valores string vindos da API (`'12.5'`), datas/fuso. Async: `await` faltando, erro engolido,
corrida entre requisições (resposta antiga sobrescrevendo nova em autocomplete).

**Architecture** — Camadas respeitadas (`memory/patterns.md`)? Componente chamando axios direto? SQL fora de
repository? Novo padrão concorrente a um existente?

**Quality** — Nomes claros no idioma do arquivo; função com uma responsabilidade; duplicação que já existe em
`utils/`; abstração prematura; código morto; comentário que mente.

**Performance** — N+1 (query em loop); query sem índice em coluna filtrada; `computed` pesado recalculando por
tecla; watcher sem debounce em busca externa (custo AutoData); chamada externa sem cache (`combustion_vehicles`).

**Compatibility** — Mudou rota, payload, nome de campo, props/emits, colunas? Quem consome? Frontend e backend
continuam de acordo sobre o shape (`data?.data`)?

**Maintainability** — Outro dev entende sem você? Testes descrevem o comportamento? Teste falharia sem a mudança?

**Projeto** — mobile-first (sem `max-width` media query, alvos ≥44px); moeda/número via helpers de `custos.js`;
nenhum nome de fornecedor (AutoData, Firecrawl, GNews) em texto visível, `title=`, `aria-label`.

## Severidade

| Nível | Critério | Efeito no gate |
|---|---|---|
| **CRITICAL** | bug que quebra requisito, perde/corrompe dado, vulnerabilidade, regressão certa | bloqueia |
| **IMPORTANT** | bug provável em edge case real, violação de arquitetura, teste que não testa, contrato quebrado | corrigir ou justificar |
| **NICE_TO_HAVE** | legibilidade, nomes, pequenas simplificações | opcional, não bloqueia |

Todo finding tem: `arquivo:linha`, cenário concreto de falha (entrada → resultado errado) e sugestão.
Sem cenário concreto, não é CRITICAL/IMPORTANT. Problema fora do diff → "fora do escopo", não finding.
