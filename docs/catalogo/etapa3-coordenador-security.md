# Etapa 3 C — revisão independente de segurança

2026-11-16. Parecer **aprovado para os hashes abaixo**, sem finding aberto,
contra `etapa3-coordenador-contrato.md`. A autorização hospedada e o teto de
1.000 já estão fechados no contrato. Este parecer não atesta implantação,
chamada paga real ou Harness full; o fechamento integrado cabe ao coordenador.

## Findings corrigidos e rechecados

| ID | Severidade | Problema encontrado | Correção verificada |
| --- | --- | --- | --- |
| C-S01 | Média | URL literal no contexto diferia da URL normalizada enviada pelo transporte. | `validatePaidTarget` recusa `url.href !== payload.url` antes de enqueue/reserva; v1 permanece compatível. |
| C-S02 | Média | Chave idempotente de política não passava pelo fence de segredo das referências. | `p_key` integra o filtro SQL; wrapper JS aplica o mesmo filtro. Evidência SQL recusa antes de criar política. |
| C-S03 | Média, funcional/contábil | Falha JSON abortava revisão de captura íntegra, inclusive corpo vazio. | Helper trata exclusivamente `RESPONSE_JSON`, emitido depois de autorização/integridade por B; sucesso continua recusado e falhas de integridade não são capturadas. |
| C-S04 | Alta | Enqueue persistia URL/runKey contendo a credencial antes do fence do coordenador. | Fence literal sobre todos os campos de entrada antecede consultas/escritas no enqueue. Quatro casos independentes confirmam zero createRun/enqueue. |
| C-F01 | Média; revisão funcional | Ramo request exigia corpo não vazio para reconciliar captura íntegra. | Ramo request aceita comprimento zero; ramo page legado mantém a exigência anterior. Evidência real confirma failed para vazio/não-JSON/array. |
| C-F02 | Alta; revisão funcional | Verificação legada podia limpar suspensão de budget com política ativa. | Wrapper SQL bloqueia a via legada quando `paid_policy_id` existe; função legada renomeada fica sem EXECUTE para papéis operacionais. Evidência real mantém suspensão após overrun. |

Também rechecado o ajuste de permissões do reviewer: o ramo response de
`ArtifactRepository.withAuthorizedAcquisition` delega os locks de task/run à
função SECURITY DEFINER já autorizada. Continua a ordem advisory → task → run →
attempt → reservation → fontes por UUID → grant → intent, sem conceder UPDATE
adicional ao reviewer e sem alterar o ramo original.

## Versão revisada

| Arquivo | SHA-256 |
| --- | --- |
| `20261116174920_catalogo_paid_coordinator.sql` | `4f20d3d89e92e8be11e15ec88d83df151679f286253b8f4e3ea33da3fa83b97d` |
| `paidCoordinator.js` | `8dc2a2da4e2c5879e05afa5f8057b90e4bbee30e447ab70c6575a1bda5997e65` |
| `paidReview.js` | `512d726d33af1d5832754841f97cdef3a7c96b40b81be34a516c85118666f8f0` |
| `paidRuntime.js` | `a64b366099a0665a05bf4d3638d583a55e8eb0dc2490a85e5ed259f38a844d8a` |
| `artifactRepository.js` | `b9d33157473d12c47612b70773f506c9729d381e2b1427f067bc0b4209c965dd` |
| `acquisition/firecrawlContract.js` | `d0a390ec1081ad44aec1d1f674acec3bb52ff84f828e7942a5536b2a2ae07bec` |
| `acquisition/firecrawl.js` | `1aa36cea3fdbc27f90e62fcc8dc00b321ccd914f15f6d781a4bbdff7e8c5991c` |
| `acquisition/response.js` | `09e435e90055f57b8cde47156c0ba24ccfc5ff941a1188d76271fee7b4799e53` |
| `acquisition/responseCodec.js` | `ac79600e8bbd6aa8123c1ca443fcf433529e5d770ad186e8ee1213f619ea9012` |
| `operations.js` | `48791f8729ee5879f287e7d541aa7ec51a02d8620de86f9ad95d0ba79894b60d` |
| `runtime.js` | `42f4497e719f2e958e9f44678a696c861ddf098ee75d613fb142a605d1f916f0` |
| `scripts/catalogo-local.mjs` | `db69ccf9be0df4e7b441eb8c2317179e9a6f8464096bacde47a6f54a9a082290` |
| `scripts/verify-catalogo-paid-coordinator.mjs` | `c262d59bb699739bfb57378b5f22d3924046a1bf21dac145dcbec0f3571443d8` |

## Evidência e controles

Execução independente em `we-electric-data`:

```text
node node_modules/vitest/vitest.mjs run src/catalogo/paidCoordinator.test.js -t 'rejects secret in enqueue|does not normalize a noncanonical'
5 PASS, 23 skipped; 257 ms.
```

Lidos o verifier e `.catalogo-local/firecrawl-paid/verification.json`, SHA-256
`f70105c444b52d7b18df3793646ff6012c97f20fc0ff69c6947beaed0b005346`:
PASS, 44 checks, `verifiedAt=2026-11-16T18:07:04.669Z`. O hash SQL registrado
coincide com a versão revisada. A execução real foi feita pelo autor; este
reviewer não repetiu banco ou Storage.

As asserções examinadas cobrem instalação/upgrade8, replay v1 e orçamento legado
preservados; capacidades 200/1.000 e compromisso legado incerto; disputa da
última unidade e recusa acima do cap; grants e funções reviewer; RLS com grant
temporário amplo para DELETE; política sem segredo; contexto v2 durável antes
do transporte falso; fonte bloqueada e ausência de budget lock durante dispatch;
timeout/429/500/falhas de Storage/SQL e restart sem novo envio; review unresolved,
atomicidade review/reconcile, raw incomplete vinculado ao hash/intent/contexto,
finalização sem lease ativo, idempotência e cancelamento; suspensão por overrun
e divergência terminal sem redução de custo.

Estática adicional: tabelas de política/request/review/finish têm SELECT para
ingest/reviewer, RLS somente de leitura e triggers append-only; escritas passam
por funções SECURITY DEFINER com `search_path=''` e EXECUTE restrito. A política
calcula comprometido no banco e mantém reservas antigas/incertas. A única via
de envio do coordenador exige reserva recém-criada e commitada; recovery não
recebe transporte/chave. Dispatch retém locks de tarefa/fontes/grant; B somente
persiste após a saída dessa transação, evitando advisory B dentro do dispatch.
Review não promove nem modifica o envelope bruto. CLI tem comando pago explícito
e limite padrão um; runtime direto recusa run pago antes de claim. Configuração
local guarda DB/Storage em loopback; não usa `.env` global de produção nessa via.

O relatório registra 22 dispatches sintéticos, zero chamadas externas/pagas,
cleanup de bancos/papéis e 19 caminhos de Storage, oito migrations anteriores
inalteradas e sete instaladas no principal. Preservação principal é conferida
por fontes/budgets completos e contagens de artifacts/intents, não por hash
integral de toda linha preexistente.

## Limites

A evidência SQL/Storage é do autor e foi inspecionada; somente os cinco testes
focais acima foram executados independentemente nesta revisão C. A suíte real
não pretende explorar todo escalonamento possível de concorrência; parte dos
grants amplos é sustentada pela análise estática das políticas por operação.
Detecção de segredo é literal ou por padrões conhecidos, sem prova de ausência
sob todas as codificações. Reviewer permanece responsável pela prova individual
de cobrança; fixtures não demonstram custo real nem validação de conta.

Nenhum banco, rede, `.env`, chave, fornecedor ou produção foi acessado por este
reviewer. Não houve edição de código de produto. A origem permitida da chave
na configuração local dedicada não foi transformada em gate adicional.
O pequeno ajuste de fixture B `resetBudget` de TRUNCATE para DELETE sem CASCADE
também foi lido, sem finding de segurança.
