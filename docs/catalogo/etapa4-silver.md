# Etapa 4 — host de candidatos e revisão silver

2026-11-09. Incremento implementado conforme [contrato](etapa4-silver-contrato.md) e [interface SQL](etapa4-silver-sql.md). A migration `20261107013523_catalogo_silver_candidates.sql` permanece somente no disco e nos bancos descartáveis dos verificadores. O principal conserva quatro migrations. Nenhuma confirmação de veículo real, gold ou piloto é declarada aqui.

O host recebe o UUID do filho bronze, lê original e envelope do Storage privado local, confere tamanho, SHA-256, envelope canônico e descritor aprovado e executa somente o adaptador puro. Preserva a saída integral em lote/linhas, com reconstrução canônica na ordem original. Staging não cria subjects nem observações. A task `normalize` termina tecnicamente sem esperar revisão humana; status e listagem expõem pendências semânticas separadas, inclusive quando outro run reutiliza o lote.

A revisão exige proposta estrita versionada, hash do candidato, cabeça anterior e snapshots explícitos de identidade. O reviewer dedicado resolve localizadores nos bytes preservados. Claims de identidade/valor devem corresponder aos textos; tradução de contexto se restringe ao descriptor aprovado. Complementos têm preflight de 32 objetos/128 MiB acumulados, leitura Storage limitada e SHA-256 verificado. Propostas locais usam leitura limitada a 1 MiB durante a leitura e UTF-8 fatal. Check não grava; apply repete a preparação e chama a função SQL numa única transação, incluindo evidências de contexto sugeridas.

Comandos locais disponíveis em `we-electric-data/scripts/catalogo-local.mjs`:

```text
candidates-enqueue <extractionArtifactId> <runKey>
candidates <runId> [limit]
candidates-list <batchId> [afterOrdinal]
candidate-show <candidateId>
review-check <proposal.json>
review-apply <proposal.json>
status <runId>
```

Enqueue/staging/inspeção usam ingest; check/apply usam reviewer. Os logins e Storage são obtidos exclusivamente dos arquivos locais dedicados; não há fallback administrativo nem leitura do `.env` legado. `candidate-show` oferece payload completo, histórico, pendências e UUIDs sugeridos de evidência. Decimal permanece string exata. A política inicial cobre somente os quatro consumos líquidos de 2013; demais campos continuam preservados e pendentes.

Evidência inicial desta retomada: seis arquivos focais, **145 testes PASS e 8 PostgreSQL opt-in skipped**, em 2026-11-09 15:54:26 America/Sao_Paulo. Incluem `normalize` sucesso/cancelamento/operação divergente, estados/listagem, claims `99.99`/`110.25`/`10.255` contra `10,25`, budgets e proposta 1 MiB/UTF-8. Comando:

```text
node node_modules/vitest/vitest.mjs run src/catalogo/candidates/candidates.test.js src/catalogo/candidates/runtime.test.js src/catalogo/operations.test.js src/catalogo/runtime.test.js scripts/catalogo-local.test.js scripts/catalogo-proposal.test.js
```

`node scripts/verify-catalogo-silver.mjs`: **PASS final em `2026-11-09T18:58:10.483Z`, sete grupos**. Os 448 candidatos reais são reconstruídos integralmente, com Storage somente leitura, reuso entre runs, paginação sem perdas/duplicações e pendências separadas. Quatro workers reutilizam o mesmo lote e concluem simultaneamente com pool máximo quatro. Uno de duas/quatro portas e outro candidato são inspecionados e diferidos apenas no banco descartável. O wrapper `reviewCheck` preserva as contagens de 11 tabelas; propostas concorrentes rejeitam cabeça obsoleta e a mesma reviewKey rejeita request alterado. A promoção exclusivamente sintética gera uma observação confirmed com contexto técnico completo e evidenciado, actor `catalogo_reviewer_local`, vínculos íntegros, rollback e retry dos mesmos IDs; gold permanece vazio. Cancelamento, lease expirado e operação divergente impedem staging/conclusão. Banco descartável removido; roles existentes reutilizados sem alteração; principal e hashes das cinco migrations preservados. O relatório está em `.catalogo-local/silver/verification.json`. Lint focal dos arquivos novos/afetados: PASS, sem avisos.

Hashes SHA-256 do código estável após o verificador final:

| Arquivo | SHA-256 |
|---|---|
| `candidates/contract.js` | `d49475220e37208548561660ad40ea6e2ee74f66628f20b937fac57e98219230` |
| `candidates/persist.js` | `d78ef6b5a56be0466dd184bf2fcfa8399b7d9e8a257b3e2d12f40ee003e8d8d5` |
| `candidates/review.js` | `a54ee0d5da14ba24f1bb8449b78a7c9fde1dba285063ed590959c3e904dfb29d` |
| `candidates/runtime.js` | `8645b494ca3e7257cdd5a26294ce7a209bd22e90ca19480c4b5dfb716d4bb4a3` |
| `candidateRepository.js` | `0a84c76304d63d95979601c0a20ccd830669af22b39761af7a595dc33310dfd3` |
| `silverReviewRepository.js` | `a74c3b2b4f8bb5c5d359bf11a68a165f96fee4bd1b5510b57dd70cef21f5a544` |
| `scripts/verify-catalogo-silver.mjs` | `b5d8c2e1bbead51313da1694f27224bc09f3b12571e20da475c9f014e686bdfe` |

O gate SQL prévio de `2026-11-07T01:46:04.151Z` já cobre instalação vazia/upgrade legado, grants/RLS, fechamento do bypass anterior, conflito/resolução/correção e atomicidade com logins reais; não foi repetido indiscriminadamente. Revisões independentes: [funcional](etapa4-silver-review.md) APPROVED, [segurança host](etapa4-silver-host-security.md) PASS e [segurança SQL](etapa4-silver-sql-security.md) PASS. Harness full final PASS em `2026-11-09T18:58:58.183Z`: coletor722/8skip, backend81, frontend56, Harness243, lint/build/scanner PASS e audit produção coletor0. Os oito skips opt-in não substituem as provas reais separadas acima. Gate técnico deste incremento aprovado; operação no principal local deve ser comprovada separadamente.

Limite dos dados reais: o PDF2013 não fornece evidência suficiente de ano-modelo para identidade canônica. `defer` mantém a ocorrência documental, sem criar veículo. A fixture sintética distingue identidade, documento complementar e contexto técnico e não entra nas contagens do piloto. Parser, download, build e chamadas pagas: zero nesta prova.

## Operação no principal local

Concluída em `2026-11-10T02:43:00.504Z`, após aprovação dos gates. Wrapper `migrate` aplicou somente a migration pendente; histórico passou de quatro para cinco entradas. CLI real gravou 448 candidatos no lote `64eb847c-b2be-4aee-b49e-4f0b60e76275`, concluiu o run `8c2ba363-8210-4fcc-8e9f-ba28aac0347a` e percorreu todas as páginas sem perda/duplicação. Run `f1dea003-7713-4162-bd9c-785b6a84381f` reutilizou o mesmo lote. Inspeção e review-check/apply/replay mantiveram uma ocorrência como deferred por ausência de ano-modelo comprovado, sem identidade canônica. Contagens de artifacts4/sources1/Storage4/usuários0/veículos0/observações0/gold0 preservadas. Relatório `.catalogo-local/silver-principal/verification.json`; saídas completas adjacentes, sem credenciais. Zero parser, download ou chamada paga.

A recuperação local que antecedeu essa operação está documentada em [correcao-recuperacao-local.md](correcao-recuperacao-local.md). Harness full posterior à configuração: PASS `2026-11-10T02:40:58.051Z`, mesmos 722/8skip,81,56,243; revisão independente da configuração PASS. Os parágrafos anteriores sobre principal com quatro migrations descrevem os ensaios descartáveis anteriores, não o estado operacional vigente.
