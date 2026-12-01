# Etapa 3 — correções delimitadas das dependências do coletor

Execução em 2026-10-30, Node `v24.16.0`, npm `11.13.0`. Escopo: corrigir Zod e fast-copy no `we-electric-data`, verificar compatibilidade real da configuração e do registro legado e registrar os advisories restantes. Não houve atualização geral, acesso à produção, leitura de `.env` legado, aquisição de fontes ou chamada paga. Este registro não aprova o gate da etapa 3 nem inicia a etapa 4.

## Alterações e justificativa

| Pacote | Antes | Depois | Evidência atual do registry |
|---|---|---|---|
| `zod` direto | manifesto `^3.23.8`, lock `3.25.76` | manifesto e lock `4.6.7` exato | [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5), high, versões `<4.6.6`; audit sugere `4.6.7`. |
| `fast-copy` transitivo de `pino-pretty@11.3.0` | `3.0.2` | `3.1.0` no lock | [GHSA-jggr-w7fw-pc2j](https://github.com/advisories/GHSA-jggr-w7fw-pc2j), moderate, versões `>=3.0.0 <3.1.0`; compatível com a faixa `^3.0.2` do consumidor. |

As duas entradas preservam URL oficial `registry.npmjs.org` e integridade SHA-512 no lockfile. Não foi adicionado override de fast-copy ou dependência direta desnecessária. `pino-pretty` permanece em `11.3.0`. O diff acumulado contra HEAD também contém alterações anteriores de Supabase CLI/tar e remoção do SDK Firecrawl; elas já existiam antes desta tarefa e foram preservadas.

`src/config.js` e `src/schema.js` não precisaram de alteração de produção. APIs Zod consideradas: `object`, `string().url`, `enum`, `number` com limites/integral/positivo, `nullable`, `optional`, `default`, `transform`, `pipe`, união `or`, `parse`, `safeParse` e `error.issues`. Os consumidores reais de `error.issues` são configuração e `fichacompleta/versionParser.js`; não há consumidor de `error.errors`. O SDK Firecrawl antigo e seu conversor Zod já tinham sido removidos antes deste bloco.

Os testes novos verificam defaults sem inventar medições ausentes; preservação de null nos campos anuláveis; recusa de null nos demais; limites, enums, tipos incorretos, NaN/Infinity e URLs inválidas; descarte de campos desconhecidos; transformações CSV/boolean/log da configuração e mensagens sem valores fornecidos. O limite legado de anos `2015–2030` e os três enums de combustível foram mantidos: a expansão do domínio pertence à etapa 4. Dotenv e construtores externos permanecem mockados em todos os testes de configuração.

## Comandos e resultados reais

Comandos npm abaixo executados no diretório `we-electric-data/`. Consultas/instalações de rede repetidas com escalada após `EACCES` no sandbox; nenhuma alteração foi feita para contornar bloqueios. A primeira consulta sem timeout ficou sem saída durante a espera; a repetição com timeout confirmou o bloqueio. A execução repetida autorizada produziu os resultados abaixo.

```text
npm view zod@4.6.7 version engines repository --json --fetch-timeout=15000 --fetch-retries=0
=> exit 0; version 4.6.7, repository github.com/colinhacks/zod; sem engines declarados na resposta
npm view fast-copy@3.1.0 version engines repository --json --fetch-timeout=15000 --fetch-retries=0
=> exit 0; version 3.1.0, repository github.com/planttheidea/fast-copy; sem engines declarados na resposta
npm audit --json --fetch-timeout=15000 --fetch-retries=0
=> antes: exit 1, 8 vulnerabilidades (6 moderate, 2 high, 0 critical)

npm install --save-exact zod@4.6.7 --ignore-scripts --no-audit --no-fund --fetch-timeout=15000 --fetch-retries=0
=> exit 0, changed 1 package
npm update fast-copy --save=false --ignore-scripts --no-audit --no-fund --fetch-timeout=15000 --fetch-retries=0
=> exit 0, changed 1 package

node node_modules/vitest/vitest.mjs run src/config.test.js src/fichacompleta/versionParser.test.js src/merge.test.js
=> exit 0, 2 arquivos / 19 testes PASS; versionParser.test.js não existe, portanto não foi contabilizado
node node_modules/vitest/vitest.mjs run src/config.test.js src/schema.test.js
=> exit 0, 2 arquivos / 70 testes PASS
npm run lint
=> exit 0, ESLint: No issues found
npm test
=> exit 0, 14 arquivos PASS; 348 testes PASS / 8 SKIPPED (356 total)
npm ls zod fast-copy pino-pretty --all
=> exit 0; zod@4.6.7 e pino-pretty@11.3.0 -> fast-copy@3.1.0

npm audit --omit=dev --json --fetch-timeout=15000 --fetch-retries=0
=> depois: exit 1, 1 high (xlsx), 0 moderate, 0 critical
npm audit --json --fetch-timeout=15000 --fetch-retries=0
=> depois: exit 1, 6 vulnerabilidades (5 moderate de dev, 1 high xlsx, 0 critical)
```

Os oito testes SKIPPED são opt-in PostgreSQL preexistentes; não foram executados neste bloco de dependências. As mensagens de infraestrutura impressas pela suíte são expectativas/mocks do wrapper, não nova execução de integração ou confirmação de saúde. Harness full e revisão independente são consolidados pelo coordenador após os blocos concorrentes; não foram executados por este implementador.

## Encontrado e intencionalmente não alterado

- `xlsx@0.18.5`: [prototype pollution](https://github.com/advisories/GHSA-4r6h-8v6p-xvw6) `<0.19.3` e [ReDoS](https://github.com/advisories/GHSA-5pgg-2g8v-p4x9) `<0.20.2`. O audit do npm informa `fixAvailable: false`. A substituição pela distribuição oficial SheetJS `0.20.3`, com integridade no lock e fixtures reais, permanece requisito antes de executar o parser na etapa 4. Este bloco não valida nem autoriza parsing de documentos externos com a versão antiga.
- `minimatch@10.2.6` de desenvolvimento: [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249), moderate, faixa `<11.0.1`. Aparece no audit completo inicial e final e propaga para `@eslint/config-array`, `eslint`, `@eslint-community/eslint-utils` e `@eslint/js` (cinco entradas ao todo, não cinco falhas independentes). O npm oferece downgrades major de ESLint/`@eslint/js`; não foram aplicados. Corrigir essa cadeia exige análise separada de compatibilidade; não pertence às duas correções autorizadas.

Não foi executado `npm audit fix`, nem atualizado outro framework. Os advisories de Zod e fast-copy foram eliminados do resultado atual, mas o coletor ainda não tem auditoria totalmente limpa. A etapa 3 depende de seu gate integrado e a etapa 4 continua pendente.
