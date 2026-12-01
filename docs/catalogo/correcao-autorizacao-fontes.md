# Correção da autorização de fontes

## Requirement e critérios de aceite

Risco **HIGH**: a foundation concedia `INSERT` em `bronze.sources` ao papel
`catalogo_ingest`. Esse papel podia cadastrar `retention_allowed=true` e termos
inventados, produzindo a autorização que a própria aquisição precisava conferir.
O ciclo autorizado corrige essa separação de responsabilidades sem reescrever a
foundation já instalada.

Critérios verificáveis:

1. Ingestão consulta fontes, mas não cadastra fontes autorizadas nem pendentes,
   altera termos/retenção ou remove fontes.
2. Reviewer cadastra fontes e atualiza exclusivamente `terms` e
   `retention_allowed`; não ganha atualização de identidade/metadados nem remoção.
3. `lock_acquisition_source(uuid,text)` continua executável somente pela ingestão
   entre os papéis de aplicação. Seu bloqueio transacional continua impedindo
   revogação concorrente até o fim da transação.
4. A migration posterior preserva os registros existentes. A aquisição de uma
   fonte anteriormente autorizada, recuperação e revisão continuam funcionando.
5. Inventário e descoberta não criam autorização; fonte ausente, sem termos ou
   sem permissão continua bloqueada. Nenhuma fonte real é autorizada nesta mudança.
6. Papéis web/API/publicação não ganham acesso de escrita em fontes; testes usam
   somente banco local, fixtures sintéticas e transporte/Storage locais.

## Análise e decisão

A migration `20261030141958_catalogo_source_authorization.sql`, criada com
`supabase migration new`, revoga escrita da ingestão e substitui a política RLS
`catalogo_internal` de `sources` por políticas específicas: leitura para
ingest/reviewer; inserção e atualização para reviewer. O `GRANT UPDATE` do reviewer
é limitado às duas colunas de autorização. A foundation e as funções existentes
permanecem intactas; nenhuma linha é inserida, apagada ou modificada pela migration.

As migrations anteriores concedem apenas `INSERT` de tabela em `sources`, sem
grants de coluna ou de escrita por outro papel herdado. A revogação explicita
também `UPDATE`, `DELETE` e `TRUNCATE`. A política de ingestão passa a ser somente
`SELECT`, evitando autorizar `INSERT`/`UPDATE`/`DELETE` mesmo se surgir um grant
correspondente de tabela/coluna acidental; memberships em reviewer/owner continuam
sendo fronteira administrativa. `TRUNCATE` é controlado pelo privilégio revogado,
pois essa operação não passa por RLS.

Alternativas consideradas: revogar apenas `INSERT` resolveria o grant atual,
mas manteria a política RLS permissiva; permitir à ingestão cadastrar fontes
pendentes exigiria outro contrato, políticas e validação de colunas sem consumidor
atual. A solução escolhida mantém cadastro e autorização no reviewer e usa as duas
camadas de controle já existentes: privilégios e RLS.

Não há constraint nova que invalide dados instalados. Permissão de retenção com
termos ausentes continua insuficiente para aquisição: runtime e função de bloqueio
conferem esses valores. A migration não certifica retroativamente a legitimidade
de registros existentes; o teste de upgrade comprova sua preservação, e eventual
revisão de registros reais depende de evidência específica.

## Consumidores inspecionados

| Consumidor | Operação em fontes e efeito |
| --- | --- |
| `src/catalogo/runtime.js` | Lê fonte pelo `source_key` antes de descobrir/enfileirar e adquirir; sem escrita. Inventário descreve candidatos e limites de rede, não concede retenção. |
| `src/catalogo/artifactRepository.js` | Lê autorização e chama `catalogo_ops.lock_acquisition_source` dentro da transação; sem cadastro ou alteração de fonte. |
| `20261028185619_catalogo_acquisition_recovery.sql` | Função privada `SECURITY DEFINER`, com `search_path` vazio, faz `SELECT FOR SHARE` e confere retenção/termos exatos. Sem escrita de autorização e sem mudança nesta correção. |
| `20261028140817_catalogo_acquisition_ops.sql` e foundation | Funções de orçamento/revisão consultam procedência; não cadastram fontes nem concedem privilégios dinamicamente. |
| `scripts/verify-catalogo-schema.mjs` | Cadastra fonte sintética pelo dono da fixture antes de trocar de papel; não depende do `INSERT` da ingestão. |
| `scripts/verify-catalogo-acquisition.mjs` | Fixtures anteriores cadastravam/alteravam fontes como dono isolado; testes deste ciclo passam a exercer cadastro/autorização com reviewer e negações com ingestão. |

Os caminhos da tabela são relativos a `we-electric-data/`. Nenhum consumidor de
produção precisa receber privilégio adicional ou mudar seu SQL. O contrato de
fontes pesquisadas permanece em [etapa3-fontes.md](./etapa3-fontes.md).

## Plano e validação

Sequência: analisar grants/políticas/consumidores; gerar migration posterior;
aplicar no banco sintético isolado; comparar fontes antes/depois do upgrade;
exercitar papéis reais e aquisição; revisar o diff e consolidar evidência.

Testes de integração exigidos: negar `INSERT` de ingestão com retenção tanto
verdadeira quanto falsa; negar `UPDATE`/`DELETE`; permitir `SELECT`; permitir
cadastro e atualização de autorização pelo reviewer; negar atualização de
`source_key`, `kind`, `name`, `id` e `created_at`; preservar registros no upgrade;
manter controles de execução, bloqueio concorrente, aquisição e recuperação.
Testes negativos de privilégio devem conferir SQLSTATE `42501`.

A execução e o resultado dos testes são consolidados pelo ciclo de validação;
este documento define o contrato e não substitui evidência de execução. Não houve
acesso a produção, leitura de `.env` legado ou chamada paga nesta correção.

## Evidência do ciclo autorizado — 2026-10-30

- `node scripts/verify-catalogo-acquisition.mjs`: **27/27 PASS**, exit 0, PostgreSQL descartável e Storage privado real. Os seis cenários adicionais cobrem upgrade com reprodução da permissão anterior, papéis reais, INSERT negado com/sem retenção, UPDATE/DELETE/TRUNCATE negados, RLS sob grants temporários revertidos e cadastro/alteração restrita pelo reviewer. Os 21 cenários de aquisição, concorrência, orçamento e recuperação também passaram.
- Limpeza confirmada: `database-roles-storage-removed`; `mainMigrationHistory: unchanged`; versão principal `20261028025147`; `externalAcquisitions: 0`, `paidCalls: 0`. A migration nova foi aplicada somente na fixture, não no banco principal.
- Harness full `2026-10-30T14:26:10.729Z`: PASS; backend 81, frontend 56, coletor 292 PASS/8 SKIPPED, Harness 243, scanner/lint/build PASS. Auditorias preexistentes permanecem registradas; full não substitui os testes SQL acima.
- Revisão independente de código: GPT-6.1 Sol High, **APPROVE**, sem CRITICAL/IMPORTANT. Revisão independente de segurança: Astra High, **PASS**, sem CRITICAL/HIGH relacionado; scanner dos três arquivos PASS.
- Limite da conclusão: a correção impede o coletor de criar ou modificar a autorização em `sources`. Grants de INSERT em outras tabelas bronze ainda existem; a validação de retenção do fluxo passa pelo repositório e sua função de bloqueio. Não alegar proteção universal contra SQL arbitrário em qualquer tabela bronze nem autenticação retroativa de registros existentes.

Correção aprovada no primeiro ciclo deste novo bloco autorizado. Não equivale à aprovação integral da etapa 3 ou à entrega do piloto.
