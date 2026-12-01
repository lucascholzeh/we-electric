# Etapa 3 — revisão funcional independente do coordenador C

Revisão local em 2026-11-16 contra
[etapa3-coordenador-contrato.md](./etapa3-coordenador-contrato.md). Revisão
funcional fechada sem findings pendentes no alcance descrito. Não constitui
aprovação operacional de chamada paga ou promoção ao principal. As correções
C-S01 a C-S04 pertencem à revisão security e não são duplicadas aqui.

## Findings corrigidos e revalidados

- **C-F01 / P2 — captura vazia íntegra não conseguia fechar failed (fechado).** A
  migration C exigia `ar.byte_length>0` no ramo request de `reconcile_credits`.
  B permite envelope vazio íntegro, cujo
  replay retorna `RESPONSE_JSON`; o helper de revisão permite classificá-lo
  como failed após a verificação dos bytes. Entretanto, review confirmed/failed
  com custo individual comprovado falha na reconciliação e reverte a revisão.
  Corrigido somente o ramo request para `>=0`, mantendo hash/vínculos exatos e
  o ramo page legado. O verifier real final comprova vazio, texto não JSON e
  raiz array recusando succeeded e permitindo confirmed/failed + reconciliação
  + finalização failed nos dois destinos descartáveis.
- **C-F02 / HIGH — verificação inicial legada podia remover suspensão paga (fechado).**
  C permite aprovar política sem `verified_at` legado. A função antiga
  `verify_credit_budget`, em `20261028140817_catalogo_acquisition_ops.sql:82–84`,
  continua disponível ao reviewer e limpa `suspended_reason` incondicionalmente
  na primeira verificação. Após excesso de cobrança ou revisão divergente
  suspender uma política ativa, essa chamada legada pode remover a suspensão e
  habilitar novas requests. A migration C agora envolve a função legada com
  uma proteção que recusa política ativa e revoga EXECUTE do helper renomeado.
  O verifier real final comprova excesso de cobrança, recusa da verificação
  legada, budget inteiro inalterado e bloqueio de nova request. As oito
  migrations anteriores permanecem intactas.

## Escopo inspecionado

Lidos `paidCoordinator.js`, `paidRuntime.js`, `paidReview.js`, `operations.js`,
`runtime.js`, `scripts/catalogo-local.mjs`, builder de request, A/B versionados e
os trechos de orçamento/reserva/revisão/finalização da migration C.

No estado lido, o caminho direto recusa run `acquire_firecrawl` antes de claim;
extração exige run `extract`; a CLI paga é explícita e usa limit=1 por padrão.
Enqueue pago pede `maxAttempts=1`, também validado na reserva SQL. O coordenador
faz commit da reserva/contexto antes do transporte, persiste uma captura viável
por B e marca incerteza sem chamar finalização automática. O recovery não recebe
transporte. O helper de outcome exige HTTP200, `success===true`, status documental
2xx/304 e `rawHtml` string não vazia. Builders/replay reconhecem v1 e v2 sem
transformar base64 ou materializar documento HTML.

O delta de `artifactRepository.js` delega os locks response à função privada
SECURITY DEFINER já autorizada ao reviewer, que confere task/run/attempt/reserva
e fontes/grant na mesma ordem. O caminho original mantém seus locks anteriores.
Isso resolve o erro real 42501 no replay reviewer sem conceder UPDATE ao papel.

## Validação e limites factuais

Executado independentemente após o autor declarar o estado estável:

- `node node_modules/vitest/vitest.mjs run src/catalogo/paidCoordinator.test.js`
  — **28/28 PASS**, 15:08 local. Inclui request v1/v2 fechado, commit antes do
  envio, falhas sem segundo POST, captura após falha de COMMIT, recusa antes de
  reserva, default runAll=1 sem finishTask automático, maxAttempts=1 e outcome
  HTML estrito.
- Probe local da CLI com todas as dependências externas falsas — PASS para
  `paid-acquire` usando limit=1 e somente runtime pago, papel ingest no envio,
  papel reviewer no finish e recusa de limit=101 antes do roteamento.

Lidos o verifier final e
`.catalogo-local/firecrawl-paid/verification.json`: **44 checks PASS**, em
`2026-11-16T18:07:04.669Z`, executados pelo autor com PostgreSQL restrito e
Storage local real em destinos descartáveis vazio/upgrade8. A leitura confirma
os testes dos dois findings, replay reviewer/v1, cap 200/1000, preservação da
reserva legada uncertain, corrida na última unidade e recusa acima do cap,
reserva commitada antes do envio sem budget lock durante transporte, restart
sem retry, atomicidade review/reconcile, finalização idempotente e cancelamento.
O report registra principal com sete migrations inalterado, cleanup de bancos,
papéis e 19 caminhos de Storage, 22 dispatches sintéticos e zero chamadas
provider/pagas. Isso é evidência integrada inspecionada por leitura, sem uma
segunda execução SQL independente desta revisão.

| Arquivo | SHA-256 conferido |
| --- | --- |
| Migration C `20261116174920` | `4f20d3d89e92e8be11e15ec88d83df151679f286253b8f4e3ea33da3fa83b97d` |
| `artifactRepository.js` | `b9d33157473d12c47612b70773f506c9729d381e2b1427f067bc0b4209c965dd` |
| `paidCoordinator.js` | `8dc2a2da4e2c5879e05afa5f8057b90e4bbee30e447ab70c6575a1bda5997e65` |
| `paidReview.js` | `512d726d33af1d5832754841f97cdef3a7c96b40b81be34a516c85118666f8f0` |
| `paidRuntime.js` | `a64b366099a0665a05bf4d3638d583a55e8eb0dc2490a85e5ed259f38a844d8a` |

Não foram usados DB, provider, credenciais, pesquisa externa ou Harness full
por esta revisão. A conclusão descreve os cenários efetivamente demonstrados,
sem afirmar exaustividade de concorrência ou validar custo/configuração de
conta real. SQL/security e Harness final permanecem gates coordenados pelo root.
