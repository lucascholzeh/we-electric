# Etapa 4 — depósito privado dos quatro XLSX recebidos

12/11/2026. Implementação do contrato fechado em `etapa4-proximo-bloco.md`.
**Incremento aprovado e instalado exclusivamente no principal local.** SQL47ea...
final8grupos PASS `2026-11-12T18:35:58.497Z`; full807/8skip,81,56,243 PASS
`2026-11-12T18:37:18.822Z`, scanner200/sintaxe116/lint/build PASS, audit coletor0.
Avisos preexistentes backend/frontend mantidos. Reviews finais PASS, MEDIUM fechado.

Operação real PASS `2026-11-12T18:58:33.571Z`: quatro lotes3799 candidatos,
paginações/defer/replays;12 objetos privados novos preservam os5 anteriores.
Principal7 migrations/artifacts17/sources2/Storage17/batches6/candidates5215;
usuários/veículos/observações/gold0. Prova `.catalogo-local/workbook-principal/verification.json`.
Falha inicialCLI2023 não reproduzida; segunda tentativa instrumentada real concluiu
e replayCLIreal reutilizou IDs, sem mudar produto/schema. Detalhe DI/CLI e limites
em `recovery-summary.json`/`diagnostic-once.json` adjacentes.

Etapa4 integral, identidade real versão+ano-modelo, piloto50, publicação e etapas5–9
continuam pendentes. Notas de aplicação pendente abaixo são históricas.

## Caminho operacional

O depósito é uma aquisição local, na operação existente `acquire`; o worker
`workbooks` usa os mesmos fences de run/task/attempt/lease. O enum de conclusão
passa a aceitar `acquire`, com os mesmos checks de cancelamento e mismatch usados
em `extract/normalize`. Esse esclarecimento mantém as operações do plano separadas:

1. Reviewer registra a fonte local `inmetro-local-converted-quarantine-v1`,
   com o texto operacional exato exportado como `WORKBOOK_TERMS`. Essa retenção
   privada decorre dos quatro arquivos recebidos aceitos no plano; não declara
   licença INMETRO/fabricante, original oficial ou direito de redistribuição.
2. `workbook-enqueue <approvedSha256> <runKey>` confere todos os bytes locais
   antes de criar run/task; somente quatro hashes do descritor são aceitos.
3. `workbooks <runId> [limit]` deposita dois objetos privados e imutáveis:
   XLSX recebido (`local_submission`) e JSON histórico (`derived`, filho do
   recebimento). Artefato e manifesto append-only são registrados juntos.
   A resposta traz `artifactId` do recebimento, `rawArtifactId` e o diagnóstico
   `LOCAL_WORKBOOK_PROVENANCE_PENDING`; conclusão técnica não resolve procedência.
4. `extract-enqueue <artifactId-do-recebimento> <runKey>` seguido de
   `extract <runId> [limit]` lê somente Storage e registra o terceiro objeto:
   envelope canônico do bruto aprovado. Não executa parser nem consulta a origem.
5. `candidates-enqueue <artifactId-da-extração> <runKey>`, `candidates`,
   `candidates-list`, `candidate-show` e `review-check/apply` reutilizam o fluxo
   existente, com dispatch explícito XLSX. Política
   `inmetro-local-xlsx-review-v1`: somente `defer/reject`, identidade nula,
   até28 decisões distintas e request até1MiB.

O bruto histórico conserva exatamente seus bytes e SHA próprio; o envelope
canônico tem identidade distinta. Ambos fixam o parser SheetJS0.20.3 da imagem
histórica `607456dc091ea0757713821dedd57d8787a8067c3f4f502a279679a67bf1b9ce`.
Não se atribui a imagem PDF atual à extração XLSX antiga. O descritor fechado
`fixtures/inmetro-local-workbooks.json` fixa também hash do layout e hashes
históricos/canônicos dos resultados. SHA canônico do descritor:
`41691310f29c077821b7fab0000c429ca95223a36e086b3994086979523357ea`.

## Integridade e fronteira de revisão

Migration nova gerada pela CLI: `20261112180117_catalogo_local_workbooks.sql`.
As seis migrations instaladas permanecem intactas. Manifesto obrigatório por
trigger diferido, FK/append-only/RLS, fonte local separada, pai oficial nulo e
procedência incompleta em descendentes. Funções privadas com `search_path=''`,
descritor fechado, locks de fonte e leases revalidados antes do commit.
Somente ingest executa depósito/staging; reviewer autoriza fontes e aplica
decisões. Helpers, manifests INSERT e caminhos de publicação permanecem privados.

Correção C2 de integridade SQL: o INSERT herdado em `bronze.artifacts` permitia
ao ingest criar um filho `extraction` falso sob recebimento local válido. Um
trigger `BEFORE INSERT SECURITY INVOKER` passa a exigir que esse registro seja
feito pelo owner confiável da tabela, observado por `current_user`. O registrador
privado existente é `SECURITY DEFINER`, tem o mesmo owner (`postgres` nesta
migration local) e verifica o envelope canônico completo e o hash do resultado
fixado antes do INSERT. Os demais metadados do depósito, bruto e extração são
revalidados no reuso e na persistência do lote. O deploy depende dessa propriedade
de ownership; o verificador a consulta explicitamente. Isso prova o caminho de
registro SQL e seus metadados; a existência física e os bytes no Storage
continuam sendo verificados pelo host. Não se afirma que SQL lê Storage.

Nenhum dos28 campos lexicais é deduplicado ou completado. Marcadores, erros,
stub/ausência, zero, diagnósticos e cabeçalhos/células são conservados. A quarentena
vale para qualquer ancestral `local_submission` e para todo artefato da fonte
local; falsamente rotular um artefato como original não habilita complemento.
As políticas PDF mantêm seus hashes/requests/replays e recusam essa quarentena
nos slots de identidade, contexto e valor. Complementos técnicos autorizados
de outras fontes continuam sob suas regras anteriores.

## Evidência e estado

- Focais host/CLI/operações:225PASS,8opt-in históricos não executados neste comando.
- ESLint dos arquivos novos/alterados PASS; preflight `node --check` do verifier PASS.
- Primeiro ensaio integrado comprovou vazio7 e upgrade6/replay PDF; parou no
  enum de conclusão que ainda não aceitava `acquire`. Corrigido com testes de
  sucesso/mismatch/cancelamento. Ciclo1 funcional; não houve mudança de regra SQL.
- Verificador `scripts/verify-catalogo-local-workbooks.mjs`: **PASS7 grupos em
  2026-11-12T18:17:27.139Z**, após a correção. Storage real privado; DBs
  descartáveis e roles reais. Cópias de8
  entradas sob fixtureUUID guardada ficam indisponíveis depois do depósito;
  diretórios originais nunca são movidos. Nenhuma chamada externa/paga/parser.
- Contagens952/1193/893/761=3799, todos28 campos idênticos ao adaptador e
  paginação sem perda/duplicação. Casos reais HB20/versões distintas,
  ausente/stub, marcador, zero e `#VALUE!` conferidos. Check sem escrita,
  defer/reject/replay, duas políticas PDF antigas/replay, limites e
  quarentena ancestral/fonte nos slots identidade/contexto/valor PASS.
- Fonte revogada, lease expirada, descritor adulterado e concorrência/replay
  foram rejeitados ou retomados como previsto, sem lote parcial. Recuperação
  comprovada nas fronteiras upload, SQL e conclusão da task.
- Limpeza PASS:12 objetos privados da fixture e dois DBs descartáveis removidos;
  cópias temporárias removidas; principal com seis migrations, roles e contagens
  integralmente preservados. Zero novos veículos/observações/gold, parser,
  download externo ou chamada paga. Prova detalhada em
  `.catalogo-local/local-workbooks/verification.json`.
- Review independente identificou o MEDIUM acima. Reprodução SQL real anterior
  à correção confirmou952 candidatos aceitos com filho falso de hash0, bytes2,
  caminho/tipo/edição/URL arbitrários, lease normalize válido e output fixado.
  SQL anterior SHA `ac4a1ed9eab24fc5e79db040649154bb9c49ead7f776d75f1d6e729859f65edb`;
  prova em `.catalogo-local/local-workbooks/finding-before-c2.json`, com DB
  descartável removido, zero chamadas Storage/parser e principal6 preservado.
- SQL C2 SHA `47ea34dc56ff1f6699973906ec8374d7e19d3f8293948a6b96443d45e0055f65`.
  Focais225PASS/8skip, ESLint e preflight PASS. **Ensaio integrado final8 grupos
  PASS em2026-11-12T18:35:58.497Z**, com negação específica
  `23514/LOCAL_WORKBOOK_INTEGRITY` do INSERT direto e
  `23514/LOCAL_WORKBOOK_PROVENANCE_PENDING` no staging por pai `derived`/falso
  `original` da fonte em quarentena. Os quatro caminhos legítimos continuaram
  gerando exatamente3799 candidatos, com todos28 campos preservados.
- Na primeira execução C2, `attempts_check` interrompeu a simulação de retomada
  antes do novo guard: o `finished_at=clock_timestamp()` seria anterior ao
  `started_at` já gravado. A causa da ordenação do relógio não foi estabelecida.
  A fixture agora representa uma tentativa realmente antiga, envelhecendo também
  seu `started_at` quando força a lease expirada; nenhuma regra de timestamp do
  produto foi alterada. Logs passam a preservar o detalhe de falha SQL.
- O `verification.json` atual corresponde ao SHA C2 final acima. Limpeza e
  preservação do principal/roles/hashes também PASS nessa execução final.

Próxima ação: reviews independentes do delta e Harness full pelo coordenador.
Operação principal local somente após o
gate aprovado, com reviewer registrando a base limitada de retenção acima.
