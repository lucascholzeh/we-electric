# Etapa 4 — expansão numérica dos PDFs INMETRO

2026-11-09. Contrato para implementação delimitada, risco HIGH. Base: [plano](plano-oficial.md), [retomada vigente](retomada.md), [semântica PDF](etapa4-pdf-dados.md), [descritor](fixtures/inmetro-pdf-layouts.json), [silver](etapa4-silver-contrato.md) e [interface SQL](etapa4-silver-sql.md). Este documento não comprova implementação, testes ou promoção real.

O principal local já contém `20261107013523_catalogo_silver_candidates.sql` e o lote de 448 candidatos; seu conteúdo é imutável. O registro mais recente de retomada prevalece sobre notas antigas de aplicação pendente. Não repetir pesquisa, aquisição, parser, container ou gates aprovados. Nenhum acesso a produção, publicação, cálculo ou alteração de dados integra esta análise.

Entrada 2026 agora disponível, conforme operação concluída pelo coordenador: run de extração `cbfb1fad-98e5-489d-8709-0a79845183b9`, filho bronze `e725e444-4337-49d2-9d8c-2df07891cbf2`, original `0d320780-3ac9-46ab-baef-617c6197b267`. Reutilizar esse filho com os validadores existentes, sem nova extração; o fluxo 2013 permanece intacto.

## Decisão e versões

Entregar um incremento coeso: revisão numérica dos **dois** layouts aprovados, com validação equivalente no host e SQL, preservação do histórico e demonstração descartável. Alternativas: expandir a política antiga invalidaria sua semântica histórica; liberar campos genéricos permitiria afirmações sem contrato. Adotar registro fechado por `(policyVersion, layoutId, sourceFieldKey)`.

- `inmetro-liquid-2013-v1`: continua exclusivamente `inmetro-pdf-2013-23-v1`, quatro consumos, regras e replay anteriores intactos.
- Nova `inmetro-numeric-pdf-v1`: admite `inmetro-pdf-2013-23-v1` e `inmetro-pdf-2026-33-v1`, somente o mapa abaixo. Versões/layouts/campos desconhecidos falham fechados; defer/reject continuam possíveis para campos preservados existentes.
- A política de revisão não altera a identidade de staging: descritor, adaptador v1, hashes, payloads e chave do lote 2013 permanecem iguais. Permitir o layout 2026 na validação de staging, mantendo a verificação integral do descritor aprovado e da linhagem bronze; cache isolado continua insuficiente.
- Toda mudança SQL entra em **nova migration**, gerada pela CLI local fixada. Não editar migrations instaladas, reviews, requests, contextos ou observações históricos; não copiar aprovação entre versões.

## Mapa fechado de campos

`13` = layout 2013; `26` = layout 2026. Todas as linhas desta tabela pertencem à política nova. `null` significa desconhecido, não igualdade semântica nem não aplicabilidade. Cenários expandidos de `City/Highway/Combined` são, respectivamente, `city/highway/combined`.

| Layout | `sourceFieldKey` | `domain_field` | Unidade | Combustível / cenário / modo |
|---|---|---|---|---|
| 13,26 | `ethanolCity`, `ethanolHighway` | `fuel_consumption` | `km/l` | ethanol / city,highway / null |
| 13 | `gasolineCity`, `gasolineHighway` | `fuel_consumption` | `km/l` | gasoline / city,highway / null |
| 26 | `ethanolCombined` | `fuel_consumption` | `km/l` | ethanol / combined / null |
| 26 | `gasolineOrDieselCity`, `gasolineOrDieselHighway`, `gasolineOrDieselCombined` | `fuel_consumption` | `km/l` | regra G/D / city,highway,combined / null |
| 13 | `nmhc` | `nmhc_emission` | `g/km` | null / null / null |
| 26 | `nmogNox` | `nmog_nox_emission` | `mg/km` | null / null / null |
| 13 | `co` | `co_emission` | `g/km` | null / null / null |
| 26 | `co` | `co_emission` | `mg/km` | null / null / null |
| 13,26 | `nox` | `nox_emission` | `g/km` | null / null / null |
| 13,26 | `fossilCo2Ethanol` | `fossil_co2_emission` | `g/km` | ethanol / null / null |
| 13 | `fossilCo2Gasoline` | `fossil_co2_emission` | `g/km` | gasoline / null / null |
| 26 | `fossilCo2GasolineOrDiesel` | `fossil_co2_emission` | `g/km` | regra G/D / null / null |
| 26 | `totalCo2GasolineOrDiesel` | `total_co2_emission` | `g/km` | regra G/D / null / null |
| 26 | `fossilCo2eVehp` | `fossil_co2e_emission` | `g/km` | null / null / null; applicabilityLabel=VEHP |
| 26 | `equivalentElectricCity`, `equivalentElectricHighway` | `equivalent_electric_consumption` | `km/le` | null / city,highway / electric |
| 26 | `equivalentElectricFlexEthanolCity`, `equivalentElectricFlexEthanolHighway` | `equivalent_electric_consumption` | `km/le` | null / city,highway / electric |
| 13,26 | `energyConsumption` | `energy_consumption` | `MJ/km` | null / null / null |
| 26 | `electricRange` | `electric_range` | `km` | null / null / electric |

Cobertura exata: **10 campos numéricos em 2013 e 19 em 2026**. Não criar consumo combinado 2013, autonomia total ou campos ausentes do descritor. Os nomes de domínio acima são deliberadamente distintos para NMHC/NMOG+NOx, CO2 fóssil/total/CO2e e consumo líquido/equivalente/energia.

Regra G/D: manter `fuelGroup=gasoline_or_diesel`; F/G → gasoline e D → diesel somente com código da própria linha e cabeçalho. E, E100, código ausente/desconhecido → fuel=null. Não transformar E2026 em etanol nem E100 em expansão inventada. Campo com combustível explicitamente declarado no cabeçalho conserva esse combustível independentemente da classificação do veículo.

Equivalentes comuns conservam `applicabilityLabel="VE ou VEHP Gasolina"`, `referenceFuelLabel=null`; os FLEX conservam `applicabilityLabel="VEHP FLEX Etanol"`, `referenceFuelLabel="Etanol"`. Todos mantêm fuel=null, inclusive após proposta de complemento nesta política: referência equivalente não é combustível efetivamente consumido. Não acrescentar referência gasolina ao primeiro grupo sem uma política posterior revisada.

Demais qualificadores seguem o adaptador literalmente: `testProtocolLabel=NBR7024` somente nos quatro consumos líquidos 2013; `documentEdition` vem dos itens de edição. `cycle=null` em todos os campos sem complemento técnico. A nota 2026 E22/B7 continua preservada como nota, sem preencher automaticamente composição de referência. MJ/km conserva fuel/mode/scenario nulos na normalização de origem; propulsão não permite preencher nenhum deles.

## Contexto, evidência e estados

Manter o formato estrito de contexto e os cinco qualificadores existentes; na política nova `fuel` e `scenario` passam a aceitar null, `unit` continua obrigatória e fixada pelo mapa. Não aceitar chaves adicionais do operador. Nenhum atributo explicitamente conhecido pode ser apagado ou trocado por complemento no caminho normal; complemento autorizado pode preencher dimensão desconhecida sem contradizer a definição do campo. Modo/fuel dos equivalentes são fixos conforme acima.

Todo atributo não nulo exige evidência resolvível exata: unidade/cenário/modo/grupo/aplicabilidade/referência → `field.header` e `field.contextEvidence`; combustível G/D → cabeçalho **e** item fuelCode da mesma linha; protocolo → nota 2013 p1/i425–428; edição → `layout.edition`. Usar os localizadores por página já aprovados, sem copiar índices da página 1 às demais. `contextEvidence` não admite atributos nulos/desconhecidos ou extras.

Valor → itens de `field.evidence`, preservando texto, estado, diagnóstico e decimal lexical em `original_value`; `normalized_value` é string decimal exata. Cabeçalho comprova significado, nunca um valor ausente. `expectedPosition` não é evidência numérica. Complementos seguem linhagem técnica autorizada externa ao PDF e verificação de bytes/localizadores já existente; notas genéricas do PDF não comprovam ciclo ou ano-modelo.

| Leitura / domínio | Decisão permitida na política nova |
|---|---|
| `parsed`, decimal válido, diagnóstico numérico vazio | `confirmed` factual após revisão e identidade suficiente, mesmo com dimensões desconhecidas preservadas |
| Emissões de qualquer espécie | Decimal ≥0; zero e sua precisão/sinal lexical são preservados, inclusive CO2 fóssil etanol `0` |
| `km/l`, `km/le`, `MJ/km`, autonomia `km` | Decimal >0 para confirmed; zero fica defer ou invalid por decisão fundamentada, nunca missing/zero convertido em ausência |
| Negativo numérico, `#####`, unidade embutida, expoente, múltiplos itens sem regra | Não confirmar; defer ou invalid revisado, normalizado null e original preservado |
| `absent_text` / `empty_text` | Defer ou missing explícito no escopo documental, normalizado null e evidência de cabeçalho/posição |
| `marker_unresolved` (`ND`, `-`, `\`) | Defer/reject; nunca zero, missing ou not_applicable automático |

As mesmas restrições numéricas valem para approve/correct/resolve_conflict. `approve` exige igualdade lexical com o adaptador e ausência de diagnósticos do próprio campo; diagnóstico de combustível da linha não invalida uma medição com fuel=null. `correct` exige valor e evidência explícitos, não uma conversão; continua vedado corrigir marcador não resolvido. `not_applicable` permanece fora desta política.

Todos os 29 campos podem ser normalizados factualmente sem inventar contexto. **Promoção real continua adiada** quando falta identidade/ano-modelo evidenciado; normalização não resolve esse bloqueio. Classes, selos, estrelas de redução, códigos/equipamentos, texto de motor/transmissão e subtipos canônicos permanecem fora do mapa numérico. Ano de edição nunca vira ano-modelo; elétrico/híbrido/plug-in nunca vira BEV/HEV/MHEV/PHEV por inferência.

## Comparação e histórico

Separar confirmação factual de comparabilidade. Comparar somente mesmo subject, `domain_field`, unidade, combustível, cenário, ciclo, modo e todos os qualificadores semanticamente iguais; nunca converter unidades, somar emissões ou substituir CO2 por CO2e. A política nova exige unit/fuel/scenario/cycle/mode/testProtocolLabel/referenceFuelLabel conhecidos para comparação automática. Esta regra conservadora deixa os contextos originais destes PDFs incompletos; não completar dimensões apenas para habilitá-la.

Contexto incompleto recebe os qualificadores internos existentes `_candidateId`/`_sourceFieldKey` e novo ID; não fundir nulls nem comparar automaticamente entre candidatos. Correção mantém o contexto exato anterior; resolução exige conjunto corrente completo e comparável. A troca de política não substitui observação: os quatro consumos 2013 podem referenciar histórico antigo somente se subject/campo/contexto forem exatamente compatíveis e todas as regras da nova decisão forem satisfeitas.

No host, remover a consulta fixa a `fuel_consumption` em `SilverReviewRepository.getObservations` e filtrar o domínio correto em `currentComparable`; no SQL, aplicar o domínio calculado em lookup, correção, conflito, inserção e review-field. Sem isso, emissões distintas com contextos iguais podem ser confundidas. Revisões parciais/ausências/reprocessos não alteram nenhuma confirmação anterior.

## Alterações delimitadas de implementação

1. `candidates/contract.js`: registro explícito das duas políticas, schema discriminado por política, mapeamento/limites numéricos e contextos. A política antiga mantém schema e regras originais; a nova suporta até 33 decisões de campo para revisar toda linha 2026 (19 numéricas + defer/reject restantes), ainda dentro de 1 MiB.
2. `candidates/persist.js`: allowlist dos dois layouts e verificação de descritor/bytes/locators já existente; sem mudança no parser ou payload. `review.js`: sugestões de evidências para todos os campos suportados, despacho por política/layout, validação numérica/contextual e comparação por domínio. Interface CLI deve tornar política/layout explícitos, sem reinterpretar propostas salvas.
3. Nova migration: ampliar CHECK de policy_version e domínio para o registro fechado; despacho e validação interna de layout/campo/contexto/valor, incluindo SQL direto sem host. Ampliar limite de fields só na nova política. Validar correspondência entre layout reportado, fonte/hash/descritor aprovado e campos persistidos; declaração de layout pelo cliente não autoriza outro mapa.
4. Preservar `reviewKey`/hash/replay antes de stale-head, locks/timeout, retenção/linhagem, identidade externa evidenciada, RLS/grants, append-only, rollback total e segregação ingest/reviewer. Helpers novos privados sem EXECUTE operacional; nada exposto em gold/API. Não alterar hashes antigos para acomodar a expansão.

## Aceite e evidência para o gate HIGH

- Testes de tabela cobrem exatamente 10+19 chaves, unidades/contextos/domínios; política antiga aceita somente seus quatro campos/layout2013. Política errada, chave inválida, campo numérico não mapeado, mapeamento enviado pelo cliente e 34 decisões falham. Trinta e três decisões válidas 2026 passam; limite antigo 32 permanece.
- Sentinelas existentes: Uno2013 quatro consumos e CO2 zero; diesel2026; E/E100 ambíguos; quatro equivalentes FLEX/comuns separados; `#####` CO2 total; NOx2026 g/km literal; CO2013 g/km versus CO2026 mg/km; autonomia elétrica e MJ/km sem inferência. Não alterar fixture/descritor para fazer testes passarem.
- Matriz host+SQL direto: zero em cada família, negativos, `+0`/`-0` de emissões, alta precisão, vírgula já normalizada, expoente/unidade/múltiplos fragmentos, missing/empty/marker, diagnóstico e corrupção de valor/contexto/localizador. Correção/resolução não contornam limites, unidades ou combustível equivalente null.
- Rejeitar km/le→km/kWh, MJ/km→consumo elétrico inferido, cenário→ciclo, edição→ano-modelo, equivalentes→combustível real e CO2 total→fóssil. Evidência G/D exige item da própria linha; null não exige evidência inventada nem é apagamento permitido de valor conhecido.
- SQL descartável vazio e upgrade das cinco migrations instaladas: histórico e requests antigos intactos, replay antigo com mesmos IDs, novo review antigo válido, lote2013 reutilizado e política nova nele utilizável. Preservar permissões/append-only/rollback. Promoção sintética dos 29 campos deve ter evidências técnicas de identidade separadas dos casos reais.
- Integração host/SQL demonstra dois layouts autorizados, comparação por domínio, unidades incompatíveis, nulls separados, conflito compatível e correção/resolução auditadas; mistura de campos numa revisão deve reverter integralmente diante de falha. Provar equivalência do check e apply sem escrita durante check.
- Integração real2026 lê o filho bronze indicado acima, verifica seus bytes/linhagem e reproduz **968 candidatos** e diagnóstico de total declarado976, sem inventar oito linhas. Staging/revisão descartáveis usam os dois filhos reais; promoção é exclusivamente sintética enquanto faltar identidade. Cache não substitui bronze. O principal mantém suas contagens e gold=0 durante os verificadores descartáveis.
- Coordenador executa Harness full e reviews independentes de código/segurança do delta; evidências novas com timestamps/contagens. Não repetir gates de aquisição/parser/container já aprovados. Este contrato foi apenas conferido contra arquivos locais; testes de implementação ainda **NOT VERIFIED**.

XLSX com vínculo ao original, OCR, fabricantes, identidade real/ano-modelo, restante da etapa4, piloto50 e etapas5–9 continuam pendentes no plano integral; este incremento não os elimina nem reduz sua cobertura. Não há ambiguidade fundamental que impeça implementar o mapa factual acima; contexto faltante é dado preservado, não licença para inferir.
