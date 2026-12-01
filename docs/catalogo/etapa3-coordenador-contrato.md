# Etapa 3 — contrato executável C, hospedado e teto de 1.000 créditos

Contrato HIGH de 2026-11-16. Implementar sequencialmente, com transporte falso e
PostgreSQL/Storage descartáveis; ativação operacional exige os gates abaixo passarem.
O usuário autorizou expressamente Firecrawl hospedado e corrigiu o teto para **1.000**.
Navegação remota do fornecedor está aceita para páginas públicas oficiais, com URL
validada localmente. Isso substitui o bloqueio remoto anterior; não pedir confirmação
novamente. Sem compras, recargas, troca automática de conta ou repetição de timeout.
Fontes e processamento/retensão pelo fornecedor continuam autorizações distintas de B.
As oito migrations existentes, inclusive B `20261116131915`, são imutáveis; sete
estão instaladas no banco principal. Esta entrega não promove B/C ao principal.

## Request fechado e evidência de custo

Consultas públicas gratuitas em 2026-11-16:
[Scrape](https://docs.firecrawl.dev/features/scrape) informa 1 crédito/scrape e
adicionais para formatos/recursos específicos; `rawHtml` contém HTML recebido.
[API](https://docs.firecrawl.dev/api-reference/endpoint/scrape) documenta PDF sem
parser por 1 crédito/documento; [Proxies](https://docs.firecrawl.dev/features/proxies)
documenta `basic` e retry interno em `auto`. Não executar chamadas para verificar preço.
Criar contrato local **v2**, no mesmo `POST https://api.firecrawl.dev/v2/scrape`:
`{url,formats:['rawHtml'],parsers:[],proxy:'basic',timeout:60000,maxAge:0,storeInCache:false,skipTlsVerification:false,redactPII:false}`.
Nenhuma opção arbitrária, actions, modelos, pesquisa, crawl, browser, Alexandria,
Threat Protection ou formato adicional. Perfil revisado deve registrar ausência de
extras obrigatórios da conta; o custo base não comprova sozinho essa configuração.
Reservar **1 crédito por request**, após aprovação desse perfil. Não chamar documento
de página: nova unidade `request`; limite de 500 páginas do parser local permanece.
PDF inesperado pode ficar no envelope; não decodificar base64 nem produzir documento
ou sucesso HTML automaticamente. HTTP/JSON completo, inclusive erro, sempre passa por B.
`metadata.provider.creditsCost` descreve acesso de fornecedor terceiro, não recibo
universal; não usar como total automático. Nenhum campo universal foi demonstrado.

## Compatibilidade A/B

Versionar o builder do request em `acquisition/firecrawlContract.js`; v1 continua
idêntico e disponível para recuperação/replay; novos envios aceitam exclusivamente v2.
Atualizar A, `response.js`, `responseCodec.js` e a função SQL de contexto por migration
posterior para aceitar exatamente v1 OU v2, sem relaxar shape/endpoint/autorização.
Persistir o request v2 efetivamente enviado; nunca salvar contexto v1 para POST v2.
Preservar identidade SHA256(kind,reserva), hash/bytes, `provenance_status='incomplete'`,
limites 50 MiB/120 s e controle TLS/socket da conexão à API. Nenhum segredo em estado
durável. A entrada nativa fica acessível somente pelo coordenador autorizado.
Replay continua sem chave/transporte. `rawHtml` recebido do fornecedor não é original
direto; a ponte para o parser HTML existente fica fora de C, sem alegar conector completo.

## Orçamento posterior, sem reset

Adicionar `catalogo_ops.paid_policies` append-only: UUID, provider='firecrawl',
contract_version=2, authorized_limit=1000, available_balance>=0, committed_at_approval,
effective_cap, hosted_reference, balance_reference, recharge_reference, cost_reference,
account_options_reference, approved_at e approved_by obtido da sessão do banco.
Referências não vazias, sem segredo; `effective_cap=least(1000,available_balance+committed_at_approval)`.
Saldo/autorização já fornecidos são evidência operacional disponível; registrar origem
da declaração/GET, sem inventar captura de painel nem reabrir confirmação com usuário.
Função reviewer `approve_paid_policy(...)` trava budget, calcula committed no banco,
insere política e ativa seu UUID atomicamente. Idempotência por chave e conteúdo exatos;
não substituir política ativa nem zerar histórico. Se effective_cap<committed, recusar.
Adicionar ao budget `paid_policy_id`, `authorized_limit DEFAULT 500`, `verified_capacity`
anulável; reconstruir `cap` gerado como `least(authorized_limit,coalesce(verified_capacity,initial_balance,0))`.
Sem política: valores/limite antigos idênticos. Com política: capacidade/limite vêm
somente da função reviewer e respectivo registro; initial_balance/verified_at antigos
permanecem intactos. Não limpar suspensão preexistente por excesso de cobrança.
Nova reserva exige política ativa, referências completas e ausência de suspensão;
não depende de falsificar campos de verificação do budget legado ainda não verificado.
Contabilidade continua somando todas as reservas antigas/novas, inclusive incertas.

## Reserva, autorização e único envio

Adicionar à reserva `unit_kind DEFAULT 'page'` e `request_contract_version` anulável.
Preservar shape legado; ramo request exige pages NULL, versão=2 e reserved=1. A função
antiga `reserve_credits` mantém unidade página/limite500; criar `reserve_paid_request`.
Esta função valida operação `acquire_firecrawl`, payload fechado, tentativa atual,
lease/token vigente, run/tarefa não cancelados, política ativa e duas fontes/grant B.
Reserva+contexto v2 durável são commitados antes de qualquer byte do POST. Guardar o
contexto autorizado em tabela append-only `paid_requests`, PK/FK reservation_id; não
inventar intent de resposta antes de haver bytes. A reserva impede segundo claim.
Somente o chamador que criou a reserva pode continuar ao envio; não há API de reenvio
por reservationId. Conflito de reserva nunca retorna permissão para outro POST.
Antes de enviar, revalidar lease/cancelamento/grant/termos em transação sem budget lock;
manter locks de tarefa/run/tentativa/reserva/fontes/grant durante o transporte limitado.
Assim revogação vence antes e impede envio, ou aguarda término da chamada autorizada.
Depois liberar esses locks, persistir captura via B e chamar `uncertainCredits` enquanto
não houver revisão de cobrança, mesmo para HTTP200. Guardar captura completa se viável
quando a transação de dispatch falhar; falha de persistência nunca provoca outro POST.
Se morrer após reserva, reinício só recupera B ou registra incerteza; bytes perdidos
mantêm reserva comprometida. Após reserva, nem falha pré-envio presume custo zero.
Ordens comuns: advisory B quando aplicável → tarefa → run → tentativa → budget
(somente quando necessário) → reserva → fontes UUID crescente → grant → intent/review.
Não adquirir advisory B dentro do dispatch nem manter budget lock durante rede/Storage.

## Revisão de cobrança append-only e reconciliação

Criar `catalogo_ops.paid_charge_reviews`: UUID, reservation_id, revision, previous_id,
response_artifact_id, response_sha256, decision (`unresolved|confirmed`), actual_credits
anulável, evidence_reference, evidence_excerpt, outcome (`succeeded|failed` ou NULL),
diagnostic_code, reviewed_at/by da sessão, idempotency_key e input_sha256. UNIQUE
(reservation_id,revision), chave idempotente única; previous_id deve ser a última revisão
da mesma reserva. Sem UPDATE/DELETE; nenhuma promoção/mutação do artefato bruto.
Somente `review_paid_charge(...)`, EXECUTE reviewer, insere; ingest só lê. Texto de
evidência é declaração revisada, não resposta fabricada do fornecedor. Limitá-lo a
16 KiB e referências a 4 KiB; nenhuma chave/Authorization nem SQL params nos logs.
`unresolved` não altera custo/estado; confirmed exige inteiro real>=0 e prova específica
da requisição revisada (registro do fornecedor identificado por URL/instante/ID quando
disponível), vinculada ao envelope preservado e seu SHA256. Preço de tabela, diferença
de saldo, ausência de erro e metadata isolada não comprovam custo real individual.
O helper reviewer usa replay B para conferir bytes; SQL valida intent completed, artefato
response, provider, request/contexto, reserva/attempt/task/run exatos e cadeia da revisão.
Fonte/grant revogados impedem novo acesso ao corpo; contabilizar evidência já revisada
não reautoriza conteúdo. Reserva sem envelope íntegro permanece incerta neste incremento.
Atualizar `reconcile_credits` por migration: ramo page preserva contrato antigo;
ramo request exige revisão confirmed correspondente a receipt/actual e vínculos acima,
aceitando raw incomplete por causa da revisão, nunca por flag livre. A função de review
insere revisão e reconcilia na mesma transação; falha desfaz ambos. Acima de reserved,
registrar custo e suspender budget, como antes. Reconciliação não libera reserva nem
renova teto. Revisão confirmed aplicada é terminal; divergência posterior suspende
operação para tratamento separado, sem editar revisão nem reduzir consumo nesta entrega.

## Encerramento e runtime

`finish_paid_task(reservation_id,review_id)` é reviewer-only, exige revisão confirmed
aplicada/reserva reconciled, mesma tentativa corrente e tarefa running/uncertain;
não exige lease vivo, não cria tentativa nem claim. Decisão de sucesso exige replay
HTTP200/success=true, metadata.statusCode 2xx/304 e rawHtml string não vazia conferidos
pelo helper reviewer; erro HTTP/JSON/HTML ausente só admite failed. SQL confere outcome
da revisão, não promete ler Storage. Cancelamento de tarefa/run nunca é revertido:
contabilidade pode fechar, mas finalizador retorna cancelled e não marca sucesso.
Atualizar task/attempt e limpar lease atomicamente; repeated same review retorna mesmo
resultado, outra revisão/identidade/outcome recusa. finished_at só muda nessa transição.
Novo runtime `createPaidCatalogRuntime`: enqueue com maxAttempts=1, run/operation
`acquire_firecrawl`; `runNext/runAll` retornam awaiting_review/uncertain e artifactId
quando preservado. Sem `finishTask` automático. Entradas diretas recusam run pago antes
de claim. CLI paga explícita, default limit=1; nunca fallback de download direto.
`credits()` distingue capacidade instalada de prontidão (política/fonte/grant); flag
de env ou saldo isolado não autorizam chamadas. Com gates satisfeitos, usar hospedado.

## Arquivos, validação e entrega

Criar `acquisition/firecrawlContract.js`, `paidCoordinator.js`, `paidReview.js`,
`paidRuntime.js` e testes; ajustar `firecrawl.js`, `response.js`, `responseCodec.js`,
`operations.js`, `runtime.js`, `scripts/catalogo-local.mjs`; caminhos src/catalogo.
Gerar uma migration posterior pelo CLI/helper aprovado; documentação Supabase atual
antes de implementar SQL. Novo `scripts/verify-catalogo-paid-coordinator.mjs` descartável.
AC1: upgrade preserva snapshots das oito migrations, budgets500/reservas e replay v1.
AC2: cap1000, saldo menor, legado+incertas, corrida na última unidade e recusa1001.
AC3: zero POST sem política/grant/URL/lease; commit anterior ao único POST sob concorrência.
AC4: quedas antes/depois do POST/intent/upload/finalização, timeout/429/5xx e restart sem retry.
AC5: v2 persistido igual ao enviado, request sem extras, segredos recusados e rawHtml validado.
AC6: review forjada/ingest/identidades trocadas recusadas; incomplete só reconcilia com revisão.
AC7: falha atômica review/reconcile, custo>reserva suspende, unresolved mantém comprometido.
AC8: fechar com lease expirado, repetir idempotente, cancelamento e revogação sem ressurreição.
AC9: SQL/Storage reais sob papéis restritos, transportes falsos; regressões A/B/direto,
Harness full, reviewer e security independentes. Fixtures explicitamente sintéticas.
Próxima ação: implementar esse conjunto local. Nenhuma chamada paga ou promoção ao
principal nesta análise; testes não equivalem a execução paga validada nem a licença de fonte.
