---
name: testing
description: Como decidir, escrever e executar os testes proporcionais ao risco neste repositório (Vitest, ESLint, vite build, validate.mjs, verificação manual com Playwright/curl) e como reportar o que não foi verificável. Use na etapa de testes do Harness (Orchestrator inline, tester ou fixer).
---

# Testing

Quanto maior o impacto → maior cobertura, validação e regressão. Não rode testes irrelevantes para parecer rigoroso.
**Nunca declare um teste como executado sem executá-lo.**

## 1. Escolher o nível

| Risco | Comando | Inclui |
|---|---|---|
| LOW | `node .claude/tools/validate.mjs --level quick` | secrets, sintaxe, lint dos alterados, `vitest related` |
| MEDIUM | `node .claude/tools/validate.mjs` | + suíte completa e build dos apps afetados |
| HIGH | `node .claude/tools/validate.mjs --level full` | + todos os apps, npm audit, testes do Harness |

## 2. Escrever testes (Vitest 5 no backend/pipeline e 3.2 no frontend, `*.test.js` ao lado do código, imports explícitos de `vitest`)

Para cada critério de aceite, ao menos um teste que **falharia** sem a mudança. Depois, os casos de borda que
se aplicam:

- **Happy path** do critério.
- **null / undefined / vazio / string não numérica / zero / negativo** (padrão `num()` de `utils/custos.js`).
- **Inválido / duplicado / limites** (enum fora da lista, `max`/`min` de schema Zod, 1 vs 2 vs 3 modelos no Compare).
- **Grande volume** quando há loop/ranking (ex.: `rankearVeiculos` com dezenas de veículos).
- **Falha externa / timeout** em services que chamam AutoData/GNews: mock do axios, verificar tratamento.
- **Permissões**: rota protegida sem token / token inválido / token de outro usuário.

Referências: `FrontEnd-WEElectric/src/utils/*.test.js` (funções puras, `it.each`),
`BackEnd-WEElectric/src/middlewares/middlewares.test.js` (req/res mock), `we-electric-data/src/merge.test.js` (`vi.mock` do logger).

## 3. Regressão

- Suíte dos apps afetados (nível standard já roda).
- Consumidores do código alterado: `Grep` pelo import; se forem telas, verificar cada uma.

## 4. O que nenhum teste automatizado cobre (aparece como NOT VERIFIED no validate)

| Área | Como verificar | Se não der |
|---|---|---|
| UI / layout | Playwright MCP: `browser_resize` 375×812 e 1280×800, `browser_snapshot`, `browser_console_messages` (dev em :5173) | declarar NOT VERIFIED |
| API / DB | backend local (`npm run dev`) + `curl` só em rotas de leitura | declarar NOT VERIFIED — **não** escrever em produção |
| Pipeline | testes unitários de parsers/merge | execução end-to-end só com pedido explícito |

## 5. Reportar

Comando exato → resultado real (cole as linhas `PASS/FAIL` do validate). Testes que falharam ficam FAIL com a saída —
nunca reescreva o teste para passar sem entender a falha. Teste flaky = bug a reportar, não a ignorar.
