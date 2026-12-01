# Etapa 3 — contrato proposto do adaptador Firecrawl HTTP v2

## Estado e escopo

**Análise/plano, sem implementação ou habilitação.** Risco HIGH: chamada externa
cobrada, retenção de documentos e controle transacional de orçamento. A entrega
proposta é um adaptador preparado e desativado, testável integralmente com fixtures.
Isso não equivale à entrega de aquisição paga operacional.

Reutiliza a pesquisa registrada em [etapa3-fontes.md](./etapa3-fontes.md), sem nova
consulta autenticada. Saldo inicial, recarga automática desativada, custo máximo
comprovado e reconciliação por requisição continuam desconhecidos. Nenhuma chave,
licença, compra, autorização de fonte ou alteração do inventário é criada aqui.

## Fatos do código e lacunas

| Componente existente | Contrato observado e consequência |
| --- | --- |
| `operations.js` / migration de aquisição | Reserva com commit, token de lease, trava de tarefa/orçamento, teto `min(500, saldo inicial)` e custo máximo por página. Uma tarefa com reserva nunca é retomada automaticamente, inclusive após queda do worker. Reutilizar esses controles. |
| `uncertain_credits` / `reconcile_credits` | Incerteza mantém reserva consumindo teto. Só reviewer reconcilia, com artefato `response` do fornecedor associado a run/task/attempt; ausência de prova não libera crédito. |
| `acquireArtifact` | Fixa `kind=original` e pode chamar transporte novamente quando há intent sem bytes no Storage. Não injetar POST pago em seu argumento `http`. |
| `ArtifactRepository` / migration de recuperação | O JavaScript recebe `kind`, mas o CHECK de `bronze.acquisition_intents` e `guard_acquisition_intent` exigem `original`. Gravar `response` exige migration posterior pontual, além da API de captura sem transporte e autorização conjunta de fornecedor e fonte alvo. |
| `runtime.js` | Executa aquisição direta e depois `finishTask`. Essa finalização rejeita reservas pendentes; o fluxo pago precisa tratar resposta armazenada e cobrança pendente separadamente, sem transformar isso em retry. `credits()` informa `paidConnectorEnabled: false`. |
| Encerramento após reconciliação | `uncertain_credits` marca tarefa/tentativa como `uncertain` e limpa lease/token; `reconcile_credits` altera apenas a reserva. `finishTask` exige tarefa/tentativa `running` e lease ativo; `claimTask` exclui qualquer tarefa com reserva. Falta uma operação explícita de encerramento pago, sem novo claim, tentativa ou POST. |
| `sources.json` / `http.js` | Exigem HTTPS, hosts/caminhos permitidos, validação de cada redirect, IP público e socket preso ao IP validado. Inventário não concede retenção. |

Os caminhos de código são relativos a `we-electric-data/src/catalogo/`. A migration
de aquisição é `20261028140817_catalogo_acquisition_ops.sql`; a de recuperação é
`20261028185619_catalogo_acquisition_recovery.sql` (restrições de `kind` nas linhas
37 e 74). A correção de autorização de fontes `20261030141958` permanece aprovada;
estes achados não reabrem essa correção.

## Superfície HTTP comprovada e limites da evidência

A pesquisa existente documenta [Scrape v2](https://docs.firecrawl.dev/api-reference/endpoint/scrape)
como `POST https://api.firecrawl.dev/v2/scrape`, com Bearer, e
[Credit Usage](https://docs.firecrawl.dev/api-reference/endpoint/credit-usage) como
`GET https://api.firecrawl.dev/v2/team/credit-usage`. A segunda resposta contém
`remainingCredits`, mas não comprova recarga desativada nem custo de uma requisição.

**Conferência pública em 2026-10-30:** leitura gratuita da referência oficial
[Scrape v2 — request e response](https://docs.firecrawl.dev/api-reference/endpoint/scrape),
sem autenticação, CLI Firecrawl ou chamada à API. O schema confirma Bearer,
`application/json`, `url` string URI obrigatório, `timeout` inteiro entre 1.000 e
300.000, `maxAge` inteiro e os dois booleanos abaixo. Request fixado para o
adaptador desligado, versão local de contrato `1`:

```json
{
  "url": "https://example.com/",
  "timeout": 60000,
  "maxAge": 0,
  "storeInCache": false,
  "skipTlsVerification": false
}
```

`url` acima é ilustrativa; testes usam alvo sintético e transporte falso. Nenhum
request real foi executado. Não repassar opções arbitrárias, `formats`, `parsers`
ou headers do caller. A referência mostra resposta de sucesso com `success` e
`data`; erros podem trazer somente `error`, inclusive 429. Preservar bytes e
status antes do codec; não exigir envelope de sucesso para conservar um erro.

Omitir `parsers` mantém PDF/imagem ativos por padrão; `proxy` padrão `auto` pode
realizar tentativas internas. Portanto este payload não comprova custo máximo,
ausência de processamento adicional ou de acessos remotos. Ele serve à preparação
desligada, sem habilitar aquisição. Essa conferência não amplia a pesquisa de fontes.
Não habilitar ações de browser, extração por modelo, proxy pago ou extras cujo
custo máximo não esteja comprovado. Não presumir que omitir opções desabilite
automaticamente qualquer cobrança padrão: isso também faz parte da prova de custo.

`zeroDataRetention` depende de habilitação no fornecedor; definir a flag não prova
capacidade contratada nem ausência de retenção. `storeInCache: false` também não
prova essa ausência. Antes de enviar conteúdo/URL, a autorização precisa abranger
processamento por terceiro e condições de retenção do fornecedor.

A pesquisa indica parser PDF por página e `parsers: []` com retorno base64 por
documento. Nenhum desses modos é habilitado pelo contrato inicial. Nem tamanho
em bytes nem estimativa de páginas comprova limite remoto de páginas/custo. Não
inventar `maxPages`, cancelamento remoto, upload de bytes, idempotência por header,
endpoint de recibo ou campo universal `creditsUsed`. Campos como
`metadata.provider.creditsCost` são preservados como evidência recebida, sem
reconciliação automática ou garantia de custo total.

## Decisão sobre redirects remotos

O pinning da conexão local a `api.firecrawl.dev` protege o envio da chave ao
fornecedor. Não protege a conexão do fornecedor ao site alvo. Resolver/pinar o
alvo antes do POST, registrar `finalUrl` ou verificar o retorno depois da chamada
não controla DNS, redirects, subrequests e navegação que o fornecedor já executou.

Portanto, **o requisito atual não permite habilitar `/v2/scrape` remoto** com a
evidência disponível. O adaptador fica desativado no runtime e em comandos reais,
inclusive se o orçamento for verificado. Falha de download direto não provoca
fallback remoto automático.

Possíveis caminhos futuros, nenhum presumido disponível: demonstrar controles
remotos equivalentes verificáveis e adequados a todos os acessos; ou usar um modo
documentado que processe somente bytes adquiridos pelo downloader local sem nova
navegação; ou rever explicitamente o requisito com o usuário e avaliar o risco.
Mudar o requisito requer decisão de escopo, não simples alteração de configuração.
Os dois primeiros caminhos ainda dependem de prova factual; não são funcionalidades
atribuídas à API atual. Hospedagem própria/rede controlada seria outro escopo.

## Menor contrato testável proposto

1. **Adaptador HTTP isolado:** novo módulo ESM com dependências injetadas
   (`request`, relógio e credencial fornecida em memória). Importação não lê env,
   não conecta banco e não faz rede. Não importa o cliente Firecrawl legado,
   `config.js`, `logger.js` ou dotenv. Produção continua sem ligação desse módulo
   ao runtime. Inclui transporte capaz de POST HTTPS real, inacessível pelos fluxos
   de execução enquanto o gate permanecer fechado; não basta um simulador sem
   capacidade HTTP. Testes substituem esse transporte por falso explicitamente.
2. **Destino fixo:** request ao endpoint v2 permitido, TLS obrigatório e nenhuma
   opção de endpoint, header ou redirect fornecida pelo payload da tarefa.
   Redirect HTTP da própria API é rejeitado sem encaminhar Bearer. A credencial
   nunca entra no contexto, JSON persistido, mensagem de erro ou log.
3. **Pré-condições antes de reservar:** tarefa/attempt/lease válidos, fonte de
   conteúdo autorizada por reviewer, autorização do fornecedor para armazenar
   resposta, autorização de processamento externo, limites comprovados e execução
   coberta pela autorização vigente do usuário. O modo real permanece bloqueado
   enquanto faltar qualquer condição, especialmente o controle de navegação remota.
4. **Reserva antes de enviar:** `reserveCredits` commitado antes de qualquer byte
   do POST. Reserva é por tarefa/attempt, não por nova tentativa HTTP. A mesma
   tarefa não faz outro POST em concorrência, timeout, queda ou reinício. Não há
   retry automático nem para 429/5xx; `Retry-After` não autoriza nova cobrança.
5. **Captura sem interpretação prévia:** transporte retorna bytes completos da
   resposta, status, instante de recebimento, URL fixa do endpoint e headers
   permitidos; preserva os bytes exatamente como recebidos antes de interpretar
   JSON. Corpo completo limitado a 50 MiB e prazo total local a 120 segundos,
   incluindo leitura; não aceitar descompressão sem limite. API JSON, markdown
   e PDF/base64 são objetos diferentes, não substitutos do original da fonte.
6. **Persistência sem download:** extrair da aquisição existente uma operação
   que recebe bytes já capturados e persiste intent/Storage/aquisição imutáveis,
   sem conhecer um transporte. A resposta usa `kind='response'`, `source_key`
   do fornecedor `firecrawl` previamente cadastrado pelo reviewer, `source_url`
   do endpoint e contexto com `attemptId`, reserva, URL/fonte alvo e versão do
   contrato. O hash refere-se aos bytes brutos. Request sem segredo fica em
   contexto determinístico; segredo não integra hash nem artefato.
   A migration posterior deve permitir `original` e `response` no intent e exigir
   que o artefato final tenha exatamente o `kind` declarado, preservando os demais
   vínculos e invariantes. Primeiro demonstrar a rejeição atual com teste SQL;
   não editar a migration instalada nem liberar tipos arbitrários.
7. **Autorização da resposta:** o envelope pode conter texto integral da fonte.
   Guardar sob a fonte `firecrawl` não contorna a autorização da fonte alvo.
   A persistência deve revalidar/bloquear ambas as autorizações em ordem
   determinística, inclusive durante retomada. IDs e termos das duas fontes ficam
   vinculados ao contexto durável; a prova de processamento externo deve vir da
   autorização revisada, nunca de um booleano livre no payload. Revogação bloqueia
   gravação; não converte a resposta em evidência autorizada nem libera reserva.
8. **Replay offline:** consulta intent/Storage, valida hash, comprimento e versão
   do contrato, depois interpreta a resposta preservada. Não recebe credencial
   nem transporte. Novos derivados apontam à resposta; JSON/markdown do fornecedor
   não é rotulado como HTML/PDF original adquirido diretamente.
9. **Falhas e cobrança:** timeout, desconexão, resposta truncada, JSON inválido,
   ausência de recibo, falha de persistência ou processo interrompido após reserva
   mantêm custo comprometido. Quando possível, executar `uncertainCredits`; se o
   processo morrer antes disso, a reserva já impede retomar a tarefa. Evidência
   completa disponível é preservada; não prometer resposta integral quando ela
   não foi recebida. Não inventar status HTTP ou recibo para falha de transporte.
10. **Reconciliação separada:** artefato íntegro pode existir com tarefa/cobrança
    incertas. O reviewer só chama a função existente com prova do custo real
    vinculada àquela requisição. Saldo agregado, resposta sintética ou estimativa
    não são recibos reais. Somente após reconciliação o fluxo decide finalização
    explícita; não reutiliza lease expirado nem reativa automaticamente a tarefa.
    O bloco do coordenador deve implementar e testar esse encerramento, ausente
    hoje, preservando o vínculo da reserva e sem nova tentativa. Até lá, tarefa
    incerta/reconciliada continua pendente de encerramento; não alegar conclusão.

Não há transação distribuída entre fornecedor, SQL e Storage. A janela entre
receber a resposta e torná-la durável continua existindo: se os bytes se perderem,
o resultado é incompleto/incerto, sem novo POST. A recuperação reutiliza somente
bytes comprovadamente preservados. O fallback de `acquireArtifact` permanece
restrito a downloads diretos gratuitos.

## Limites e evidência para habilitação futura

O teto existente permanece `min(500, saldo inicial verificado)`, considerando
reservas incertas. O número reservado de páginas deve limitar comprovadamente o
trabalho remoto; não basta informar `pages=1` para uma URL desconhecida. O teto
do parser é 500 páginas; PDF com mais páginas é recusado, sem truncamento. O modo
por documento só pode usar uma unidade de reserva se houver prova de que ela
limita o custo total daquele request; isso não transforma documento em página.

O limite de resposta JSON também é 50 MiB. Caso base64 seja admitido no futuro,
limitar o envelope antes do parse e os bytes decodificados a 50 MiB; a expansão
base64 pode fazer um documento permitido exceder o limite do envelope, caso em
que ele é rejeitado. Não aumentar memória/limites silenciosamente. Limites de
512 MiB, uma CPU e 120 segundos do parser local não descrevem recursos do servidor
Firecrawl e não substituem o limite de custo remoto.

Preparar código não habilita execução paga. A autorização vigente do usuário é
reutilizada dentro do escopo aprovado, sem exigir nova confirmação por rotina.
Habilitação continua condicionada à prova de saldo/recarga/custo, resolução do
controle remoto e autorização de conteúdo/processamento por terceiro. Nenhum
teste de fixture preenche esses requisitos; budget verificado isoladamente também
não os preenche. Alterar o requisito de SSRF seria uma decisão de escopo distinta.

## Acceptance criteria e plano de implementação posterior

| AC | Evidência exigida sem chamada paga |
| --- | --- |
| Isolamento | Importar módulo com env legado proibido e transporte que falha se chamado; zero efeito colateral. Runtime real continua `paidConnectorEnabled: false`. |
| Gate fechado | Cada pré-condição ausente causa zero POST; aprovação de budget sozinha não habilita transporte remoto. |
| Reserva prévia | Testes de ordem comprovam commit da reserva antes do primeiro envio e uma chamada sob concorrência. |
| Recuperação | Falhas antes/depois do envio, antes/depois do intent e upload, lease expirado e reinício nunca geram segundo POST. |
| Resposta íntegra | Bytes sintéticos, inclusive JSON inválido completo e resposta HTTP de erro, mantêm hash e representação originais; não persistir corpo parcial como completo. |
| Replay | Transporte/credencial ausentes; replay lê Storage, valida integridade e reproduz interpretação determinística. |
| Limites | Cobrir deadline, stream grande, compressão, envelope/base64, páginas inválidas/desconhecidas e custo acima do teto. |
| Rede e segredo | Redirect da API não recebe chave; endpoint não pode ser trocado; preflight local do alvo nunca satisfaz controle remoto. |
| Autorização | Revogação de qualquer fonte impede persistência/replay que grave derivados, sem liberar reserva. Inventário sozinho não autoriza. |
| Cobrança | Timeout/429/5xx permanecem sem retry; custo desconhecido não é zero; só reviewer reconcilia com fixture identificada como sintética. |

Os critérios acima cobrem o fluxo completo preparado; os blocos abaixo são
sequenciais, ainda dentro da etapa 3. Aprovar um bloco não aprova a etapa.

| Bloco | Escopo concreto | Evidência para concluir o bloco |
| --- | --- | --- |
| A — adaptador puro desligado | Novo `acquisition/firecrawl.js` e testes: request fixo acima e transporte HTTPS com captura de bytes completos. Sem interpretação JSON, banco, Storage, reserva ou ligação ao runtime/CLI. Não importar env/cliente legado. | Testes com `https.request` falso verificam opções reais de TLS/pinning, endpoint, redirect recusado, metadados/erros sem chave, deadline incluindo DNS/leitura, compressão, 50 MiB, corpo truncado, JSON inválido completo e HTTP de erro; zero retry. Runtime permanece desligado. |
| B — persistência de bytes e replay offline | Extrair operação sem transporte de `acquisition/acquire.js`, ajustar `artifactRepository.js` para autorização conjunta e adicionar migration posterior para intents `response`. Preservar comportamento da aquisição direta. Implementar codec explícito e limitado: replay recebe somente metadados/Storage e valida hash, comprimento e versão antes do codec; sem credencial/rede externa. | Teste SQL reproduz restrição original; integração descartável sob ingest restrito confirma captura `response`, vínculos, revogação de ambas as fontes e falhas intent/upload/finalização. Recuperação nunca chama origem; corpo ausente fica pendente. Codec offline coberto por JSON válido/inválido e limites. Fixtures sintéticas não são recibos reais. |
| C — coordenador pago preparado | Módulo separado com pré-condições, reserva commitada antes do envio, estado incerto, reconciliação restrita e encerramento pago explícito. Qualquer alteração SQL desse encerramento deve ser posterior e delimitada por testes; sem ampliar grants da ingestão para reconciliar. | Testes reais PostgreSQL/Storage e transporte falso: concorrência, quedas em cada janela, lease expirado/reinício, nenhuma segunda chamada, reserva mantida sem prova, reconciliação e encerramento sem novo claim. Cada pré-condição ausente impede envio; budget sozinho nunca habilita remoto. |

Nos blocos A/B, a inexistência do coordenador C é uma pendência explícita, não
motivo para inventar recibos ou adicionar ativação antecipada. O codec foi alocado
ao bloco B na revisão do bloco A para preservar a ordem captura → persistência →
interpretação. É requisito pendente do fluxo completo, não removido do aceite.
A preservação durável e o replay via Storage também pertencem ao bloco B. Não interpretar automaticamente a resposta
no transporte. Compressão/base64 não precisam de implementação adicional nesse
primeiro bloco: recusar compressão e manter eventual base64 opaco, dentro do limite
do envelope. Decodificação de documentos e parsing permanecem fora dele.

Limites registrados na revisão do bloco A: a injeção de transporte é capacidade
de código confiável para testes, não uma fronteira contra código que injete um
wrapper de `https.request`. A entrada pública e o transporte nativo padrão ficam
fechados; runtime/CLI não importam o módulo. Os bytes opacos retornados em memória
podem conter dados sensíveis ecoados pelo fornecedor. O bloco B deve recusar sua
persistência se detectar a credencial conhecida, com diagnóstico genérico, sem
redigir o corpo e chamá-lo original, sem liberar reserva ou repetir POST. A
detecção literal não comprova ausência de segredo sob qualquer codificação.

Após as alterações de código, executar validações apropriadas, Harness full e
review/security independentes; integrações locais são evidência adicional, não
substituídas pelo full. A auditoria geral e o gate completo da etapa 3 continuam
pendentes. Não estender CLI para ativação. Não editar migrations instaladas.

**Resultado desta análise:** é possível entregar adaptador preparado/desativado
e seus testes. Não é possível declarar aquisição paga habilitada ou validada com
os fatos atuais. Os bloqueios são factuais e de autorização; não são resolvidos
por mocks, uma variável de ambiente ou uma chave disponível.

A suspensão paga é uma pendência operacional prevista pelo plano enquanto essas
condições não forem comprovadas. O fechamento da aquisição direta da etapa 3 pode
ser avaliado separadamente pelos critérios R05–R07 e suas evidências reais, mantendo
o pago sempre desligado. Adaptador isolado sem coordenador/reserva/persistência/
replay não completa o requisito técnico do fluxo pago; nem o fluxo completo sob
fixtures comprova a habilitação operacional do fornecedor.
## Disposição vigente — 2026-11-03

O gate da **aquisição direta** foi aprovado com testes/revisões independentes em
`execucao.md`, `etapa3-review-direto.md` e `etapa3-security-direto.md`. A exceção do
plano autoriza continuar a etapa 4 direta enquanto o pago permanece suspenso.
Os blocos B/C abaixo continuam não implementados e R06 integral permanece pendente;
não são pré-requisitos implícitos para executar a via direta. O contrato B pronto
fica em `etapa3-respostas.md` para reutilização, sem nova rodada de análise.

