# Etapa 3 — retomada Firecrawl B/C

Decisão delimitada em 2026-11-16. Próxima execução: implementar B com fixtures;
preparar C em seguida, mantendo a aquisição hospedada fechada até resolver seus
requisitos factuais. Esta nota não substitui o contrato B nem habilita o conector.

## Autorização e fatos novos

- O usuário autorizou utilizar até **500 créditos**, sem compras ou recargas.
  A eventual troca de conta será feita pelo usuário; não automatizar nem ampliar
  o teto do projeto por conta da existência de outra conta.
- O coordenador desta sessão informou GET `/v2/team/credit-usage` bem-sucedido,
  HTTP 200 e `remainingCredits=1028`, usando a chave do projeto em memória.
  Limite autorizado: 500; esta análise não leu chave nem repetiu GET.
- A credencial armazenada da CLI falhou, segundo o coordenador; isso não invalida
  a chave testada do projeto. Não migrar segredo para CLI, documento ou log.
- A declaração do usuário registra sua autorização e a ausência de compras/
  recargas pretendidas. O GET agregado não comprova a configuração de recarga
  automática, o custo máximo de cada request nem o recibo daquela requisição.

## Fronteira de execução

O [plano oficial](./plano-oficial.md) exige validar IP público em cada redirect
e prender a conexão ao IP validado. O [contrato remoto](./etapa3-firecrawl-contrato.md) aplica esse
requisito à navegação do fornecedor, inclusive com orçamento verificado.
O código `acquisition/firecrawl.js` recusa a entrada pública e o transporte
nativo; `runtime.js` informa `paidConnectorEnabled: false`.

Autorizar créditos não demonstra esse controle remoto. Preflight local, pinning
da API, URL final ou uma fixture não demonstram controle dos acessos do fornecedor.
Executar o mesmo scrape pela CLI sob o nome de pesquisa contornaria o requisito.
Pesquisa separada só é distinta quando não realiza a aquisição bloqueada; esta
nota não cria uma rota hospedada de pesquisa nem uma exceção de rede.
Para uso hospedado do catálogo, falta prova equivalente ou decisão explícita do
usuário alterando esse requisito. Licenças/processamento externo seguem como
pendência separada, sem nova pesquisa de fontes nesta entrega.

## Incremento imediato B — contrato já fechado

Executar [etapa3-respostas.md](./etapa3-respostas.md); caminhos em `we-electric-data/`:

1. Criar `src/catalogo/acquisition/persist.js`, `response.js`, `responseCodec.js`
   e respectivos testes; refatorar somente o trecho compartilhado de `acquire.js`.
2. Ajustar `src/catalogo/artifactRepository.js`: autorização conjunta versionada,
   vínculos task/run/attempt/reserva, identidade única por reserva e leitura do
   intent sob autorização. Recuperação/replay não recebem transporte ou chave.
3. Criar migration posterior pelo helper/CLI aprovado: `response_authorizations`,
   quatro FKs do intent, unicidade da reserva e validação `original|response`.
   As **sete** migrations existentes permanecem intactas; a referência antiga
   de B a quatro migrations é histórica. Testar apenas em destino descartável.
4. Acrescentar integração em `scripts/verify-catalogo-responses.mjs`: demonstrar
   rejeição anterior e sucesso posterior sob ingest restrito, SQL/Storage reais,
   revogação concorrente, divergências de vínculo, falhas nas janelas e replay.

Aceite B: cumprir B01–B10 do contrato; bytes/hash imutáveis, limite de 50 MiB,
recusa de segredo antes de persistência, corpo ausente continua pendente, zero
POST/retry/reconciliação. Regressões acquire/HTTP/runtime, Harness full e revisões
independentes aprovados. Salvar resposta não encerra tarefa nem comprova cobrança.

## Incremento C — preparo subsequente, sem ativação

Criar `src/catalogo/acquisition/paidCoordinator.js` e testes; adicionar operações
delimitadas em `src/catalogo/operations.js` e integração em
`scripts/verify-catalogo-paid-coordinator.mjs`. Pré-condições precedem reserva;
commit precede o único envio falso. Qualquer janela após reserva conserva custo
comprometido; timeout/429/5xx, concorrência, lease expirado e reinício não repetem
POST. Recuperação só usa B. Runtime/CLI continuam sem ligação ao transporte real.

Encerramento exige operação explícita posterior à reconciliação, sem novo claim,
attempt ou lease ressuscitado; migration nova deve testar vínculos, cancelamento,
idempotência e privilégios mínimos, sem conceder reconciliação à ingestão.
Há uma incompatibilidade concreta a resolver antes de declarar C completo:
B produz `provenance_status='incomplete'`, mas `reconcile_credits` exige recibo
`response` documentado; `bronze.artifacts` é append-only. Testar essa rejeição.
O caminho de revisão/preservação de prova do custo deve manter a captura imutável;
não basta finalizador, promover envelope automaticamente ou usar saldo agregado.
Até esse caminho estar implementado e validado, C fica preparado e pendente,
com reservas incertas preservadas. Fixtures sintéticas nunca comprovam cobrança.

Análise inicial: somente arquivos/nota, zero banco/rede/código alterado. Próxima entrega: B.

## Adendo — documentação oficial consultada em 2026-11-16

Pesquisa gratuita: duas buscas, quatro páginas; zero API autenticada/CLI/banco/gasto.
[Threat Protection](https://docs.firecrawl.dev/features/threat-protection) cobre
classificação de malware/phishing, listas de domínios e nova checagem de redirects.
Porém registra para agent: “navigations the remote browser performs inside a page
are not intercepted”. Não demonstra pinning de DNS/socket nem bloqueio universal
de IPs privados/subrequests. É enterprise, exige habilitação da equipe e cobra
+2 créditos/URL em modo Normal; redirects distintos podem gerar novas cobranças.
[Scrape](https://docs.firecrawl.dev/api-reference/endpoint/scrape) confirma 403
para `threatProtection` sem habilitação. Nenhuma habilitação/compra foi realizada.
[Parse](https://docs.firecrawl.dev/api-reference/endpoint/parse) define `file`:
“The file bytes to parse”; `POST /v2/parse` usa multipart com `options` opcional.
[Document Parsing](https://docs.firecrawl.dev/features/document-parsing) mostra
upload local sem URL da origem, inclusive HTML. Upload direto está comprovado;
ausência de fetches externos durante parsing não está prometida nessas páginas.
É alternativa futura concreta, sem substituir o endpoint/contrato fixo de B.
Resultado: equivalência integral não demonstrada; não inferir impossibilidade
do fornecedor. B segue seu contrato fechado, sem ativação paga.
