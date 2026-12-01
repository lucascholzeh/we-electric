# Etapa 4 — ficha Chevrolet preservada → candidatos e revisão silver

Contrato fechado em 17/11/2026 para implementação HIGH. Não comprova implementação, migration aplicada, revisão de código nem novos testes do fluxo silver. A aquisição e extração anteriores já passaram seus gates e não serão repetidas. A autorização de uso está registrada em [autorizacao-fichas-usuario-20261117.md](autorizacao-fichas-usuario-20261117.md); não há nova pendência de confirmação do usuário.

## Resultado e limites

Entregar dois candidatos privados duráveis derivados do filho bronze real, inspeção pela CLI atual, proposta/decisão de deferência auditável e caminho numérico comprovado em ambiente descartável. Não criar veículos reais enquanto não existir evidência conjunta suficiente de versão, ano-modelo e mercado. Nenhum gold, API, frontend, cálculo, aquisição adicional ou nova execução paga integra este incremento.

Alternativas examinadas: adaptar como INMETRO falsificaria o contrato e seus contextos; criar um framework universal ou tabelas técnicas por marca ampliaria o escopo sem necessidade. Adotar **um adaptador fabricante puro, um descritor fechado desta ficha e uma política própria**, reutilizando as tabelas e comandos existentes. Textos e casos condicionais ficam preservados e revisáveis por defer/reject, sem construir promoção textual desnecessária agora.

## Evidência material e fingerprints

O original foi preservado antes desta análise. Base local privada: `.catalogo-local/manufacturer-first-sheet/{original.pdf,extract-envelope.json,verification.json}`. Verificação registrada em `2026-11-17T14:06:12.070Z`; leitura desta análise usou os itens, índices e transforms do envelope, não cache web. Não foi feita renderização visual independente.

| Elemento | Valor |
|---|---|
| Fonte | `aa09de08-90c7-4607-ae52-800e50f085c8`, `source_key=chevrolet`, `kind=manufacturer` |
| Original | `16916664-27a9-4229-83f5-f1c7e59caa46`, PDF, 66.522 bytes |
| SHA original | `45128932473ebf1f4d8c232426fd0eae01727f3ce4c33ab9b144c3b2522d3a17` |
| Filho | `e8c15022-b764-4644-b792-ee7f67f15d8e`, envelope JSON, 86.908 bytes |
| SHA bytes do filho | `99a4a84196f413be1274702c9eb11f5e67970dcbd4f92c14917ea40926f32f00` |
| SHA `canonicalJson(result)` | `c8b901a8fd3c2572f1f085ea207076ad8ded3b2979f6c02386eefd1add15deb8` |
| Páginas / itens | 6 / 532; contagens por página `127,99,41,127,103,35`; view `[0,0,612,792]` |
| Descritor | [fixtures/chevrolet-trailblazer-2013-layout.json](fixtures/chevrolet-trailblazer-2013-layout.json) |
| SHA canônico do descritor | `ededb7313f999916ee77f8347c991f7bd7230e5cb4a64457df7c63206160c7e6` |

O descritor contém fingerprints canônicos de cada página, âncoras com transforms, referências exatas de cabeçalho/valor/contexto, texto esperado, regras lexicais e valores esperados para conferência. Nenhum hash da serialização indentada substitui o hash canônico. `extractionSha256` é o hash do envelope preservado, distinto de `canonicalResultSha256` e do hash do original. O status `implementation_contract` significa contrato de entrada, não teste aprovado.

Principal informado pela operação: dez migrations instaladas, 22 artefatos/objetos, 5.215 candidatos, zero vehicles/observations/gold/revisions. Firecrawl continua com 1 crédito reconciliado, 999 do teto restantes; este incremento usou zero chamadas pagas. O verificador futuro deve obter baseline próprio, não assumir essas contagens como prova nova.

## Dois blocos, sem associação canônica automática

`pN/iM` indica página numerada desde 1 e índice de item desde 0. Cada bloco tem três páginas e ID de ocorrência definido no descritor:

- `chevrolet-trailblazer-2013:2.8-ctdi:ltz`: p1–3, âncora p1/i6; modelo p1/i12 `Chevrolet Trailblazer LTZ`, motor p1/i30 `Chevrolet 2.8 Turbodiesel CTDI`, transmissão p1/i92 `GR6 - Automática de 6 velocidades, com opção de troca sequencial`, combustível recomendado p1/i74 `Diesel`.
- `chevrolet-trailblazer-2013:3.6-v6:ltz`: p4–6, âncora p4/i6; modelo p4/i12, motor p4/i30 `Chevrolet 3.6 VVT`, transmissão p4/i92 `6L50 - Automática de 6 velocidades, com opção de troca sequencial`, combustível recomendado p4/i74 `Gasolina`.

São **60 e 59 campos**, respectivamente. `brandLabel`, `modelLabel`, `versionLabel` são capturas literais do texto de modelo, sem busca aproximada. O texto composto original permanece em `documentModelLabel`. `engineLabel` e `transmissionLabel` conservam sua forma integral. A fabricação em São José dos Campos é localização de fabricação, não evidência de mercado de venda.

`2013` está nos títulos/rodapés. Não existe rótulo explícito de ano-modelo nesta ficha: `modelYear`, `canonicalIdentity`, `canonicalPropulsion`, `subjectId` permanecem null; `identityStatus/publicationStatus=pending_review`. O rótulo editorial entra somente em `documentEdition`. Não deduzir ICE/BEV/HEV/PHEV/MHEV de texto de motor para preencher identidade canônica. A identidade para promoção exige evidências separadas por atributo e associação conjunta à mesma versão, motor/transmissão, mercado e ano-modelo. Uma coincidência isolada de ano ou nome não basta. Nesta política, ano-modelo/mercado requerem complemento técnico externo autorizado; o próprio descritor comprova sua ausência. Legado e XLSX em quarentena não servem como complemento.

## Mapa numérico fechado

Adapter `manufacturer-pdf-candidates@1`, contrato `manufacturer-pdf-text-candidates-v1`, layout `chevrolet-trailblazer-2013-6p-v1`, política `manufacturer-technical-pdf-v1`. O JSON é o mapa normativo por campo e bloco. Números normalizados são **strings decimais**, nunca `Number`. Valores abaixo são sentinelas documentais, não observações silver já confirmadas.

| Campo / domínio | Unidade | Diesel / V6 | Evidência de valor |
|---|---|---|---|
| `engineDisplacement` / `engine_displacement` | cm3 | 2776 / 3564 | p1,p4/i42 |
| `thermalPower` / `thermal_power` | cv | 180 / 239 | p1,p4/i64 |
| `thermalTorque` / `thermal_torque` | kgfm | condicional, ver abaixo / 33.5 | p1,p4/i70 |
| `engineMaxRpm` / `engine_max_speed` | rpm | 4500 / 7000 | p1,p4/i78 |
| `battery12vVoltage`, `battery12vCapacity` / `battery_12v_voltage`, `battery_12v_capacity` | V, Ah | 12,70 / 12,70 | p1,p4/i82 |
| `alternatorCurrent` / `alternator_current` | A | 140 / 150 | p1,p4/i86 |
| `turningDiameter` / `turning_diameter` | m | 11.80 / 11.80 | p2,p5/i34 |
| `wheelbase` / `wheelbase` | mm | 2845 / 2845 | p2,p5/i60 |
| `length` / `vehicle_length` | mm | 4878 / 4878 | p2,p5/i64 |
| `bodyWidth`, `totalWidth` / `body_width`, `total_width` | mm | 1902,2132 / iguais | p2,p5/i68,72 |
| `height`, `groundClearance` / `vehicle_height`, `ground_clearance` | mm | 1841,232 / iguais | p2,p5/i76,84 |
| `approachAngle`, `departureAngle` / `approach_angle`, `departure_angle` | degree | 32,21 / iguais | p2,p5/i88,92 |
| `kerbWeight` / `kerb_weight` | kg | 2157 / 2087 | p2,p5/i96 |
| `payload` / `payload_capacity` | kg | 593 / 633 | p3/i18, p6/i14 |
| `fuelTankCapacity` / `fuel_tank_capacity` | l | 76 / 76 | p3/i22, p6/i18 |
| `engineOilCapacity` / `engine_oil_capacity` | l | 5.7 / 5.2, com o filtro | p3/i26, p6/i22 |
| `coolantCapacity` / `coolant_capacity` | l | 9.0 / 10.5 | p3/i30, p6/i24 |
| `topSpeed` / `maximum_vehicle_speed` | km/h | 180 / 180 | p3/i36, p6/i30 |
| `acceleration0To100` / `acceleration_0_100` | s | 10.8 / 9.1 | p3/i40, p6/i34 |

São **22 campos promovíveis no diesel e 23 no V6**, 23 domínios distintos. Os dois torques diesel são campos adicionais normalizados `thermalTorqueAt=47.9` e `thermalTorqueMt=44.9`, ambos kgfm, 2000 rpm, mas **defer_only**. A mesma linha p1/i70 declara AT/MT enquanto a variante tem transmissão automática p1/i92. Preservar condições, ambos valores e diagnóstico `DOCUMENT_VARIANT_APPLICABILITY_UNRESOLVED`; não criar terceira versão manual, escolher AT automaticamente nem descartar MT. Isso é limitação explícita de associação, não contradição que exija pesquisa ou elevação automática de risco.

Potência e torque são máximos líquidos do motor térmico, com protocolo literal `ABNT NBR 5484 – ISO 1585` e rotação: potência 3800/6600 rpm, torque 2000/3200 rpm. Não converter cv para kW ou kgfm para Nm, não usar potência do alternador nem somar componentes para potência combinada. Não criar campos de potência elétrica ou combinada, bateria de tração, kWh, autonomia, consumo, emissões ou preço ausentes.

`12V, 70 Ah` demonstra uma bateria de 12 V; sua capacidade não é bateria de tração. O domínio `battery_12v_*` e componente `battery_12v` impedem essa troca. Não inferir química, função específica de partida, capacidade útil ou energia multiplicando V por Ah. `body_width` e `total_width` são diferentes; não acrescentar “com/sem espelhos” porque a ficha não o diz. Não transformar carga em massa máxima por soma.

## Leitura, exceções e cobertura

O adaptador resolve os arrays de referências do descritor; não supõe tabela INMETRO, um valor por item ou cabeçalho na mesma página. Concatenação de valores/header usa `\n` na ordem declarada, sem reordenar geometria. Conferir textos esperados, índices únicos, pageNumber e fingerprints antes de normalizar. O teste do valor esperado confirma o resultado do parser; o adaptador deve executar a regra sobre o texto, não simplesmente copiar `expectedValue`.

- Decimal pt-BR: aceitar apenas a gramática fechada do campo; ponto é agrupador de milhar, vírgula é decimal; remoção de ponto deve exigir agrupamento válido. Preservar precisão lexical: `11,80→11.80`, `9,0→9.0`. Não aceitar expoente, `NaN`, unidade inesperada, separadores malformados ou prefixo parcialmente casado. Os regex do descritor operam sobre os textos exatos aprovados, sempre ancorados; não são um parser geral de documentos futuros.
- `10s8→10.8` e `9s1→9.1` são regra explícita `seconds_infix_s` do campo de aceleração cujo cabeçalho declara segundos. Não aplicar essa transformação fora dele.
- Refrigeração V6: p6/i24 contém **rótulo e valor no mesmo item**; cabeçalho e evidência apontam legitimamente para esse item, e o regex captura somente `10,5`. Não procurar item vazio à direita nem duplicar valor.
- Distribuição de peso diesel: cabeçalho p2/i98 e p3/i6, valor p3/i8; V6 p5/i98,100 e valor i102. Fica texto literal `54/46` ou `53/47`. Não confundir quebra de página com novo candidato.
- Porta-malas `235 a 1.830` fica texto de intervalo; não escolher mínimo/máximo nem inferir bancos rebatidos. Diâmetro/curso, bitolas, freios, rodas, cilindros, válvulas, relações de marcha/compressão e demais descrições também ficam textos preservados neste incremento.

Estados: numérico reconhecido `parsed`; texto preservado `text_preserved`; diagnóstico de associação não apaga valor. Campos esperados ausentes, textos/fingerprints trocados e novo documento rejeitam **o layout inteiro**, sem fabricar missing numérico. A saída mantém páginas, itens não consumidos e classificação de cobertura: union dos refs de valores/cabeçalhos/contextos/diagnósticos/âncoras, brancos, mobiliário de página e itens não classificados, com contagens reconciliadas a 532. Reuso de um item por campos distintos é permitido explicitamente (bateria/potência/torque), sem contá-lo várias vezes no total de cobertura. Arrays do descritor são a autoridade de localizadores; `diagnosticEvidence.variantTransmission` conserva a prova da ambiguidade, sem criar atributo extra no contexto.

## Forma do candidato e contexto

Reutilizar campos estruturais do staging: `id`, `locator`, `fields`, estados pendentes, diagnostics, subject/identidade nulos. Locator fabricante: `{ blockId, pageNumbers, anchor }`; `anchor={pageNumber,itemIndexes}`. Não inventar `brandAnchorItemIndex`. Cada field conserva `text`, `value` (string decimal/textual), `readingState`, `diagnostics`, `header` (array de refs), `evidence` (array de refs), `context`, `contextEvidence` e sua política de promoção. `contextEvidence` é um mapa de arrays de refs; não usar localizadores fornecidos pelo operador no lugar do descritor.

Contexto de revisão numérica: chaves estritas `unit,fuel,scenario,cycle,mode,qualifiers`; quatro dimensões fuel/scenario/cycle/mode ficam null nesta política. Combustível **recomendado** é texto técnico, não combustível de ensaio. Qualifiers estritos: `component,measurement,engineSpeedRpm,protocolLabel,transmissionCondition,capacityCondition,documentEdition`; valores são strings ou null, exatamente como no descritor. `component=thermal` é classificação semântica do motor identificado/combustível recomendado, documentada pelos refs; `maximum_net` corresponde ao cabeçalho líquido máximo. Não passar NBR como ciclo ou criar contexto INMETRO.

Unidade e todo qualifier não nulo exigem evidência exata dos refs indicados. `documentEdition=2013` usa título da própria variante; não copiar a coluna `original.edition="Trailblazer 2013"` como se fosse o mesmo valor. Campos desconhecidos não ganham evidência fictícia. Nesta v1 não aceitar complemento que altere contexto técnico; complementos de identidade são separados.

## Persistência e revisão

`prepareCandidateBatch` valida original/filho, bytes, tamanho, envelope canônico e extrator aprovado existentes antes de selecionar o adaptador fechado pelo tipo/fonte/hash/IDs. Preservar o caminho INMETRO/XLSX integralmente. Descritor não vem da task/proposta/URL nem de um nome de módulo do usuário. A identidade de lote usa `candidateIdentity` existente com descritor fabricante completo; inserir original ID/fingerprint através do descritor, sem alterar contrato/hash antigos. Leitura de Storage e adaptação ficam fora da transação SQL.

Não criar tabela ou colunas técnicas: `silver.observations.field`, `original_value/normalized_value` JSONB, `silver.contexts.qualifiers` e os textos de `silver.vehicles` já suportam a estrutura necessária. `candidate_batches`, `candidates`, `silver_reviews`, `silver_review_fields` permanecem privados e append-only. A nova migration, a décima primeira, deve ser criada pela CLI local fixada mediante helper existente; jamais editar uma das dez instaladas.

No SQL, acrescentar ramo fabricante aos dispatchers **atuais** `persist_candidate_batch` e `apply_silver_review`, verificando a linha real de fonte/artefato/lote. Não criar cadeia de renomes/wrappers de dispatch. Os handlers PDF v1 existentes e o ramo XLSX mantêm suas semânticas; um helper fabricante privado de persistência/revisão pode conter o trabalho efetivo, sem EXPOR EXECUTE aos papéis operacionais. Mapa SQL fechado deriva do mesmo JSON revisado e valida descriptor/hash, fonte `manufacturer/chevrolet`, original/filho, policy/layout, campos, unidades e qualificadores. Rejeitar fabricante apresentado como INMETRO e vice-versa; declarar policy no request não escolhe livremente o handler. Incluir policy nova e os 23 domínios no CHECK privado de reviews/fields.

Os UUIDs do descritor são registro da evidência preservada, não dependências literais da instalação SQL. A migration não insere dados do principal, não contém CHECK de UUID de fonte/artefato específico nem exige essas linhas para instalar. Resolver os vínculos pelas linhas efetivas e pelo descritor validado, conferir cadeia/hash/tipo/source_key; o mapa SQL semântico pode incorporar campos/fingerprints e hash aprovado, sem hardcodificar UUIDs do principal. Transferência da evidência com UUIDs preservados reutiliza o manifesto. Fixtures descartáveis podem usar esses mesmos UUIDs controlados; não substituem IDs na fonte real nem relaxam o hash do descritor.

Persistência: validar canonicidade dos textos recebidos, hashes do lote/saída/candidatos, contagem exatamente 2 e 60/59 campos, identidade pendente; lock da fonte, lease, advisory lock do batch, revalidar lease após espera. Mesma chave só reutiliza após igualdade integral de identidade/report/linhas; falha aborta o lote todo. Manter locks de 10 s, statements até 60 s, uma conexão/transação e finalização/recovery existente.

Política nova admite `defer`, `reject`, `approve_fields`, `correct_fields`; **não habilita `resolve_conflict` nesta v1**. Defer/reject têm identity null e só campos existentes, até 64 decisões, reason obrigatório, request até 1 MiB. Textos e dois torques diesel aceitam apenas defer/reject. Approved/corrected numérico exige estado confirmed, decimal >0, sem diagnóstico do campo e unidade/contexto exatos; missing/invalid/not_applicable ficam fora da promoção desta v1 porque nenhum campo real exigiu esse caminho. Zero/negativo/marcador pode continuar preservado em evidência, mas não vira confirmed/missing automaticamente. `approve` exige igualdade lexical com `value` extraído; `correct` exige evidência técnica externa exata, supersedes, motivo e mesmo subject/domínio/contexto. Nenhuma correção contorna bloqueio de torque ou vira conversão de unidade.

Revisão real preparada: uma proposta `defer` por candidato, campos todos defer, reason identifica ausência de ano-modelo e mercado e, no diesel, condição de torque. `review-check` é read-only. `review-apply` é explícito pelo reviewer, sem prompt adicional quando já autorizado. Não criar subject/vehicle/observation na deferência. CLI mostra layout, política, contagens, pendências e sugestões de evidências; não oferece política INMETRO ao fabricante.

Para promoção sintética, preservar snapshot de identidade, prova por atributo e autoridade semântica do reviewer; não afrouxar identidade real para fechar gate. SQL valida vínculo/referências e shape; host resolve bytes/localizadores e conteúdo técnico. Identidade textual do próprio candidato aceita capturas brand/model/version verificadas pelo descritor, não igualdade ingênua de `LTZ` com o item inteiro. Ano-modelo e mercado do complemento precisam provar a associação à variante, não apenas conter tokens. Não declarar SQL um verificador semântico autônomo de PDFs.

Contextos são deliberadamente incompletos e não comparáveis automaticamente entre candidatos/fontes. Persistir qualificadores internos `_candidateId` e `_sourceFieldKey`; `comparedObservationIds=[]` nas primeiras aprovações. Aprovação repetida do mesmo campo/contexto já confirmado deve retornar erro de revisão duplicada e exigir correção explícita, não acrescentar duas confirmações concorrentes. Correção reutiliza contexto e predecessor exatos. Conflitos entre fontes aguardam política posterior, sem alterar capacidades de conflito já aprovadas do INMETRO.

Idempotência do review antes de stale-head: mesma reviewKey/request retorna mesmos IDs; conteúdo distinto rejeita. Lock por candidato e subjects em ordem determinística, comparar expectedPreviousReviewId/snapshots, lock de todas as fontes de evidência, validar retenção/termos vigentes, criar evidência/contexto/identidade/observação/review numa única transação. Qualquer campo inválido reverte tudo. Actor=session_user e timestamps do banco. Revalidar entre check/apply. Sem INSERT direto em observations, UPDATE de identidade resolvida, fallback admin ou novos privilégios públicos. Revogar EXECUTE de PUBLIC/anon/authenticated/service_role/API/publisher e papéis sem necessidade em todo helper novo; apenas entradas existentes mantêm ingest/reviewer.

## Arquivos e ordem para implementação

1. Novo `we-electric-data/src/catalogo/extraction/manufacturerPdf.js` e `.test.js`: adaptador puro específico do descritor. Não alterar parser/container, não repetir extração. O JSON normativo já está em `docs/catalogo/fixtures/`.
2. `src/catalogo/candidates/contract.js`: constantes/policy/schema discriminado, loader com SHA fixado e mapa fabricante; manter políticas antigas byte/semanticamente compatíveis. `persist.js`: seleção explícita após integridade e validação de locators por tipo de adaptador. `review.js`: contexto/evidência fabricante, capturas de identidade e numérico limitado. `runtime.js`: políticas/sugestões corretas no candidate-show.
3. Reusar `candidateRepository.js`, `silverReviewRepository.js`, `scripts/catalogo-local.mjs`, filas e papéis existentes; mudar somente o necessário para o novo resultado/schema. Não criar novos comandos públicos se `candidates-enqueue/candidates/candidate-show/review-check/review-apply` já bastam.
4. Uma migration `catalogo_manufacturer_pdf`, gerada via `scripts/create-local-migration.mjs`; helpers/dispatch/CHECKs privados conforme acima, sem DDL de produto nem migração de dados históricos. Se for necessário gerador para embutir o mapa SQL, um script pequeno que usa este descritor e escreve apenas a migration recém-criada, seguindo proteção do gerador numérico existente.
5. Novo `scripts/verify-catalogo-manufacturer-pdf.mjs`; estender testes existentes em `candidates/candidates.test.js`, `numeric.test.js`, `runtime.test.js` nos pontos de dispatch/regressão. Evidência posterior em `docs/catalogo/etapa4-fabricante-silver.md`; atualizar retomada/matriz somente após resultados reais.

## Aceite HIGH

- Adaptador offline reproduz exatamente duas ocorrências, 60/59 campos e 22/23 campos promovíveis, todas as referências resolvidas, hash canônico estável e cobertura de 532 itens. Sem I/O no adaptador, sem chamadas externas, cache alternativo, truncamento ou linha fabricada.
- Sentinelas: 2.776→2776 e 3.564→3564; cv/kgfm preservados; RPM ligado ao campo correto; ambos torques diesel conservados/defer; 12V/70Ah nunca tração; 140/150A; 2157/2087kg e 593/633kg não trocados; larguras separadas; refrigeração fundida p6/i24; distribuição diesel entre páginas; intervalo porta-malas e textos integrais; 10s8/9s1 explícitos.
- Negativos host+SQL direto: descriptor/hash/página/fonte/IDs adulterados, tipo/source_key incompatível, termos/retention mudados, campo extra ou de outra variante, unidad Nm/kW/kWh, valor arbitrário/zero/negativo/expoente, falso ciclo/protocolo/combustível real, AT ou MT aprovado, regra de promoção enviada pelo cliente, fonte XLSX em complemento, ano2013 do título e fabricação como mercado. Nada produz escrita parcial.
- SQL vazio: aplicar as onze migrations em destino descartável. Upgrade: aplicar as dez, inserir/reusar fixtures históricas incluindo INMETRO/XLSX, aplicar onze; hashes, IDs, requests, replays antigos e permissões iguais. Nenhuma atualização em cascata nem nova exposição pública.
- Papéis reais: ingest persiste somente pela função, não revisa; reviewer não faz DML direto de observações/identidades resolvidas; API/publisher/anon/authenticated/service_role não leem staging; helpers privados sem EXECUTE; RLS continua bloqueando com grants temporários; RESET ROLE não eleva. Inspecionar grants efetivos, não apenas texto SQL.
- Transações/recovery: duas tasks/concorrência geram um lote; lease expira durante lock, cancelamento, timeout, alteração de fonte e falha após primeira linha revertem tudo; crash após commit retoma com reused e mesmos IDs. Review repetido retorna mesmo ID; reviewKey alterado, stale-head, snapshot mudou e falha após primeira observação/evidência geram rollback integral. Não carregar `.env` legado/remoto.
- Fluxo real offline lê original e filho do Storage, verifica integridade, prepara/persiste **dois candidatos** e propostas de defer; aplicação principal somente após gate coordenado. Resultado projetado no principal após staging: 5.217 candidatos, sem alterar 22 artefatos/objetos nem criar veículos/observações/gold. Deferência real, se aplicada, acrescenta apenas reviews/fields.
- Promoção **sintética separada** prova os 45 campos numéricos mapeados, identidade externa explícita, evidências/contextos exatos, ator reviewer, correção e rollback. Usar fixtures de teste identificadas no banco descartável; não adulterar descritor/artefato real nem inserir evidência sintética no principal. A fixture pode construir os mesmos payloads a partir do resultado real e associar complemento sintético apenas no banco descartável; seus resultados não contam como veículos reais. Confirmar que nenhuma observação real foi criada.
- Regressão focada INMETRO2013/2026 e XLSX, Harness full do coordenador, revisão independente de código e segurança do delta. Não repetir gates de download/parser aprovados. Documentar PASS/FAIL, contagens, hashes, limpezas descartáveis e zero chamadas pagas; este contrato por si só não os atesta.

Não há bloqueio de licença ou necessidade de pesquisa adicional para implementar esse recorte. As lacunas de ano-modelo, mercado e aplicação do torque diesel são limites de evidência preservados. Novas fichas, promoção textual, contexto de comparação entre fontes, domínios elétricos/tração e gold só entram quando houver documento e contrato próprios; esta v1 não afirma cobertura deles.
