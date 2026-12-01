# Etapa 4 — revisão independente da persistência

2026-11-05. **Veredito: APPROVE no recorte de persistência.** Código estável e evidências finais reconciliados, sem finding adicional bloqueante. A aprovação não encerra o gate integral da etapa 4; a existência de testes não foi tomada como prova de execução.

## Recorte e resultado

Contrato: [etapa4-persistencia-contrato.md](etapa4-persistencia-contrato.md). Revisados diretamente os arquivos novos `extraction/persist.js`/teste e `extractionRepository.js`/teste, o delta de `runtime.js`/teste, `operations.js`/teste, `scripts/catalogo-local.mjs`/teste e `scripts/verify-catalogo-extraction.mjs`. `privateStorage.js`, schema PDF e runner congelados servem de contexto; não foram alterados nesta revisão. Skill Supabase aplicada.

Nenhum finding novo identificado no recorte. Identidade e envelope têm serialização canônica, descritor selecionado pelo host, validação estrita e hash/limite dos bytes finais. Reuso confere metadados e objeto privado, reconstrói o envelope e preserva o run produtor. Conflitos não autorizam overwrite nem fallback remoto. Inserção usa metadados do original e não o atualiza.

O lock por chave abrange leitura, parser, upload e registro. Transações de autorização cercam leitura e persistência, sem permanecer abertas no parser; task/tentativa/run/fonte são revalidados antes dos efeitos e do commit. Fonte fica bloqueada durante o Storage conforme o contrato. A conclusão usa a mesma conexão/transação para o fence opcional de run `extract`, conservando a chamada padrão de aquisição.

As duas correções de disponibilidade identificadas na revisão de segurança foram conferidas: timeout SQL de 10 s para espera de locks e remoção da aquisição de segunda conexão durante a conclusão. Detalhes e limites em [etapa4-persistencia-security.md](etapa4-persistencia-security.md).

## Evidência reconciliada

- `.catalogo-local/evidence/etapa4-persistencia.json`, `2026-11-05T12:24:47.230Z`: **15 checks PASS** em PostgreSQL descartável 15422 e Storage privado real 15421. Usa logins dedicados sem superuser/bypassrls; cobre concorrência entre runs, reuso sem parser, quatro conclusões com pool de quatro conexões, upload órfão/divergência, objeto ausente/corrompido/negado/indisponível, revogação/termos, expiração, token/tentativa/run/payload/operação inválidos, cancelamento e contenção com timeout.
- A fixture revalida PDF e saída previamente preservados por hash/schema; registra **11 chamadas ao runner injetado, zero parses isolados, downloads externos e chamadas pagas**. Não é evidência de nova execução do parser real. Cleanup confirma remoção do banco/objetos de fixture e preservação de roles/histórico de migrations principais.
- `.catalogo-local/evidence/etapa4-persistencia-cli.json`, `2026-11-05T12:27:15.999Z`: composição real do CLI com o original preservado de 2013 (`7c14530c-a8e0-459e-8b0f-6a0769c6423f`), um filho `0e1a609c-6443-420a-9e67-f9845a3c4247`, **4.025.186 bytes**, SHA-256 `9635b6626ef1112352c2719bf59554354e34584ef9b80251cfa4321e48336833`. O verificador confere SQL, metadados herdados, hash/bytes privados e envelope canônico; o resultado coincide com a saída PDF aprovada em cache. Primeiro run concluiu na segunda tentativa após falha ambiental de Docker no sandbox; outro run reutilizou o mesmo filho. Tasks de ambos os runs estão `succeeded`. Nenhum parse adicional do original de 2026 foi exigido nesta composição autorizada.
- Harness full final **PASS**, `2026-11-05T12:30:28.186Z`, conferido diretamente em `.claude/observability/state/last-validation.json` e no registro mensal `validations-2026-11.jsonl`: coletor **586 PASS / 8 SKIPPED** em 25 arquivos, backend **81**, frontend **56**, Harness **243**; lint dos três apps, build, scanner de **136 arquivos** e sintaxe de **84 arquivos** PASS. Auditoria do coletor: **zero vulnerabilidades**; warnings anteriores de backend/frontend permanecem em **7/8**. Os oito skips opt-in não contam como integração executada; as provas locais acima são separadas. A suíte completa do coletor inclui as regressões de aquisição, runtime e operações padrão.

## Limites

Não executei novamente unitários, integração ou Harness nesta revisão; a coordenação executou essas verificações e os resultados finais foram lidos diretamente. Não há nova migration, grant, ledger, fila ou dependência neste delta. A revisão não aprova semântica, silver/gold, publicação, produção, Firecrawl ou a etapa 4 completa. Objetos privados órfãos após upload seguido de rollback são comportamento previsto no contrato.

Os registros de run continuam `pending` mesmo com tasks concluídas: é o comportamento anterior da camada de operações, que não agrega o encerramento do run. A evidência registra essa diferença; não se declara run encerrado. O fechamento operacional de runs permanece pendente antes do gate integral da etapa 4, fora deste fechamento delimitado de persistência e locks.
