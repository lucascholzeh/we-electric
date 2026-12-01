# Etapa 3 — implementação C hospedada, teto total 1.000

Implementação HIGH de 16/11/2026 do
[contrato C aprovado](./etapa3-coordenador-contrato.md). A autorização hospedada e
o teto de 1.000 foram incorporados ao código. A validação abaixo usou somente
transporte falso e fixtures sintéticas em PostgreSQL/Storage locais descartáveis.
Na validação inicial não houve promoção de B/C ao banco principal nem chamada
paga. A operação real posterior, executada pela sessão principal após os gates,
está registrada separadamente abaixo.

## Comportamento implementado

`acquisition/firecrawlContract.js` preserva v1 e define v2 fechado com `rawHtml`,
`parsers:[]`, `proxy:'basic'`, `redactPII:false` e as demais opções aprovadas.
O transporte mantém limite de 50 MiB/120 s, endpoint fixo, TLS e socket pinned.
V2 recusa URL que o parser normalizaria, antes da reserva/POST. Contexto durável
e corpo enviado usam o mesmo builder. Persistência e codec B aceitam somente
versões conhecidas, sem mudar identidade, bytes ou replay v1.

`paidCoordinator.js` só alcança o transporte nativo após criar e commitar uma
reserva nova de uma unidade `request` e seu contexto. Revalida lease, política,
cancelamento, duas fontes e grant em transação de dispatch. Os locks permanecem
durante o transporte limitado, sem lock de orçamento ou advisory B na rede.
Depois, a captura completa passa por B e a reserva/tarefa ficam incertas até
revisão, inclusive para HTTP 200. Uma captura completa ainda é preservada quando
o COMMIT do dispatch falha. Recuperação não recebe transporte nem credencial e
nunca repete POST; ausência de bytes conserva o compromisso.

`paidReview.js` confere replay/integridade B antes de registrar a revisão.
Somente erro `RESPONSE_JSON`, produzido após essas verificações, permite revisar
envelope vazio/não JSON/array como `failed`. Corrupção, objeto ausente, versão
desconhecida ou autorização revogada continuam bloqueando acesso. Sucesso exige
HTTP 200, `success=true`, metadata HTTP 2xx/304 e rawHtml não vazio. Não interpreta
base64, custo de metadata, diferença de saldo nem preço de tabela como recibo.

A migration `20261116174920_catalogo_paid_coordinator.sql`, criada pelo helper
local após conferir `migration new --help`, acrescenta:

- Política append-only aprovada por função reviewer: teto 1.000, capacidade
  calculada com saldo disponível mais compromissos existentes e referências
  revisadas. Política ativa não pode ser substituída; orçamento/histórico antigos
  não são zerados. Sem política, o comportamento legado de cap500 é preservado.
- Reserva `request` de um crédito e contexto v2 durável em `paid_requests`.
  Reserva existente nunca retorna autorização para novo envio.
- Revisões de cobrança encadeadas, imutáveis e idempotentes. `unresolved` não
  muda custo; `confirmed` reconcilia na mesma transação e exige os vínculos
  exatos do envelope incomplete. O ramo legado page continua separado.
- Excesso sobre a reserva e revisão divergente após decisão terminal suspendem
  a operação. A verificação antiga de orçamento recusa política ativa para não
  apagar a suspensão nem reescrever evidência inicial.
- Finalizador reviewer sem novo lease/claim, com registro idempotente do
  resultado. Cancelamento de task/run retorna cancelled e não é revertido.

`ArtifactRepository` usa a função privada de autorização de resposta também para
locks de task/run, permitindo replay reviewer sem conceder UPDATE nessas tabelas.
O fluxo original conserva seus locks existentes.

`createPaidCatalogRuntime` enfileira `acquire_firecrawl` com maxAttempts1 e
processa uma tarefa por padrão. Não finaliza automaticamente. O runtime direto
recusa run pago antes de claim. `credits()` distingue instalação, política,
fonte/grant e credencial disponíveis. A CLI oferece comandos explícitos
`paid-enqueue`, `paid-acquire`, `paid-recover`, `paid-policy`, `paid-review`,
`paid-finish` e `paid-credits`; nenhum comando direto ganha fallback pago.
A credencial é fornecida em memória; não se carrega o `.env` legado para obtê-la.

## Evidência técnica PASS

Comandos executados em `we-electric-data/`:

| Comando | Resultado real |
| --- | --- |
| `node node_modules/vitest/vitest.mjs run src/catalogo/paidCoordinator.test.js src/catalogo/acquisition/response.test.js src/catalogo/acquisition/responseCodec.test.js src/catalogo/acquisition/acquire.test.js src/catalogo/acquisition/http.test.js src/catalogo/acquisition/firecrawl.test.js src/catalogo/runtime.test.js scripts/catalogo-local.test.js` | **364/364 PASS**, 8 arquivos. Inclui maxAttempts1/default limit1 e a inspeção do body POST v2 construído pelo transporte com request falso. |
| `node scripts/verify-catalogo-paid-coordinator.mjs` | **44 checks PASS**, empty + upgrade8, SQL/roles restritos e Storage privado real em 15422/15421. |
| `node scripts/verify-catalogo-responses.mjs` | **38 checks PASS**, regressão B com suas oito migrations, sem aplicar C nessa suíte delimitada. |
| `node scripts/verify-catalogo-acquisition.mjs` | **27 checks PASS**, regressão original/legado incluindo a migration C posterior. |
| `node node_modules/eslint/bin/eslint.js src/catalogo/acquisition/firecrawlContract.js src/catalogo/acquisition/firecrawl.js src/catalogo/acquisition/response.js src/catalogo/acquisition/responseCodec.js src/catalogo/paidCoordinator.js src/catalogo/paidReview.js src/catalogo/paidRuntime.js src/catalogo/paidCoordinator.test.js src/catalogo/artifactRepository.js src/catalogo/operations.js src/catalogo/runtime.js scripts/catalogo-local.mjs scripts/verify-catalogo-paid-coordinator.mjs scripts/verify-catalogo-responses.mjs` | PASS, exit0, sem findings. |
| `node .claude/tools/validate.mjs --level full` (raiz, sessão principal) | **PASS**, `2026-11-16T18:08:50.099Z`: coletor895 PASS / 8 SQL skips, backend81, frontend56, Harness243; secrets226, sintaxe128, lint/build PASS; audit coletor0, advisories backend7/frontend8 preexistentes. Executado antes dos dois testes finais de transporte; não se atribuem esses testes ao total desse full. |
| `node --check src/catalogo/acquisition/firecrawl.test.js` e `node node_modules/eslint/bin/eslint.js src/catalogo/acquisition/firecrawl.test.js` | PASS após os dois testes finais, sem mudança de produto/SQL. A suíte focal completa posterior passou com364 testes. |

Os pareceres independentes funcional e de segurança foram consolidados como
**PASS** pela sessão principal, com os seis findings do primeiro batch fechados.

Evidência local ignorada pelo Git:
`.catalogo-local/firecrawl-paid/verification.json`, `status=PASS`,
`verifiedAt=2026-11-16T18:07:04.669Z`. Inclui hashes das nove migrations, checks,
cleanup e contagens. A evidência anterior é substituída por RUNNING ao iniciar;
PASS só é gravado após asserções e limpeza. A regressão B posterior terminou em
`2026-11-16T18:08:22.680Z`.

Hash SHA-256 da migration C validada:
`4f20d3d89e92e8be11e15ec88d83df151679f286253b8f4e3ea33da3fa83b97d`.

| AC | Prova executada |
| --- | --- |
| AC1 | Migration posterior preserva orçamento500 e reserva uncertain legados, snapshot e replay v1. Oito arquivos SQL anteriores mantêm seus hashes; principal continua com sete instaladas. |
| AC2 | Cap200 com saldo menor, cap1000 com compromisso v1 anterior, preenchimento sem POST, corrida na última unidade e recusa de unidade excedente. |
| AC3 | Política ausente, grant revogado, lease expirado e URL/segredo inválidos resultam em zero POST. Contexto/reserva visíveis em outra conexão antes do transporte; fonte bloqueia revogação e budget continua desbloqueado durante dispatch. |
| AC4 | Timeout, 429, 500 e falhas de upload/finalização recuperam sem retry; reserva exclui novo claim. Teste focal preserva captura quando o COMMIT do dispatch falha. |
| AC5 | Builder exato v1/v2, comparação do contexto persistido, URL canônica e fence de segredo antes de enqueue/write/reserva; rawHtml/success/status validados para outcome. |
| AC6 | ACL/RLS reais das tabelas, ingest sem EXECUTE de review/finalizer/policy, cadeia idempotente e reconciliação direta sem confirmed recusada. Artifact incomplete continua imutável. |
| AC7 | Trigger sintético injeta falha na reconciliação: revisão inteira faz rollback. Unresolved mantém uncertain. Actual2 para reserved1 suspende; verificação legada não remove a suspensão. Divergência terminal não reduz custo nem edita revisão. |
| AC8 | Encerramento sem lease vivo após uncertain, repetição com mesmo review e finished_at estável, cancelamento e fonte revogada sem ressurreição. |
| AC9 | Transporte exclusivamente falso, SQL/Storage reais restritos; 364 focais, 44 C, 38 B e 27 originais PASS. Full e pareceres independentes são consolidados pela sessão principal. |

Foram observados **22 dispatches sintéticos**, **zero chamadas externas ao
fornecedor** e **zero chamadas pagas**. Após a limpeza, os bancos/roles das duas
fixtures e 19 caminhos sintéticos de Storage estavam removidos. Histórico,
fontes, orçamento e contagens principais foram conferidos antes/depois e ficaram
iguais. Nenhuma entrada real foi movida ou excluída.

## Findings corrigidos e falhas de validação

O primeiro batch de revisão corrigiu: divergência URL normalizada/contexto,
segredo na chave da política, segredo em enqueue antes de gravar, erro JSON
íntegro impedindo review failed, envelope vazio recusado pelo ramo request da
reconciliação e verificação legada capaz de limpar suspensão da política ativa.
Os casos correspondentes passaram nos testes focais/SQL acima.

O primeiro verificador real revelou SQLSTATE42501 no replay reviewer: o
repository tentava FOR SHARE em tasks sem privilégios de UPDATE. A correção
delegou os locks da rota response à função SECURITY DEFINER existente, sem
ampliar grants. A rodada seguinte completou empty e encontrou somente um erro
da fixture upgrade8: o resultado real de persistência é a linha do artefato e
não inclui idempotencyKey. A fixture passou a derivar a chave da reserva, como o
contrato especifica. A rodada final completa passou. A tentativa inicial dentro
do sandbox falhou no acesso à configuração Docker antes de alcançar SQL; a
reexecução com aprovação local ampliada usou os mesmos guards de loopback.

## NOT VERIFIED e fronteira operacional

- A evidência operacional abaixo valida um único request. Não constitui teste
  de carga, autorização de coleta ampla ou prova de custo universal para outros
  formatos, recursos, páginas ou configurações da conta.
- As referências e os corpos das fixtures continuam sintéticos; a prova do
  canário real está separada dessas suítes.
- TTL normal do fornecedor e condições operacionais específicas permanecem
  conforme [condições revisadas](./etapa3-firecrawl-condicoes-provedor.md).
  RawHtml preservado continua envelope incomplete; a ponte ao parser HTML fica
  fora de C e não foi declarada como conector documental completo.

## Operação real posterior aos gates — PASS

A sessão principal consolidou o gate técnico acima e ambos os pareceres finais
independentes PASS, com os seis findings fechados. Depois aplicou B/C pelo fluxo
local autorizado: o banco principal passou a **nove migrations instaladas**,
preservando os **5.215 candidatos** existentes e os arquivos SQL anteriores.

Evidência operacional local ignorada pelo Git:
`.catalogo-local/firecrawl-canary/verification.json`, `status=PASS`,
`verifiedAt=2026-11-16T18:19:46.365Z`. O canário público oficial INMETRO fez
**um POST e uma tentativa**, preservando resposta de **372.383 bytes** no
Storage privado, com SHA-256
`c0b1d4084d8a7006b029f5cd664830d1638ec9a48f613bcec5ab37e72bc33d33`
e `rawHtml` de **349.525 caracteres**.

A cobrança individual de **um crédito** foi revisada com `metadata.creditsUsed`,
`scrapeId`, fonte e coerência do hash especificamente deste request, conforme o
[parecer independente do canário](./etapa3-canario-cobranca-review.md).
Não se transformou esse campo em regra automática de cobrança universal.
Revisão e finalização via CLI sob o papel reviewer passaram; a segunda
finalização retornou o mesmo resultado e repetir `paid-acquire` processou zero
tarefas. Estado confirmado: tarefa `succeeded`, reserva `reconciled`, teto
**1.000**, comprometido **1**, restante **999**.

Este adendo registra a evidência reportada pela sessão principal. Nenhuma nova
chamada ao fornecedor, alteração de produto ou execução de teste foi feita para
redigi-lo.

Documentação oficial conferida pela sessão principal: changelog Supabase de
16/11/2026 (breaking CLIv3 não aplicado; CLIv2.75.0 mantida),
[migrations](https://supabase.com/docs/guides/local-development/database-migrations)
e [PostgreSQL17 CREATE FUNCTION](https://www.postgresql.org/docs/17/sql-createfunction.html).
Essas referências sustentam o método; a prova técnica está nas execuções locais.
