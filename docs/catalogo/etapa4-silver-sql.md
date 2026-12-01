# Etapa 4 — interface SQL privada

Migration gerada pela CLI local: `20261107013523_catalogo_silver_candidates.sql`.
Implementada e testada somente em bancos descartáveis. Principal conserva quatro migrations; não há aprovação integral da etapa 4 neste documento.

## Persistência

`catalogo_ops.persist_candidate_batch(task_id uuid, attempt_id uuid, token uuid, identity text, output text, candidate_texts jsonb) → jsonb`

Ingest dedicado. `identity` e `output` são strings produzidas por `canonicalJson`; `candidate_texts` é um array JSON de strings `canonicalJson(candidate)` na ordem original. Não enviar objetos no lugar dessas strings. A função calcula SHA-256 dos bytes UTF-8, sem usar a serialização JSONB do Postgres como substituto da serialização JS.

Identity tem exatamente: `stagingContractVersion:1`, `extractionArtifactId`, `extractionArtifactSha256`, `canonicalResultSha256`, `adapterDescriptor`, `layoutDescriptorSha256`. Descriptor inclui `name:"inmetro-pdf-candidates"`, `version:"1"` e a configuração aprovada completa pelo host. `batchKey=SHA256(canonicalJson(identity))`. Task `operation=normalize`, `idempotency_key=batchKey`, `payload={batchKey,identity}`; run `normalize`, status pending/running. Lease usa task/attempt/token existentes.

`output` é a saída integral do adaptador aprovado, layout `inmetro-pdf-2013-23-v1`. O banco particiona somente `candidates`, preservando todos os demais membros em `report`. Resultado `{batchId,reused,candidateCount}`. Reconstituir com `{...report,candidates:payloadsOrdenadosPorOrdinal}`. Originating run permanece o primeiro; retries são auditados nas tasks/runs.

## Decisão

`catalogo_ops.apply_silver_review(request text) → jsonb` (reviewer dedicado).

Request canônico tem exatamente `reviewKey` (texto não vazio até 200 caracteres), `candidateId`, `candidateSha256`, `policyVersion:"inmetro-liquid-2013-v1"`, `expectedPreviousReviewId` (UUID ou null), `action`, `reason` (1–4.000 caracteres), `identity` (objeto ou null), `fields` (array até 32). Tamanho máximo UTF-8: 1 MiB. A ordem de `fields` no request é preservada para hash; a execução ordena por `sourceFieldKey`.

Resultado `{reviewId,reused,observationIds}`. Mesma chave e mesmos bytes canônicos retornam os IDs anteriores antes do teste da cabeça; conteúdo diferente falha `SILVER_REVIEW_CONFLICT`. Chave nova exige cabeça atual. `actor=session_user` e timestamp vêm do banco.

`action`: `defer`, `reject`, `approve_fields`, `correct_fields`, `resolve_conflict`. Defer/reject admitem identity null, fields vazio, nenhuma observação. Campos omitidos permanecem pendentes. Ações de promoção exigem ao menos um campo promovido. `fields` pode misturar decisões defer/reject com a decisão correspondente à ação de promoção.

Cada defer/reject de campo contém **somente** `{sourceFieldKey,decision,reason}`. Campo deve existir em `candidate.payload.fields`. Para os quatro campos suportados, uma aprovação usa:

```json
{
  "sourceFieldKey": "ethanolCity",
  "decision": "approve",
  "reason": "Decisão evidenciada",
  "state": "confirmed",
  "value": "10.25",
  "context": {
    "unit": "km/l", "fuel": "ethanol", "scenario": "city",
    "cycle": null, "mode": null,
    "qualifiers": {
      "testProtocolLabel": "NBR7024", "referenceFuelLabel": null,
      "fuelGroup": null, "applicabilityLabel": null, "documentEdition": "2013"
    }
  },
  "contextEvidence": {
    "unit": ["UUID-evidencia"], "fuel": ["UUID-evidencia"],
    "scenario": ["UUID-evidencia"], "testProtocolLabel": ["UUID-evidencia"],
    "documentEdition": ["UUID-evidencia"]
  },
  "comparedObservationIds": []
}
```

Os UUIDs no exemplo são placeholders. `context` e `qualifiers` exigem todas as chaves mostradas, com null explícito onde desconhecido; sem chaves extras. Valores não nulos são strings não vazias até 1.000 caracteres. ContextEvidence associa cada atributo não nulo (qualifiers achatados) a array de 1–100 UUIDs existentes de `bronze.evidence`. O host cria as evidências de cabeçalho/notas na **mesma conexão/transação** antes da chamada quando ainda não existirem; isso não cria novo objeto Storage. Localizadores devem resolver exatamente nos bytes bronze verificados. Contexto diferente/desconhecido no adaptador exige complemento externo à linhagem do PDF; `NBR7024` nunca é promovido automaticamente a ciclo.

Mapeamento SQL fixo: ethanolCity→ethanol/city; ethanolHighway→ethanol/highway; gasolineCity→gasoline/city; gasolineHighway→gasoline/highway. Sempre `fuel_consumption`, `km/l`. `value` é string decimal exata (até 100 caracteres), positiva para confirmed. `approve` exige leitura parsed, valor literal igual ao adaptador e diagnostics vazio. `missing` exige absent_text/empty_text, value null e evidência de cabeçalho; `invalid` admite parsed/invalid_value, value null. Marcador não resolvido não promove. Não há not_applicable nem conversão de unidade nesta política.

Para `correct`: action `correct_fields`, adicionar `supersedesId` e `valueEvidenceIds` (1–100 UUIDs). Exige observação anterior do mesmo subject/campo/contexto, ligada a review-field, ainda não substituída. Valor corrigido é explícito e evidenciado; registro original permanece. Para `resolve_conflict`: action homônima, adicionar `valueEvidenceIds`, omitir supersedesId, comparar o conjunto exato atual (mínimo duas observações, uma conflicting) e escolher valor presente nesse conjunto. A resolução gera observação confirmed e guarda todos os IDs resolvidos. `valueEvidenceIds` não é permitido em approve.

`comparedObservationIds` é obrigatório nas promoções, array até 1.000 UUIDs, sem duplicatas. Deve corresponder exatamente às observações confirmed/conflicting correntes: mesmo subject/campo e **todos** os contextos semanticamente equivalentes, excluindo observações superseded e IDs já ligados em resolved_observation_ids. Ordem do array é irrelevante para comparação SQL, relevante para hash canônico do request. O banco não aceita IDs de contextos arbitrários no request.

Contexto só é comparável neste incremento quando ciclo, modo, protocolo e composição de referência são conhecidos além de unidade/combustível/cenário. Comparação inclui todos os qualificadores e exige demais dimensões da tabela contexts null. Contextos idênticos já duplicados por UUID entram no mesmo conjunto comparado. Contexto incompleto recebe qualifiers internos `_candidateId`/`_sourceFieldKey` e novo ID; não é fundido por igualdade de null. Correção preserva o ID exato do contexto substituído.

Identidade de promoção:

```json
{
  "vehicleId": "UUID-explicito", "familyId": "UUID-explicito",
  "expectedVehicle": null, "expectedFamily": null,
  "attributes": {
    "brandName": "Marca", "familyName": "Família", "versionName": "Versão",
    "modelYear": 2014, "manufactureYear": null, "powertrain": null,
    "engineName": "Motor evidenciado", "transmission": "Transmissão evidenciada", "market": "BR"
  },
  "evidence": {
    "brandName": ["UUID-evidencia"], "familyName": ["UUID-evidencia"],
    "versionName": ["UUID-evidencia"], "modelYear": ["UUID-complemento"],
    "engineName": ["UUID-evidencia"], "transmission": ["UUID-evidencia"], "market": ["UUID-evidencia"]
  },
  "reason": "Justificativa da associação"
}
```

Esse exemplo é estrutural e não prova nenhum veículo real. `expectedVehicle`/`expectedFamily`: null para criação; senão JSONB integral de `SELECT to_jsonb(v/f)` da linha atual. **Não** passar snapshots de `SELECT *` serializados com timestamps convertidos por JS: a precisão temporal pode mudar. Todos os attributes são obrigatórios; manufactureYear/powertrain podem ser null. Demais atributos exigidos não podem ser vazios. Anos são JSON numbers inteiros de quatro dígitos, restringidos pelo schema 1886–2200. Todo atributo não nulo precisa de evidência. ModelYear exige artefato fora da linhagem do original INMETRO, inclusive netos/derivados: edição documental não é ano-modelo. Evidências complementares devem ser técnicas, documentadas e autorizadas; sua semântica é responsabilidade do reviewer/host. Evidence de tipo página inteira ou legado não serve.

Família/veículo pending podem ser preenchidos/resolvidos preservando UUID. Identidade resolved pode ser reutilizada somente sem mudança de atributos; geração não é criada nem reescrita. Remapear candidato promovido para outro subject falha. Source terms/retenção de todas as linhagens são bloqueados/verificados em ordem, antes dos subject locks; candidate/head são serializados. Falha em qualquer campo reverte identidade, revisão, contexto, evidência e observação juntos.

O host é responsável por verificar bytes/hash/tamanho/envelope bronze e descritor de código confiável, além de resolver os localizadores nos bytes. SQL valida autorização, estrutura, vínculos, leases e atomicidade; não lê Storage. Nenhum parser, aquisição, build, objeto Storage ou confirmação de dado real é necessário para este passo SQL.

Executar chamadas em uma única conexão/transação com `SET LOCAL lock_timeout='10s'` e `SET LOCAL statement_timeout='60s'` **antes** da chamada. A função também limita espera de locks. Não fazer I/O externo durante a transação. Finalizar task pelo mecanismo existente depois de persistir; revisão não mantém lease de staging.

SQL rejeita statement_timeout zero ou superior a 60 segundos (`SILVER_STATEMENT_TIMEOUT_REQUIRED`). Helpers não têm EXECUTE para papéis operacionais; entradas de escrita são somente as duas funções acima. Todos os novos objetos têm RLS somente SELECT para ingest/reviewer e triggers append-only. Ingest/reviewer não têm INSERT em observations nem UPDATE em identidades. INSERT direto nas identidades continua somente pending para preservar baseline.

## Verificação deste passo

`node scripts/verify-catalogo-silver-sql.mjs`: PASS em `2026-11-07T01:46:04.151Z`, bancos descartáveis vazio e upgrade, 10 grupos de verificações. Migrações antigas e quatro versões instaladas no principal preservadas; bancos e logins temporários removidos. Testes usam logins reais NOINHERIT com papéis segregados, comprovam o bypass antigo antes da migration, fechamento por grants/RLS depois, staging concorrente, reconstrução integral, idempotência, lease expirado após lock, rollback parcial, promoção sintética, conflito entre IDs de contexto semanticamente iguais, resolução e correção append-only. Nenhuma chamada externa, Storage, parser, build ou aquisição.

O verificador SQL não comprova bytes Storage do PDF real, resolução humana de localizadores nem o runtime JS ainda não implementado. Gate HTML/PDF anterior não foi repetido. Harness full e reviews independentes são coordenados separadamente; este resultado não aprova a etapa 4 inteira.
