# Revisão funcional independente — ponte HTML offline

Estado: **PASS — revisão funcional independente** em 2026-11-17, com delta estável e evidência final de integração conferidos. Nenhum finding funcional aberto. O gate HIGH global continua dependendo do Harness full coordenado pelo root; esta revisão não autoriza canário, aplicação da migration no banco principal ou nova aquisição.

Escopo lido: contrato da Etapa 4, skills locais `pr-review`/`testing`, módulo e testes `extraction/firecrawlHtml`, `firecrawlHtmlRepository`, integração em `runtime.js`/`catalogo-local.mjs`, décima migration e verificador dedicado. As verificações completas de segurança são responsabilidade da revisão independente de segurança.

## Achado resolvido

**IMPORTANT — códigos seguros do parser HTML são descartados pelo runtime.** `we-electric-data/src/catalogo/runtime.js:15` (allowlist `SAFE_CODES`) e `:222` (tratamento de erro da extração).

Cenário: resposta B autorizada com `rawHtml` UTF-8 contendo `<meta charset="windows-1252">` chega ao parser aprovado. `extraction/html.js:91` rejeita como `HTML_ENCODING`, propagado por `isolatedRunner.js`; `extractNext` converte o código em `EXTRACTION_FAILED` por não estar na allowlist. O mesmo ocorre com `HTML_LIMIT` e `HTML_INVALID`. A tarefa falha com diagnóstico genérico, perdendo a razão específica do erro de parser que o contrato preserva. Probe independente: `diagnosticCode({code}, 'EXTRACTION_FAILED')` retornou `EXTRACTION_FAILED` para os três códigos. Sugestão: admitir os três códigos seguros e cobrir sua preservação no dispatch HTML.

**Resolução conferida:** o delta inclui os três códigos na allowlist (`runtime.js:31`) e três testes de preservação (`runtime.test.js:317`). Reexecução independente do ramo `firecrawl_html`, com payload válido e dependências em memória, agora devolve e encaminha cada código original a `finishTask`, mantendo `requiredRunOperation='extract'`. Sem achados adicionais no delta final.

## Evidência executada pelo revisor

- `node node_modules/vitest/vitest.mjs run src/catalogo/extraction/firecrawlHtml.test.js src/catalogo/runtime.test.js scripts/catalogo-local.test.js` no diretório `we-electric-data`: **PASS**, 3 arquivos, 138 testes, 2026-11-17 09:58 local.
- Mesmo comando após a correção: **PASS**, 3 arquivos, **141 testes**, 2026-11-17 10:11 local.
- `node node_modules/vitest/vitest.mjs run src/catalogo/localWorkbookDeposit.test.js src/catalogo/extraction/persist.test.js src/catalogo/extraction/html.test.js src/catalogo/extraction/isolatedRunner.test.js`: **PASS**, 4 arquivos, 69 testes, 2026-11-17 10:05 local; regressão unitária dos caminhos PDF/XLSX e parser HTML compartilhados.
- Probe read-only do limite do wrapper: resultado HTML estruturalmente válido com JSON de exatamente **16.777.216 bytes** passa `validateHtmlResult`; `firecrawlHtmlEnvelope` rejeita o envelope resultante como **EXTRACTION_OUTPUT_LIMIT**. Confirma que o limite inclui o wrapper.
- Probe read-only de `createCatalogRuntime.extractNext` com fila/pool/repository em memória e payload HTML válido: cada erro `HTML_ENCODING`, `HTML_LIMIT` e `HTML_INVALID` foi devolvido e encaminhado a `finishTask` como `EXTRACTION_FAILED`; `requiredRunOperation` permaneceu `extract`.
- Inspeção confirma seleção exclusiva de `data.rawHtml`, UTF-8 sem trim/reparo, rejeição de surrogates isolados, vinculação de URLs normalizadas ao alvo/allowlist, ausência de fallback para markdown/envelope, checksums do raw inclusive no reuso, recomputação local após objeto ausente e guarda imutável contra corrupção.
- Inspeção confirma ramo `firecrawl_html` separado de PDF e `local_workbook`, finalização com `requiredRunOperation='extract'`, runner fora das transações de autorização e segunda autorização antes do upload/finalização.

Nenhum arquivo de implementação foi alterado pelo revisor. Nenhum verificador compartilhado, conexão de banco, Storage ou runner Docker foi iniciado por esta revisão; nenhum `.env` legado foi carregado e nenhuma requisição Firecrawl foi feita. A execução real abaixo foi feita pelo implementador e sua evidência foi lida/conferida pelo revisor.

## Integração final conferida

`.catalogo-local/firecrawl-html/verification.json`, `verifiedAt=2026-11-17T13:10:31.013Z`: **PASS, 18 checks**, banco descartável com dez migrations, logins restritos e Storage privado reais. A evidência cobre cadeia durável/locators, reuso íntegro sem runner e entre runs preservando IDs/run_id, concorrência, quedas em upload/SQL, objetos ausentes/corrompidos, lease expirado, cancelamento e revogação de alvo/fornecedor/grant antes/durante parsing e bloqueio durante upload.

Captura real: **350.684 bytes UTF-8**, **349.525 unidades UTF-16**, SHA256 `2aea702eb7a9f19767b70b467e861f1c93242ce703de33715b92b4f88c8fb5e8`; duas execuções determinísticas no container aprovado, **10.197 nodes/482 links**. Banco principal preservado com **9 migrations**, `principalUnchanged=true`; fixture descartável e **49 caminhos** próprios de Storage limpos. Verificador compara snapshots de fontes/reservas/tentativas/budgets, artefatos/intents e tabelas semânticas antes/depois, exige 5.215 candidatos e zero veículos/observações/gold; **externalProviderCalls=0, paidCalls=0**.

As três correções finais de nomes de tabelas no verificador (`silver.candidates`, `silver.vehicles`, `gold.vehicles`) foram conferidas contra a evidência PASS. Regressões integradas B/C/PDF/HTML/XLSX e Harness full permanecem sob coordenação do root no gate HIGH global; não foram alegadas como executadas por esta revisão.
