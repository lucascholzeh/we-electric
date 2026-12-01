# Etapa 4 — contrato de candidatos INMETRO, normalização e revisão silver

2026-11-06. **Contrato de implementação; nenhum DDL, dado ou privilégio foi alterado por esta análise.** Risco HIGH na implementação, pelas novas escritas e pela separação ingest/reviewer. O gate HTML aprovado em `2026-11-06T13:31:22.027Z` não será repetido. Este contrato não aprova a etapa 4 integral, gold, cálculo ou o piloto.

## Resultado mínimo e decisão

Entregar um único incremento funcional: **extração bronze já persistida → candidatos privados duráveis → inspeção/proposta de revisão → decisão do reviewer → observações silver quando identidade e campo tiverem evidência suficiente**. Persistência e revisão podem ser implementadas em dois passos sequenciais dentro do mesmo incremento, com um gate integrado; não criar gates separados para cada tabela/comando. O caminho operacional inicial usa o PDF INMETRO de 2013 e seu filho `0e1a609c-6443-420a-9e67-f9845a3c4247`, já preservado. Não depende da persistência HTML nem exige repetir download, parser, build ou pesquisa de fontes.

Alternativas avaliadas:

| Alternativa | Consequência | Decisão |
|---|---|---|
| Criar um `silver.vehicles` pendente para cada linha | Satisfaz a FK, mas confunde identidade canônica com ocorrência documental e multiplica identidades antes da revisão | Rejeitada para novos candidatos |
| Gravar apenas saídas em arquivos/cache | Não fornece fila consultável, vínculo transacional da revisão nem proteção SQL de promoção | Insuficiente |
| Staging privado em silver, sem subject obrigatório; revisão append-only em controle | Mantém ocorrências sem inventar veículo, permite deduplicação de processamento e promoção atômica | **Adotada** |

O esquema suporta futuros adaptadores, mas a primeira entrada operacional é `inmetro-pdf-candidates` com o descritor já aprovado. O contrato normaliza inicialmente os quatro consumos líquidos do layout 2013; todos os demais campos continuam preservados no candidato. Isso prova o fluxo completo sem fingir cobertura semântica de todos os campos.

## Base real inspecionada

- Foundation `20261028025147_catalogo_foundation.sql` e migrations posteriores `20261028140817`, `20261028185619`, `20261030141958`; não editar nenhuma delas.
- **Correção de premissa:** `silver.observations.state` já admite `pending`, além de `confirmed`, `missing`, `not_applicable`, `invalid`, `conflicting`. Ainda exige `subject_id`, `context_id` e `evidence_id`; não resolve a falta de identidade de um candidato.
- Observações, contextos, artefatos e evidências são append-only. `supersedes_id` exige o mesmo subject/campo/contexto e motivo. `confirmed` exige identidade resolvida e evidência não legada; o trigger atual não exige revisão silver nem comprova todos os atributos de identidade.
- `catalogo_ops.reviews` exige `revision_id → gold.revisions`. Deve permanecer dedicado a gold; não torná-lo nullable/polimórfico para acomodar silver.
- A foundation concede INSERT de observações e de identidades a ingest e reviewer, com política permissiva ALL. Ingest pode inserir uma identidade já `resolved` e uma observação `confirmed` se satisfizer os checks atuais. O novo fluxo precisa fechar essa possibilidade no SQL, não somente na CLI.
- Reviewer tem UPDATE direto de famílias, gerações, veículos e identificadores externos. Mudar uma identidade já usada por observações altera seu significado: a nova revisão deve controlar esse caminho.
- `bronze.artifacts` exige pai para `derived`, `extraction` e `ocr`. Os XLSX locais sem pai oficial ainda não satisfazem esse contrato; não devem ser inseridos como originais INMETRO nem ganhar um pai por semelhança.
- `legacyBaseline.js` insere subjects/vehicles **pendentes**, mapa e snapshots; não insere observações. Preservar esse comportamento e os IDs existentes.
- Reutilizar `canonicalJson`, `validateExtractionChild`, validação do envelope, `privateStorage`, logins dedicados de `localRoles.js`, fila/lease/status em `operations.js` e `runtime.js`. Não ampliar `ExtractionRepository` para fazer promoção semântica.

Fontes locais: [plano](plano-oficial.md), [retomada](retomada.md), [candidatos XLSX](etapa4-candidatos.md), [semântica PDF](etapa4-pdf-dados.md), [candidatos PDF](etapa4-pdf-candidatos.md), [persistência bronze](etapa4-persistencia-contrato.md) e [condições dos fabricantes](etapa4-fontes-fabricantes.md).

## Entrada, integridade e procedência

O comando recebe um UUID de **artefato de extração bronze**, não um caminho arbitrário de JSON, URL, candidato fornecido pelo operador ou nome de módulo. O host busca metadados e bytes privados, verifica tamanho/SHA-256, envelope integral, identidade do extrator, pai original, fonte, termos e descritor confiável. Recalcula o hash canônico de `result` e roda o adaptador puro aprovado. Um JSON cache isolado não é autorização para persistir um candidato.

Verificar tanto o hash dos bytes do envelope bronze quanto o hash canônico do resultado; são invariantes diferentes. `rawSha256` histórico continua referente aos bytes do cache original, não aos bytes do envelope reserializado. Hashes e localizadores não podem vir de parâmetros que substituam o descritor do host.

Só aceitar o encadeamento `candidate.batch → extraction(kind=extraction) → original(kind=original)` coerente em IDs, hash, fonte, termos e procedência. `original_id`/`source_id` do lote podem ser obtidos pelo pai em vez de duplicados; se duplicados, validar igualdade no banco. Revalidar retenção/termos sob o lock de fonte já existente antes do commit. Revogação impede novas persistências e promoções, preserva o histórico e não autoriza apagar originais.

Validação de entrada e adaptação ocorrem fora da transação de escrita. Não há nova escrita de objeto no Storage neste passo: o bruto existente é a evidência permanente, e o SQL conserva a saída do adaptador particionada em lote e linhas. Limites herdados PDF: bruto até 16 MiB, 100 mil candidatos e saída até 128 MiB; o host pode reduzir, nunca aumentar/truncar. Dimensionar o lote operacional para o PDF2013, sem prometer throughput para o teto. O driver não converte decimais de domínio para `Number`.

## Persistência proposta — uma migration posterior

Os nomes abaixo são o contrato, não objetos já existentes. Criar a migration com a CLI local fixada, via `scripts/create-local-migration.mjs catalogo_silver_candidates`, após conferir `migration new --help`. Não inventar timestamp nem usar a CLI global/latest. Testar primeiro em banco descartável vazio e em upgrade de fixtures legadas. Não executar migration no banco principal nesta fase documental.

| Objeto | Conteúdo e invariantes |
|---|---|
| `silver.candidate_batches` | UUID; `batch_key` SHA-256 UNIQUE; FK `extraction_artifact_id`; hash canônico de result; descriptor/adapter/policy de staging versionados; SHA-256 integral da saída; relatório JSONB com todos os membros da saída exceto `candidates`; contagem; FK do run originador; criação. Imutável. Não esconder `pages`, reconciliação, diagnósticos ou itens não classificados. |
| `silver.candidates` | UUID; FK batch; `source_candidate_key` literal do adaptador; locator JSONB; `candidate_sha256`; payload JSONB completo da linha, incluindo campos, contextos, evidências e estados originais; criação. UNIQUE `(batch_id, source_candidate_key)`. Não tem subject obrigatório nem estado de publicação mutável. |
| `catalogo_ops.silver_reviews` | UUID; `review_key` UNIQUE; FK candidate; sequência monotônica por candidato; FK `previous_review_id` do mesmo candidato, quando houver; ação `defer`, `reject`, `approve_fields`, `correct_fields` ou `resolve_conflict`; hash/versão da proposta; snapshot de identidade e suas evidências; FK subject nullable; motivo; `actor=session_user` do banco; timestamp do banco; request JSONB imutável. UNIQUE `(candidate_id, sequence)`. |
| `catalogo_ops.silver_review_fields` | FK review; chave do campo original; decisão `defer`, `reject`, `approve`, `correct` ou `resolve_conflict`; motivo; campo de domínio; estado pretendido; FK contexto/evidência/observação quando criados; snapshot de evidência por atributo do contexto; observações comparadas/resolvidas explicitamente referenciadas. UNIQUE `(review_id, source_field_key)` e UNIQUE parcial `observation_id` não nulo. Imutável. |

Usar FKs `ON DELETE RESTRICT`, checks de tipos/tamanho, hash hexadecimal, motivos não vazios, sequência e combinações de ação/colunas. Criar índices das FKs e `(candidate_id, sequence DESC)` para a cabeça de revisão; não criar GIN indiscriminado sobre payloads grandes. Locator e payload devem concordar. Links múltiplos de evidência/conflito podem ser JSONB/arrays limitados **desde que a função SQL verifique cada referência, subject/campo/contexto e pertencimento à revisão**; se isso não ficar simples, usar uma tabela de links com FKs, sem mudar o comportamento contratado.

A representação deve reconstruir a saída integral do adaptador na ordem original dos candidatos. Conservar a posição da linha no lote (`ordinal` único por batch) se ela não puder ser recuperada sem ambiguidade. Uma chave repetida dentro do mesmo resultado rejeita o lote inteiro. Todos os hashes são calculados com `canonicalJson`, arrays em ordem; UUIDs e timestamps do banco não entram no hash da saída.

Os quatro objetos são privados, com RLS habilitada e append-only. Estado consultável é derivado da última decisão e das pendências por campo: `pending_review`, `deferred`, `rejected`, `partially_reviewed`, `reviewed`. Um lote persistido não vira “aprovado”; o estado literal do payload permanece `pending_review` como registro da extração. `reviewed` significa que houve decisões, não publicação ou elegibilidade para cálculo.

## Idempotência, concorrência e reprocessamento

`batch_key = SHA256(canonicalJson({stagingContractVersion, extractionArtifactId, extractionArtifactSha256, canonicalResultSha256, adapterDescriptor, layoutDescriptorSha256}))`. O descriptor inclui nome/versão e contrato confiável completo necessário à adaptação. Mudança de revisão humana não altera a chave do lote; mudança de código/regra relevante exige versão/descriptor novo. Não usar edição, nome de arquivo, marca/modelo ou run como identidade de candidato.

Persistência é uma transação por extração: valida lease/run/fonte, serializa pela chave do lote, insere lote e todas as linhas, confere contagens/hashes, revalida lease e conclui. Uma falha produz zero lote parcial visível. Concorrência da mesma chave retorna o lote existente **após comparar integralmente os metadados/hashes**; `ON CONFLICT DO NOTHING` sozinho não autoriza sucesso. Mesma chave com conteúdo diferente é `CANDIDATE_CONFLICT`.

A conclusão de task pode seguir o finalizador existente. Se houver crash após commit do lote e antes do sucesso da task, a nova tentativa verifica e reutiliza o lote. Seu resultado inclui `batchId/reused`; runs/tentativas continuam auditáveis sem duplicar candidatos. Run `normalize` só termina semanticamente a persistência, não a revisão; o status mostra contagens pendentes separadamente. Uma tarefa de staging não espera decisões humanas com lease aberto.

Reprocessar com o mesmo descriptor reutiliza. Novo descriptor cria outro lote e outras ocorrências; não copia review, subject ou decisão para o lote novo. Comparação de versões é sugestão de revisão. Linhas de fontes/artefatos diferentes continuam distintas mesmo com valores/nome iguais. Nenhuma deduplicação canônica por similaridade.

Locks têm prazo explícito (`lock_timeout` até 10 s, `statement_timeout` até 60 s na transação; reduzir se necessário). Revalidar lease com `clock_timestamp()` após espera. Uma conexão por transação, sem pedir outra conexão mantendo a primeira. Reutilizar a ordem de locks de task/attempt/run/fonte da persistência aprovada; em revisão, candidato e subjects são bloqueados em ordem determinística. Não fazer rede, parser, leitura de Storage ou espera humana segurando transação SQL.

## Revisão de identidade — o que pode e não pode resolver

Persistir uma linha nunca cria subject/vehicle. O reviewer pode rejeitar/adiar sem subject; pode registrar evidência parcial de identidade sem resolver a associação. Sugestões textuais ou `pilotRoute` são apenas ajuda à seleção, nunca prova.

Para promover qualquer observação deste incremento, a decisão deve escolher um vehicle existente ou criar explicitamente um novo UUID com identidade evidenciada. A proposta inclui snapshot dos atributos, IDs de evidência por atributo não nulo, referência ao candidato e justificativa da associação. O banco valida referências e igualdade do snapshot; o host de revisão confere o conteúdo dos localizadores com os bytes íntegros. SQL não prova o significado de um texto; a decisão semântica continua responsabilidade do reviewer autorizado.

Identidade suficiente significa distinguir a combinação em revisão: marca/modelo/versão ou designação equivalente evidenciada, motor e transmissão quando distinguem versões, mercado e ano-modelo quando necessários à associação. Não exigir geração ou ano de fabricação para todos os casos; desconhecidos permanecem null e documentados. **Não declarar resolvida uma associação a uma versão/ano-modelo do piloto se o ano-modelo não está demonstrado.** Uma identidade parcial conhecida não permite vincular medições a qualquer ano compatível com o nome.

Os PDFs atuais demonstram ocorrências e rótulos, mas não fornecem ano-modelo. Edição 2013/2026 não serve como ano-modelo; rótulos elétrico/híbrido/plug-in não demonstram BEV/HEV/PHEV/MHEV. A política inicial exige ano-modelo evidenciado para a associação ao veículo do piloto: os candidatos reais devem poder ficar `deferred` por `IDENTITY_EVIDENCE_REQUIRED`. O teste sintético separado deve provar resolução e promoção; não fabricar uma confirmação real para fechar o gate técnico.

Um vehicle legado pendente pode ser escolhido, preservando UUID e mapa `(origin, legacy_id)`, mas o snapshot legado não confirma atributos. É preciso evidência técnica externa ao legado. `cars:1` e `combustion_vehicles:1` permanecem diferentes. Identidades resolvidas existentes podem ser reutilizadas com snapshot e evidência explícitos; a migration não reescreve retrospectivamente seus registros.

Neste incremento, a função de revisão pode preencher identidade ainda pendente e criar família/vehicle explicitamente; não renomeia nem reaproveita identidade já resolvida para outra combinação. Correção de identidade resolvida ou remapeamento de candidato já promovido deve ser recusado com diagnóstico específico e preservar histórico; é operação futura evidenciada, distinta de corrigir valor no mesmo subject. Não usar UPDATE silencioso como atalho.

## Normalização inicial e evidência

Mapeamento inicial do PDF2013, versionado em configuração de código confiável:

| Campo da linha | Campo silver | Unidade | Combustível | Cenário |
|---|---|---|---|---|
| `ethanolCity` | `fuel_consumption` | `km/l` | `ethanol` | `city` |
| `ethanolHighway` | `fuel_consumption` | `km/l` | `ethanol` | `highway` |
| `gasolineCity` | `fuel_consumption` | `km/l` | `gasoline` | `city` |
| `gasolineHighway` | `fuel_consumption` | `km/l` | `gasoline` | `highway` |

Cada valor é mantido como string decimal exata; a vírgula já foi tratada pelo adaptador. `original_value` conserva texto/estado lexical e referências; `normalized_value` conserva o decimal sem arredondamento binário. A aprovação nunca aceita campo genérico arbitrário, decimal novo digitado para “corrigir plausibilidade” ou mapeamento diferente do descriptor versionado. Correção de leitura requer proposta nova com evidência explícita; valor incompatível com os itens do bruto não pode passar pelo caminho normal de aprovação.

Unidade, combustível, cenário, modo, ciclo, protocolo e composição de referência são atributos separados. Derivar contexto somente das evidências do adaptador ou de complemento técnico explicitamente revisado. `testProtocolLabel=NBR7024` não preenche `cycle=PBE`, WLTP, EPA ou NEDC. Ciclo desconhecido permanece null. A confirmação factual de uma medição com contexto incompleto não a torna comparável ou calculável. Neste incremento não há flag que habilite cálculo em app.

`silver.contexts.qualifiers` preserva protocolo, fuelGroup, applicabilityLabel, referenceFuelLabel, edição documental e demais qualificadores sem misturá-los com ano-modelo. Evidências por atributo ficam no review-field, associadas ao contexto imutável. Cada `bronze.evidence` aponta ao artefato de extração e a JSON paths efetivamente existentes (`result.pages[…].items[…]`), ou ao trecho técnico complementar armazenado e autorizado. Uma evidência principal pode representar o conjunto ordenado de itens do campo; não usar “página inteira” como substituto genérico da localização exata. Resolver todos os localizadores de valor/cabeçalho/notas antes de aprovar. Não criar evidência de valor a partir de `expectedPosition` de campo ausente.

Não ampliar a unicidade global de `bronze.evidence`, pois duplicatas anteriores podem existir. Sob lock de candidato, reutilizar a evidência já ligada ao mesmo campo/revisão; correções ficam ligadas à evidência correspondente. O hash do candidato/lote fixa o conteúdo que o localizador está descrevendo.

| Leitura / decisão | Resultado permitido |
|---|---|
| `parsed`, sem impedimento, identidade suficiente e revisão explícita | `confirmed` somente no campo selecionado |
| `absent_text` / `empty_text` | Continua pendente; `missing` exige decisão sobre ausência no escopo documental, com evidência de cabeçalho/posição e valor normalizado null |
| Marcador sem legenda | `defer`; não virar zero, missing ou not_applicable automaticamente |
| Texto inválido / unidade contaminada | `invalid` apenas por revisão, preservando original; não confirmar |
| Zero de consumo | Conservado, com diagnóstico; não confirmar consumo utilizável nem dividir por zero |
| Não aplicável | Só com regra/evidência de aplicabilidade explícita, normalizado null |

Observações de ausência/invalidade também exigem subject resolvido no novo fluxo; sem associação suficiente, o lugar correto é staging. Campos não implementados pela política de normalização ficam `defer`, inclusive MJ/km, km/le, energia, autonomia, emissões e classificações. Nenhuma conversão nova, soma de motores ou expansão de subtipo entra neste incremento.

## Parcial, contexto comparável e conflito

Não há um valor silver ativo que o ingest possa sobrescrever. Reexecução parcial, campo ausente, rejeição ou mudança de descriptor não apaga observação, revisão, contexto, evidência ou confirmação anterior. Omitir um campo da decisão significa mantê-lo pendente, nunca removê-lo.

Sob lock do subject/campo, a função compara contextos por seus atributos semânticos e qualificadores relevantes, não apenas `context_id`. Contextos plenamente conhecidos e idênticos podem reutilizar o mesmo ID; evidência de origem permanece no review-field. Contextos com dimensão necessária desconhecida não são fundidos por `NULL = NULL`, string sentinela ou igualdade de JSON: criar contexto restrito à ocorrência/campo e manter não comparável. Uma proposta não pode escolher um contexto existente apenas pelo UUID para escapar dessa regra.

Quando há duas medições comparáveis e valores diferentes, a nova observação é `conflicting`, ligada às observações comparadas no registro de revisão. A anterior continua `confirmed` como afirmação histórica, mas a consulta privada deve indicar **conflito não resolvido** para aquele subject/campo/contexto; não selecionar “última confirmação” como verdade corrente. Valores iguais em fontes distintas conservam observações/evidências distintas, sem conflito. Não aplicar tolerância numérica não documentada.

`resolve_conflict` exige decisão evidenciada sobre o conjunto exato de observações em conflito, snapshot da cabeça e valor escolhido. A função cria a nova observação/registro de resolução append-only e verifica que nenhum concorrente acrescentou observação comparável desde a proposta. A consulta deriva a resolução pelos links, sem alterar os estados históricos. `correct_fields` exige `supersedes_id`, motivo e mesmo subject/campo/contexto, respeitando a FK existente; não usa correção para esconder perda de dado. Mudança real de contexto é nova observação, não correção transversal.

O módulo de consulta de revisão retorna observações, pendências e conflitos explícitos, sem pretender ser a política de publicação da etapa 5. Gold/ativo/API/UI permanecem fora desta entrega.

## Fronteira de autorização e transação de revisão

Expor duas entradas SQL privadas de escrita: persistência de lote para ingest e decisão de revisão para reviewer. Podem ser funções `SECURITY DEFINER` em `catalogo_ops`, com `search_path=''`, referências qualificadas, owner administrativo confiável e nenhuma SQL dinâmica baseada no input. Revogar explicitamente EXECUTE de PUBLIC/anon/authenticated/service_role e papéis sem necessidade; não depender apenas de defaults por schema.

- Ingest lê staging e escreve lotes/candidatos somente pela função limitada. Não recebe INSERT direto nos novos objetos nem nas tabelas de revisão; não executa revisão.
- **Revogar INSERT direto de `silver.observations` de ingest e reviewer**, e substituir a política permissiva ALL por leitura; novas observações só pela função de revisão. RLS também deve negar INSERT com grant temporário, para comprovar defesa adicional. Preservar leitura e registros existentes.
- Em famílias/veículos/identificadores externos, substituir permissões RLS genéricas por leitura e INSERT restrito a `resolution_state='pending'`. Manter o INSERT pendente necessário ao baseline. Não permitir INSERT `resolved` direto por ingest ou reviewer.
- Revogar UPDATE direto de famílias/veículos/gerações/identificadores externos do reviewer e retirar políticas de UPDATE; a função de revisão só resolve a identidade pendente devidamente evidenciada. Gerações e IDs externos podem permanecer pendentes; não inventar resolução desses recursos para este incremento. Subjects e mapa legado mantêm sua função original.
- API, publisher, anon e authenticated não recebem acesso a candidatos/revisões. As permissões de gold não são ampliadas. Ingest não altera retenção/termos. Testar privilégios reais após `RESET ROLE`; não usar conexão administrativa como fallback operacional.

`review_key` é chave de idempotência do request: mesma chave e mesmo request canônico retorna os mesmos IDs, mesmo após perda da resposta. Mesma chave com conteúdo diferente rejeita. Comparar idempotência antes de rejeitar uma cabeça antiga da mesma decisão já aplicada. Chave nova exige `expectedPreviousReviewId` (null na primeira), hash do candidato, versão da política, snapshot da identidade e das observações comparadas.

A função bloqueia candidato/subjects/contexto de comparação, confirma cabeça e permissões, valida fonte/evidências/referências, registra revisão, resolve identidade se autorizada, cria contextos/evidências/observações e vínculos, e faz commit conjunto. Qualquer campo aprovado inválido aborta **a decisão inteira**, sem revisão de sucesso ou observação parcial. Campos deliberadamente `defer` podem coexistir com aprovados numa decisão parcial explícita. Actor e timestamps nunca são aceitos do arquivo da proposta. Motivo livre não autoriza contornar checks.

Host trusted: os logins locais, descritor de código e verificador de evidência são parte da fronteira existente. O banco protege papéis, estrutura, vínculos e transação; não é um verificador criptográfico autônomo de conteúdo do Storage contra um administrador/host comprometido. Reviewer é a autoridade semântica; ingest não é. Não afirmar garantia superior à provada.

## CLI e execução local

Comandos novos propostos em `scripts/catalogo-local.mjs`, com `--help`/validação e dispatch explícito de papel:

| Comando | Papel / efeito |
|---|---|
| `candidates-enqueue <extractionArtifactId> <runKey>` | ingest; cria run `normalize` e task de staging com payload estrito |
| `candidates <runId> [limit]` | ingest; processa tasks serialmente, valida/reutiliza lote; sem parser ou aquisição |
| `candidates-list <batchId>` | leitura privada, paginada/limitada, IDs/estados/diagnósticos resumidos |
| `candidate-show <candidateId>` | leitura de uma linha com campos, localização, último review e pendências |
| `review-check <proposal.json>` | reviewer; somente valida proposta, reconstitui evidência e mostra diff/impedimentos, sem escrita |
| `review-apply <proposal.json>` | reviewer; decisão transacional explícita, idem request; não publica |

`review-check` não concede autorização para execução posterior sem revalidação. O operador/reviewer prepara decisão concreta por candidato; não há `--approve-all`, fallback para admin, campo actor arbitrário, override de hashes, source terms ou bypass de pendência. `review-apply` não exige confirmação interativa adicional se a decisão concreta já foi autorizada; a separação está no papel e na proposta revisada. No piloto, propostas e resultados reais ficam em `.catalogo-local/` ignorado, com evidências resumidas versionáveis.

Não carregar `.env` remoto/legado. Reusar guards de loopback e portas DB15422/API15421 e arquivo separado de papéis; nenhum segredo em argumentos/logs. Saída do console: IDs, contagens, hashes e códigos limitados; payload integral só em inspeção local explícita. `status` mantém status administrativo e agregado atuais e não converte pendência semântica em falha de execução técnica. Códigos identificáveis: integridade/procedência/layout não suportado, fonte não autorizada, identidade pendente, proposta obsoleta, conflito idempotente, revisão não autorizada, contexto incompatível e lease expirado.

## O que entra depois sem bloquear este incremento

- PDF2026: os 968 candidatos e discrepância com 976 continuam válidos como staging, mas o bruto ainda é cache. Exige primeiro registrar extração bronze íntegra, pelo caminho aprovado ou importação de cache especificamente validada; não introduzir um bypass de importação escondido na CLI de candidatos. Não repetir parser só para esta entrega PDF2013. Normalização dos campos adicionais é ampliação posterior da mesma política, com testes próprios.
- XLSX: 3.799 candidatos permanecem derivados locais sem pai oficial. Recusar persistência operacional com diagnóstico específico enquanto não existir contrato de depósito/procedência compatível. Futuro depósito pode distinguir original do **arquivo recebido localmente** de original oficial, mas deve registrar essa distinção e a conversão incompleta; este contrato não cria essa estrutura nem autoriza reclassificar `derived` como `original` para satisfazer check. Nunca vincular XLSX aos PDFs por ano/rótulo/similaridade.
- Fabricantes: restrições e pendências já documentadas continuam. Não obter autorização fictícia, copiar documentos novos nem pesquisar genericamente para forçar associação. Ausência de evidência de identidade suficiente é impedimento de dados, não motivo para elevar automaticamente High a XHigh.
- Gold, seleção/publicação, exposição API, elegibilidade e interfaces pertencem às etapas seguintes. Confirmar observação silver não habilita cálculo nem publica documento.

## Arquivos e sequência de implementação

1. Migration posterior em `we-electric-data/supabase/migrations/`, gerada pela CLI. Quatro objetos, funções, grants/RLS/índices/triggers; checks ligados à política initial. Aplicar somente ao destino de teste até o gate.
2. `src/catalogo/candidates/contract.js`, `persist.js`, `review.js` e testes: identidade canônica de processamento, schema da proposta, normalização e leitura de evidência. `src/catalogo/candidateRepository.js` e `silverReviewRepository.js`: transações/consultas com pool do papel correto. Nomes podem ser consolidados se os módulos ficarem pequenos; sem colocar revisão no parser.
3. Extensão limitada de `runtime.js`, `scripts/catalogo-local.mjs` e respectivos testes. Reusar `localRoles.js` e `operations.js`; alterar estes somente se necessário ao dispatch/conclusão, preservando os contratos aprovados.
4. `scripts/verify-catalogo-silver.mjs`: integração descartável SQL/Storage e evidência real offline. Regressões de schema/legacy, aquisição/extração/status/logins quando afetadas. Documentar execução e revisões em `docs/catalogo/etapa4-silver.md`, revisão de código e segurança; atualizar retomada/matriz somente com resultados reais.

## Aceite verificável do incremento

| Cenário | Evidência obrigatória |
|---|---|
| Banco vazio | Todas as migrations em destino descartável; tabelas/índices/FKs/checks/RLS/grants e funções reais; zero objeto público novo |
| Upgrade com legado | Aplicar quatro migrations antigas, inserir fixtures com usuários/perfis e IDs colidentes, depois nova migration; hashes/contagens/IDs/snapshots/gold anteriores inalterados; baseline ainda funciona e é idempotente |
| Fronteira antiga reproduzida | Mostrar INSERT resolved/confirmed permitido por ingest antes, rejeitado depois; não apenas mocks ou alteração de expectativa. Reviewer também não contorna a nova auditoria com DML direto |
| Papéis reais | Conexões ingest/reviewer dedicadas; negação SQLSTATE42501 de revisão por ingest, escrita direta, leitura por anon/authenticated/API/publisher; RLS ainda bloqueia com grants temporários; RESET ROLE não eleva |
| PDF2013 real | Ler filho bronze existente e Storage íntegro; 448 candidatos, reconciliação/saída igual ao adaptador aprovado; todos os localizadores resolvem; zero subject/observation criado pelo staging |
| Limite de dados real | Inspecionar ao menos Uno 2/4 portas e outro candidato; proposta de deferência privada mostra ausência de ano-modelo/identidade suficiente; decisão real somente se explicitamente preparada pelo reviewer. Não simular identidade real nem contar fixtures no piloto |
| Promoção sintética | Documento e evidência técnica sintéticos, identidade distinguível, revisão autorizada de combustível/cenário/contexto; uma observação por campo aprovado, links íntegros e actor real; gold intacto |
| Idempotência/concurrency | Duas tasks/runs e dois workers mesma chave geram um lote; crash antes/entre/depois commit; perda de resposta da revisão repete mesmos IDs; chaves iguais com bytes/request diferente falham; proposals concorrentes rejeitam cabeça obsoleta |
| Integridade/entrada hostil | Artefato inexistente, filho/pai/fonte/hash/tamanho adulterado, layout/config arbitrária, raw hash confundido com envelope, locator inválido ou apontando outra linha, duplicate candidate key, limite excedido e schema não estrito: zero persistência/promoção parcial |
| Autoridade de fonte/lease | Retenção revogada/termos alterados durante preparo e espera, run cancelado, lease expirado e timeout de lock: falha segura; lote commitado pode ser retomado sem duplicar; pool limitado não esgota por transação aninhada |
| Estados/semântica | Zero, missing/empty/marker/invalid separados; gasolina/etanol/cenários não misturados; km/le→km/kWh, MJ/km elétrico inferido, ano de edição→ano-modelo, híbrido→HEV/MHEV e contexto nulo fundido são recusados |
| Preservação e conflito | Confirmar; reprocessar parcial sem tocar a confirmação; adicionar valor comparável distinto e mostrar conflito; resolver explicitamente com nova observação; correção com motivo mantém cadeia; contexto/subject errado rejeitado |
| Falha de revisão | Após inserir revisão ou primeira observação, injetar falha e provar rollback total; mudar candidato/hash/policy/snapshot/identidade entre check/apply rejeita; campos deferred não recebem observação |
| Reprocesso e expansão | Mesmo descriptor reutiliza; novo gera lote sem copiar decisões; PDF2026 sócache e XLSX semparent são bloqueados com motivo; HTML não é pré-requisito; zero rede externa/paga/parser/build nesta prova |

Verificadores existentes de schema criam parte das fixtures com papel administrativo; isso prova constraints, **não** a nova autorização. Preservar os casos válidos de FK/append-only/gold e acrescentar testes operacionais com os papéis reais. Ajustar setup da fixture, quando necessário, de forma explícita e justificada pela nova política; não remover um teste negativo para obter PASS. A permissão de baseline pending não pode virar autorização para confirmed.

Gate de implementação: unitários focados e integração acima, Harness full pelo coordenador (HIGH), reviews independentes de código e segurança, no máximo três ciclos de correção conforme Orchestrator. Registrar contagens, timestamps, hashes, banco/roles temporários limpos, histórico do principal e zero chamadas externas/pagas. O full não substitui integração SQL/Storage. Sem mudança de código nesta análise, não repetir builds ou suítes para produzir falsa evidência de implementação.

## Consulta primária e limite desta análise

Regras de função e privilégio conferidas em [Supabase Database functions](https://supabase.com/docs/guides/database/functions) e comportamento de RLS em [PostgreSQL17](https://www.postgresql.org/docs/17/ddl-rowsecurity.html). O `SECURITY DEFINER` exige controle explícito de execução; owner pode contornar RLS, portanto validações internas continuam obrigatórias. Políticas permissivas combinam por OR: é necessário remover/substituir a antiga ALL, não acrescentar uma INSERT restrita esperando que prevaleça.

[Changelog Supabase](https://supabase.com/changelog) consultado em 06/11/2026; endpoint `.md` não foi legível pela ferramenta (`Unsupported content-type`), usado HTML oficial. A mudança anunciada da CLI3 não autoriza atualização: o repositório fixa CLI2.75.0, e nenhum comportamento novo da CLI3 é assumido aqui. Firecrawl pago permaneceu suspenso; a consulta foi pela ferramenta web pública. Nenhuma nova pesquisa de fontes fabricantes.

Decisões de engenharia estão fechadas para implementação delimitada em High. Pendência específica de dados: os PDFs disponíveis não demonstram ano-modelo da associação canônica exigida pelo piloto; o gate técnico pode comprovar staging real e promoção sintética, mas não declarar veículos reais confirmados nem piloto entregue. Este documento não é evidência de migration aplicada, testes novos PASS ou revisão independente já concluída.
