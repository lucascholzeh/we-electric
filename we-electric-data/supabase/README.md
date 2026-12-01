# Fundação do catálogo (etapa 2)

`20261028025147_catalogo_foundation.sql` usa o nome previamente gerado pela CLI 2.75.0 no runtime isolado. Aplicação e histórico ficam sob o runner local; não executar SQL legado nem carregar ambientes legados. A migration cria quatro schemas, papéis `NOLOGIN` e um bucket privado. Não cria registros de catálogo nem publicação.

> Estado vigente após sete migrations locais (12/11/2026): os exemplos de DML
> direto abaixo descrevem a fundação histórica. Migrations posteriores fecham
> INSERT direto de observações e alterações de identidades resolvidas. Operar
> por `scripts/catalogo-local.mjs`, com logins separados ingest/reviewer:
> staging, proposta explícita, `review-check` e `review-apply`.
> Ver [silver](../../docs/catalogo/etapa4-silver.md) e
> [normalização PDF](../../docs/catalogo/etapa4-normalizacao-pdf.md) e
> [depósito XLSX privado](../../docs/catalogo/etapa4-xlsx-deposito.md).
> XLSX recebidos permanecem sem original oficial comprovado; somente defer/reject,
> vedados promoção e uso como complemento de evidência. Recebimentos, bruto histórico
> e envelope canônico ficam separados. Criar extração local somente pelo registrador
> privado; o owner do registrador deve coincidir com o owner confiável de artifacts.

## Contrato dos papéis

| Papel | Permissões |
|---|---|
| `catalogo_api` | Somente `SELECT` gold; RLS mostra revisões publicadas, seus veículos/valores e ponteiro. Sem funções privadas. |
| `catalogo_ingest` | Leitura privada, inserção de documentos/evidências/identidades pendentes/observações; controle de execuções/tentativas. Não altera identidades existentes nem gold. |
| `catalogo_reviewer` | Revisão silver; prepara gold draft; chama `catalogo_ops.validate_revision(uuid,text)`. Não ativa publicação. |
| `catalogo_publisher` | Somente `catalogo_ops.activate_revision(uuid,text)`, sem leitura/escrita direta. |

O provisionamento futuro de logins deve conceder somente o papel necessário. A migration não concede esses papéis a `anon`, `authenticated`, `service_role` ou ao login dos aplicativos. Em PG17, testes com `SET ROLE` precisam de membership com `SET TRUE`, concedido apenas dentro da transação do teste. `session_user` registra o login real, mesmo após `SET ROLE`.

Para a operação local, `node scripts/provision-catalogo-local.mjs` cria logins
dedicados de ingestão e revisão, cada um com `SET TRUE` somente no seu papel e
sem herança automática. O CLI utiliza o login de ingestão; autorização de fontes
utiliza o de revisão. A configuração fica em `.env.catalogo.roles.local`, ignorada
e separada do arquivo regravado pelo wrapper. Ver
`docs/catalogo/correcao-logins-locais.md` na raiz do repositório. Esse bootstrap é
exclusivamente local; não provisiona logins do ambiente remoto ou da API/publicação.

Storage usa o serviço local autenticado para aquisição. API não recebe credencial desse serviço. Políticas restritivas vedam bucket/objetos do catálogo a `anon` e `authenticated`, mesmo na presença de uma política permissiva ampla para outros buckets. As tabelas privadas revogam inclusive o acesso de `service_role`; sua credencial de Storage não é uma credencial SQL do catálogo.

## Construção de uma revisão

1. Criar `bronze.sources`, `bronze.artifacts` e `bronze.evidence`, com hash/referência privada e localizador. Inserir origens de derivados antes dos filhos. Mesmo hash pode aparecer em aquisições diferentes.
2. Criar UUID em `silver.subjects` com `kind` adequado e a linha de família/veículo com o mesmo UUID. Família é independente de geração. Só resolver a associação com evidência; campos desconhecidos continuam nulos. Resolução não exige completude.
3. Criar `silver.contexts` e observações. Mesmo campo com combustível/ciclo/modo diferente usa contexto distinto. Correção usa `supersedes_id` já existente, mesmo sujeito/campo/contexto e motivo. Artefatos, evidências, contextos, observações e snapshots são imutáveis. Snapshot/linhagem legado não pode confirmar observação nem resolver identidade.
4. Como reviewer, inserir `gold.revisions(id,description)`, depois `gold.vehicles(revision_id,vehicle_id,subject_id)`, com `subject_id=vehicle_id`. O trigger copia os atributos da identidade e a evidência. Inserir `gold.values(revision_id,vehicle_id,subject_id,field,context_id,observation_id,state)`; o trigger copia original, normalizado, contexto e evidência. FKs compostas recusam sujeito/campo/contexto/estado divergentes. Colunas copiadas podem ser omitidas no INSERT.
5. `validate_revision` fecha uma revisão draft não vazia com justificativa. Esta validação estrutural não substitui a política de qualidade/temporalidade da etapa 5. Após validar, nem projeções nem descrição podem mudar.
6. Como publisher, `activate_revision` publica e troca o ponteiro na mesma transação, registrando anterior/motivo. Reativar revisão publicada permite rollback histórico. Locks serializam publicação e alterações de draft. Falha na transação preserva o ponteiro anterior.

## Baseline legado

`importLegacyBaseline(client,{captureKey})` em `src/catalogo/legacyBaseline.js` recebe um `pg.Client` dedicado, conectado ao catálogo em loopback:15422, sem SSL. Não usar dentro de transação externa: a função controla lock de sessão, transação repeatable-read, commit/rollback e unlock. O chamador deve encerrar o cliente no `finally`.

A allowlist contém `brands`, `cars`, `car_specs`, `price_history`, `scraping_metadata`, `combustion_vehicles` e `combustion_brands`; tabelas ausentes são aceitas. O raw conserva integralmente as colunas existentes e IDs de relacionamento, inclusive `potencia_cv`, `consumo_eletrico`, extras e precisão numérica PostgreSQL. Não lê usuários, tipos ou perfis. Não aplica SQL de normalização.

A chave da captura identifica um snapshot imutável: repetir com dados iguais reaproveita tudo; adição/alteração/remoção exige nova chave e recusa a reutilização. `(origin,legacy_id)` cria UUID distinto por origem, somente uma vez. Ano, lugares, família, transmissão e combustível não são inferidos; nenhuma observação ou publicação é criada. Captura nova preserva histórico sem duplicar o mapa existente.

## Casos para integração real

- Banco vazio: aplicar dentro de transação e rollback; conferir schemas/FKs/índices/RLS e zero alterações em `public`.
- Legado sintético: sete tabelas, `cars:1` e `combustion_vehicles:1`, nomes iguais, ano nulo, ano anterior a 2015, lugares default5, preço sem referência, colunas antigas/extras e número de precisão maior que JS. Capturar duas vezes, alterar raw e recusar mesma chave, capturar com nova chave. Comparar dados/estrutura/grants de usuários/perfis/tipos antes/depois.
- Bronze/observações: órfãos, autorreferência, ciclo multi-row A→B→A, update/delete e correção com sujeito/campo/contexto errado devem falhar; derivado válido e correção anterior já existente devem passar.
- Gold: sujeito/veículo/campo/contexto/estado errado falha; valor/evidência fornecidos não substituem o snapshot da observação. Publicado permanece imutável, inclusive para o papel reviewer. Revisão parcial/falha não altera ativo; reativação preserva histórico.
- Papéis: `anon`, `authenticated` e API não leem privados nem chamam funções de revisão/publicação. API não vê draft/validated nem escreve gold. Testar tabelas, funções, schemas e sequências. API só vê valores do mesmo snapshot publicado.
- Storage: sob anon/auth, tentar listar/ler/inserir/atualizar/apagar objeto e ler/alterar bucket. Criar política permissiva ampla temporária para comprovar que a cerca restritiva ainda impede acesso ao catálogo. Serviço autenticado local pode armazenar documentos; bucket continua privado.

Esses casos são critérios de teste, não afirmações de aprovação. Evidências e gate pertencem à execução coordenada.
