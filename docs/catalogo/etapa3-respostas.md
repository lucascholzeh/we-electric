# Etapa 3 — bloco B: respostas preservadas e replay offline

Contrato de implementação, 2026-11-02. **Análise concluída; implementação e
validação do bloco B ainda pendentes.** Complementa
[o contrato Firecrawl](./etapa3-firecrawl-contrato.md). Não aprova a etapa 3 nem
habilita o conector pago. A fonte de intenção continua sendo o
[plano oficial](./plano-oficial.md).

## Requisito e limite

Preservar os bytes completos já capturados pelo bloco A como `kind='response'`,
com autorização conjunta da fonte alvo e do fornecedor, recuperação somente pelo
Storage local e interpretação JSON depois da verificação de integridade.
Implementação HIGH, sem chamada externa/paga, leitura de `.env`, alteração de
produção, UI administrativa, ativação de CLI ou início do coordenador C.

Alternativas consideradas: colocar uma permissão de processamento em `context`
seria controlável pela ingestão; adicionar essa permissão somente em `sources`
não delimitaria qual fornecedor e quais condições foram aprovados. A escolha é
um registro pequeno, versionado e exclusivo do reviewer para o par alvo/fornecedor,
mantendo as autorizações de retenção já existentes em `sources`.

## Achados que delimitam a mudança

- `artifactRepository.js` autoriza e bloqueia uma fonte por transação; compara
  os termos atuais aos termos recebidos. O lock privilegiado já é privado e
  não exige conceder UPDATE em fontes ao ingest.
- `acquire.js` já possui intent durável, upload imutável e finalização SQL. Porém
  seu fallback quando o objeto está ausente pode baixar novamente a origem.
  Esse fallback continua exclusivo de originais diretos gratuitos.
- A migration `20261028185619` aceita apenas `original` no CHECK do intent e no
  trigger de conclusão. `bronze.artifacts` já aceita `response`; alterar somente
  o JavaScript não resolve a persistência.
- As tabelas de tentativa/reserva já existem. `uncertain_credits` muda a tarefa
  e a tentativa; `reconcile_credits` muda a reserva, mas não encerra a tarefa.
  Nenhuma dessas transições faz parte de B.

## Autorização e SQL posterior

Criar `catalogo_ops.response_authorizations` com:

| Campo | Contrato |
| --- | --- |
| `id` | UUID; identifica uma versão de autorização. |
| `target_source_id`, `provider_source_id` | FKs para `bronze.sources`, distintos. |
| `target_terms`, `provider_terms` | Textos não vazios, cópia exata dos termos aprovados. |
| `processing_reference` | Texto não vazio que registra a evidência revisada permitindo processamento externo pelo fornecedor. |
| `provider_retention_reference` | Texto não vazio que registra as condições revisadas de retenção no fornecedor. Não é inferido de flags HTTP. |
| `approved_at` | Instante de cadastro com default do banco. |
| `revoked_at` | Nulo enquanto vigente; única mudança admitida: nulo → instante não anterior à aprovação. |

Ingest recebe apenas SELECT; reviewer recebe SELECT, INSERT e UPDATE somente de
`revoked_at`. RLS por operação, nenhum grant a papéis públicos, API, publisher ou
service_role. Trigger impede DELETE, alteração dos dados da aprovação, reversão
ou alteração posterior da revogação. Nova condição exige novo UUID. INSERT
requer fontes existentes, retenção aprovada em ambas, correspondência exata dos
termos e fornecedor com `source_key='firecrawl'`. Nenhuma fonte real ou
autorização real será cadastrada pela migration. O tipo de fonte do fornecedor
pode usar `complementary`, já existente; não ampliar o enum para este bloco.

Adicionar em `bronze.acquisition_intents` quatro colunas anuláveis com FKs:
`response_attempt_id`, `response_reservation_id`, `response_authorization_id` e
`response_target_source_id`. Para `original`, todas nulas; para `response`, todas
obrigatórias e iguais aos IDs do contexto. Criar índice UNIQUE parcial de
`response_reservation_id` não nulo: uma reserva não recebe duas capturas. Criar
índices dos demais novos FKs, sem duplicar o índice da reserva.

Ampliar somente o CHECK de kind para `original|response`, preservando os demais
campos, limites, caminho e relações. O trigger de conclusão exige
`artifact.kind = record.artifact.kind`, inclusive para impedir resposta concluída
por artefato original. Os novos campos também são imutáveis. Para respostas,
validar na preparação e na conclusão:

1. Tentativa pertence à tarefa, tarefa pertence à execução, reserva pertence à
   tentativa e tem provider/budget_provider `firecrawl`. Reserva `released` é
   recusada. `reserved`, `uncertain` e `reconciled` permitem preservar evidência;
   isso não constitui reconciliação nem aprovação do custo.
2. Fonte do artefato é o fornecedor aprovado; alvo é o alvo da autorização;
   `context.attemptId`, `reservationId`, `authorizationId` e IDs das fontes
   coincidem com as colunas/FKs. Endpoint e versão do contrato são fixos.
3. Termos das duas fontes, dos snapshots da autorização e do contexto são
   exatamente iguais. Não aceitar só a existência de IDs nem booleano enviado
   pela tarefa. Termos alterados ou autorização revogada bloqueiam preparação,
   upload/finalização, recuperação e replay exposto por este módulo.

Uma função privada `catalogo_ops.lock_response_authorization(...)`, SECURITY
DEFINER com `search_path=''`, verifica/bloqueia as fontes e a autorização; EXECUTE
somente para ingest e reviewer conforme necessidade dos triggers. A assinatura
concreta recebe os IDs e snapshots do contexto descrito abaixo. Nenhuma função
nova concede edição de fontes, conciliação ou liberação de reserva à ingestão.

Ordem de locks de todas as operações B: advisory lock da identidade → tarefa →
execução → tentativa → reserva → fontes por UUID crescente → autorização →
intent. Não bloquear orçamento em B. Task/run preservam as recusas de cancelamento
atuais. Locks de fonte/autorização permanecem até COMMIT da transação que faz
upload/finalização; uma revogação concorrente espera esse COMMIT ou vence antes
dele e impede a operação. O cadastro reviewer usa fontes ordenadas → autorização;
a revogação simples só bloqueia a autorização, sem obter locks em ordem inversa.
O lock de tentativa/reserva pode ocorrer dentro de função privada para preservar
grants mínimos. Triggers que repetirem a verificação devem manter a mesma ordem.

A recuperação de evidência existente não exige lease ainda ativo nem cria nova
tentativa. Uma tarefa cancelada continua bloqueada. A validação de lease antes
do envio e as mudanças de estado ficam no coordenador C.

Criar **migration posterior** por `supabase migration new` usando o CLI/helper
local aprovado, depois de conferir `--help`. Não editar as quatro migrations
existentes. Aplicar e testar somente em destino descartável; não promover ao
banco principal nesta entrega. Antes de implementar, conferir documentação
oficial atual de Supabase/Postgres conforme as skills; a análise aqui usa os
contratos e o SQL presentes no repositório, sem supor API nova.

## Contexto durável e identidade

O wrapper constrói este contexto fechado; não aceita objeto arbitrário do caller:

```js
{
  contractVersion: 1,
  attemptId,
  reservationId,
  authorizationId,
  target: { sourceId, sourceKey, url, usageTerms },
  provider: {
    sourceId, sourceKey: 'firecrawl',
    url: 'https://api.firecrawl.dev/v2/scrape', usageTerms
  },
  request: {
    url: targetUrl, timeout: 60000, maxAge: 0,
    storeInCache: false, skipTlsVerification: false
  }
}
```

`idempotencyKey = SHA256(canonical({kind:'response', reservationId}))`.
A chave não inclui hash do corpo, termos ou novo contexto: mudanças não podem
contornar a unicidade da reserva. Reuso compara todo o contexto e os vínculos;
captura diferente na mesma reserva é erro. O namespace `kind` evita colisão com
a identidade de originais, que permanece igual. Limite do contexto: 64 KiB.

O `record` mantém o formato atual (`idempotencyKey`, `taskId`, `runId`, `context`,
`artifact`, `http`). `artifact.sourceId` é fornecedor, `kind='response'`,
`sourceUrl` é endpoint fixo, `acquiredAt=capture.receivedAt`, `usageTerms` é do
fornecedor e `sha256`/`byteLength` referem-se aos bytes exatos. Edição/datas de
documento/publicação ficam nulas. `mediaType` é Content-Type permitido, quando
válido, ou `application/octet-stream`; não inferir JSON pela mera URL.
`provenanceStatus='incomplete'` neste bloco: preservar envelope não comprova
procedência documental completa nem recibo de cobrança. `http` conserva
`finalUrl=endpoint`, `statusCode`, `redirects=[]` e os três headers permitidos
por A (`contentType`, `date`, `retryAfter`). Bytes e metadados nunca incorporam
Authorization. Caminho continua `acquisitions/<idempotencyKey>/<sha256>`.

## Interfaces para implementação delimitada

Em `acquisition/response.js`:

```js
persistFirecrawlResponse({
  capture, credential, targetSource, providerSource, targetUrl,
  task, attemptId, reservationId, authorizationId, repository, storage
}) // -> artifact salvo + reused; não interpreta JSON

recoverFirecrawlResponse({ idempotencyKey, repository, storage })
// -> artifact salvo + reused; ou erro RESPONSE_BYTES_MISSING

replayFirecrawlResponse({ idempotencyKey, repository, storage })
// -> { artifactId, contractVersion: 1, statusCode, payload }
```

`task={id,runId}` e fontes usam `{id,sourceKey,usageTerms,retentionAllowed}`.
`capture` é exatamente a saída de A: Buffer `bytes`, `byteLength`, `statusCode`,
`receivedAt`, endpoint fixo, `contractVersion=1`, headers permitidos. Validar
shape, limite de 50 MiB, datas/status e copiar o Buffer antes de qualquer await;
nenhuma opção de HTTP é aceita. Corpo vazio/JSON inválido/HTTP de erro completos
podem ser preservados. Stream parcial não é captura válida.

`credential` é obrigatório somente na persistência inicial, fornecido em memória
com as mesmas restrições de A. Antes de qualquer intent, upload ou log, procurar
seus bytes literais no corpo e sua string em todos os metadados que seriam
persistidos. Se encontrado, recusar com código/mensagem constantes
`RESPONSE_SECRET_DETECTED`, sem corpo, causa, chave, trecho, SQL params ou
redação do original. Ausência de credencial na entrada inicial também recusa.
Não persistir hash da chave nem marcador derivado dela. Detecção literal não
prova ausência sob toda codificação. Recuperação e replay não recebem credencial:
usam somente intent já preparado pelo fluxo validado e bytes correspondentes.

Extrair em `acquisition/persist.js`:

```js
persistCapturedBytes({ record, bytes, authorization, repository, storage })
// chamado sob withArtifactLock; sem transporte
// -> { artifact, reused } ou { missingBytes: true }
```

`authorization={source,task}` para original;
`{source:providerSource,task,response:record.context}` para resposta. `bytes` pode
estar ausente em recuperação. O helper compara/prepara intent em uma transação
autorizada e commitada; depois revalida autorização e, na segunda transação,
verifica Storage, faz upload imutável se necessário e conclui SQL. Se existir
intent, usa seu record exato e recusa divergências; se faltarem objeto e bytes,
retorna `missingBytes` sem alterar intent. Verifica hash e comprimento tanto de
bytes fornecidos como de objetos encontrados. Não chama origem, codec ou crédito.

`acquire.js` conserva API, identidade, preflight e fallback HTTP atuais; apenas
reutiliza o helper. O ramo response nunca chama esse fallback.
`ArtifactRepository.withAuthorizedAcquisition` aceita `response` opcional no
objeto de autorização, sem enfraquecer a via original. `#assertRecord` compara
todo o contexto de resposta com o contexto bloqueado. `prepareAcquisition`
preenche as novas colunas a partir do contexto validado; não recebe IDs paralelos
independentes. `readResponseIntent(key)` oferece leitura restrita de metadados
para reconstruir a autorização na recuperação/replay; essa leitura preliminar
não concede acesso ao corpo. Repetir a leitura e a comparação dentro do lock e
da transação autorizada. `findAcquisition` não basta sozinho para replay: exigir
intent completed e correspondência integral com aquisição/artefato.

Na recuperação: se o objeto existe e confere, finalizar intent prepared sem
POST. Se não existe, `RESPONSE_BYTES_MISSING`, sem criar nova tentativa nem
supor resposta perdida como sucesso. Se bytes originais ainda estiverem em
memória, repetir `persistFirecrawlResponse` com a captura idêntica pode concluir
o intent; isso é persistência, não repetição do envio.

Replay exige intent completed, aquisição/artefato correspondentes, autorizações
vigentes e objeto existente. Antes do codec: versão conhecida, bucket/caminho,
Buffer, limite, SHA-256 e comprimento iguais ao intent. Não recuperar
implicitamente um intent prepared em uma chamada de replay.

Em `acquisition/responseCodec.js`, um codec puro recebe bytes e os metadados de
integridade e repete a validação de hash/comprimento/versão antes de decodificar
UTF-8 estrito e `JSON.parse`. Aceita somente objeto JSON na raiz; preserva campos
desconhecidos e envelope de erro, sem exigir `success=true` ou `data`. Falhas
retornam diagnósticos constantes sem conteúdo bruto. Não interpreta recibo,
créditos, URLs, markdown ou base64; não busca referências externas, extrai
documentos, normaliza campos nem escreve derivados. O replay devolve `artifactId`
para que uma etapa posterior possa usar esse parent explicitamente.

## Critérios de aceite e testes

| AC | Prova exigida |
| --- | --- |
| B01 — regressão direta | Suítes acquire/HTTP/runtime anteriores passam; identidade e reuso de original preservados; fallback direto continua isolado. |
| B02 — upgrade | Em banco descartável pré-upgrade, intent response é recusado; após migration posterior, passa com todos os vínculos. Snapshots/originais pré-existentes permanecem iguais. |
| B03 — autoridade | Reviewer cadastra autorização; ingest não cria/edita/revoga fontes ou autorização. Testar grants e RLS reais, inclusive grants temporários amplos. Imutabilidade/revogação monotônica do grant comprovadas. |
| B04 — vínculos | Recusar attempt de outra task, run errado, reserva de outra tentativa/provedor ou released, grant/alvo/fornecedor trocados, versão/endpoint/contexto divergentes e conclusão com kind errado. |
| B05 — concorrência | Duas fontes em ordem invertida de entrada não geram deadlock; revogação/alteração de termos de qualquer fonte ou grant concorre com preparação/finalização e bloqueia conforme ordem de commit. Duas capturas por reserva não geram dois intents/artefatos. |
| B06 — bytes imutáveis | Corpo sintético válido, inválido, vazio e HTTP 429/500 completo preserva bytes/hash/status; cópia protege mutação do Buffer caller. Reuso com bytes/metadados diferentes recusa. |
| B07 — segredo | Eco literal em corpo, URL ou qualquer metadado recusa antes de persistência; spies confirmam zero intent/upload/log sensível. Diagnósticos constantes; nenhum corpo redigido é salvo como original. |
| B08 — recuperação | Injetar falhas antes/depois do intent, upload e finalização. Restart com objeto válido conclui sem transporte; objeto ausente permanece prepared. Objeto corrompido/hash/tamanho errado nunca é concluído. Cobrir lease expirado e status uncertain sem novo claim. |
| B09 — replay/codec | Integridade e versão verificadas antes de parse; UTF-8 inválido, JSON inválido, raiz escalar/array, limite excedido e versão desconhecida falham. Objeto válido/erro com campos desconhecidos retorna determinístico; base64 permanece string. |
| B10 — isolamento | Importação não lê env nem conecta rede; response/recovery/replay não recebem transporte. Zero POST externo, retry, reconciliação, liberação de reserva ou término de tarefa. Runtime/CLI continuam desligados. |

## Arquivos e sequência

1. `we-electric-data/src/catalogo/acquisition/persist.js` + testes; refatoração
   limitada de `acquire.js` + regressões em `acquire.test.js`.
2. `we-electric-data/src/catalogo/acquisition/response.js`, `responseCodec.js`
   e respectivos testes, com repository/Storage falsos segundo as interfaces.
3. `we-electric-data/src/catalogo/artifactRepository.js`, migration nova gerada
   pelo CLI e testes reais descartáveis em
   `we-electric-data/scripts/verify-catalogo-acquisition.mjs` (ou script separado
   se necessário para manter a suíte de originais legível). Contrato entre 2/3
   deve permanecer o descrito; nenhum código do coordenador C.
4. Rodar suítes delimitadas, integração real sob ingest restrito, Harness full,
   reviewer e security independentes; corrigir somente findings. Registrar
   comandos/resultados e confirmar cleanup/histórico principal preservados.

Esta análise não executou testes nem migrações. O gate de implementação B exige
todas essas evidências; mocks não substituem SQL/Storage reais. A fronteira
SQL reforça intents e autorizações, mas não promete impedir toda escrita
arbitrária nas demais tabelas bronze, cujo escopo de grants já foi registrado
na correção anterior. Nenhuma fixture sintética é recibo real ou autorização
operacional para chamar Firecrawl.
