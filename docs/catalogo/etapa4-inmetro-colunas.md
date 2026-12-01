# Etapa 4 — interpretação limitada das colunas INMETRO locais

2026-11-03. Inspeção somente dos quatro JSONs integrais já produzidos pelo parser isolado, referenciados em `.catalogo-local/raw-review/manifest.json`. Não houve reabertura dos XLSX, pesquisa externa, acesso a banco ou validação dos originais oficiais. O [descritor](fixtures/inmetro-layouts.json) registra os 28 cabeçalhos, campos candidatos, contextos explícitos, hashes e contagens. Este contrato permite implementar `raw workbook → candidatos de linha`; não aprova conteúdo automotivo nem encerra a etapa 4.

## Evidência e cobertura

Os quatro arquivos têm uma aba, cabeçalhos exatamente iguais em A1:AB1, sem mesclas. As 3.799 linhas seguintes têm Marca/Modelo presentes. Não foram encontradas linhas inteiramente vazias, cabeçalhos repetidos, rodapés ou legendas nas células presentes. Isto não demonstra que a conversão anterior preservou as legendas do original. Os nomes 2023–2026 são rótulos dos arquivos, não anos-modelo, datas ou edições confirmadas.

| Rótulo local | Linhas de dados | Células presentes | Ausentes dentro do retângulo | Stubs `z/null` |
|---|---:|---:|---:|---:|
| 2023 | 952 | 26.655 | 29 | 0 |
| 2024 | 1.193 | 33.432 | 0 | 54 |
| 2025 | 893 | 25.032 | 0 | 41 |
| 2026 | 761 | 21.313 | 23 | 0 |

Em 2023, X2:X953 contém 952 números nativos; todas as demais células de dados presentes são texto. Em 2024/2025 os dados são texto ou stub; em 2026 todos os dados presentes são texto. Não há fórmulas, booleanos, células de erro nativas ou strings vazias nos quatro resultados. Erro textual existe: Q538 de 2025 é tipo `s`, valor `#VALUE!`.

## Contrato do adaptador

Entrada: extração bruta validada e manifesto de procedência, sem I/O interno. Conferir hash/tamanho da entrada bruta com o manifesto, versão de contrato/parser e limites do contrato bruto (100 abas, 1.000.000 células/posições, 16 MiB de JSON bruto por workbook); não expandir retângulos enormes para enumerar vazios. Limites adicionais iniciais do adaptador: 100.000 linhas distintas por workbook e 128 MiB de saída JSON UTF-8, considerando campos/diagnósticos/evidências; exceder qualquer limite rejeita o resultado inteiro. São tetos operacionais locais, não propriedades do INMETRO. Conservar todas as abas no relatório, inclusive não suportadas. Não aceitar silenciosamente cabeçalho desconhecido, colunas extras ou coordenadas duplicadas/inconsistentes.

Saída determinística: envelope com versão do adaptador/layout, referência à extração e ao artefato, `candidates`, classificação das linhas examinadas e diagnósticos. Cada candidato é identificado por hash do workbook + índice da aba + linha + versão do adaptador. Não gerar `subject_id`, identidade canônica ou estado confirmado. O artefato continua `kind: derived`, `provenanceStatus: incomplete`, `parentArtifactId: null`; vínculo com original permanece pendente.

Cada um dos 28 campos tem: chave do descritor; célula original completa (ou `present: false`); localizador esperado `{sha256, sheetIndex, sheet, row, column, address}`; cabeçalho original e seu próprio localizador; valor lexical normalizado separado; estado de leitura; contexto `{unit, fuel, cycle, mode, scenario}` com evidência por atributo e diagnósticos. Um localizador esperado de célula ausente não é evidência de valor. Preservar `type`, `value`, `formatted`, `numberFormat` e `formula` sem alteração. Não preencher mesclas nem propagar valor da linha anterior.

Classificar linhas em ordem, sem deduplicação:

1. Cabeçalho inicial suportado: exatamente os 28 textos do descritor, na ordem. Correspondência por valores literais, sem aceitar rearranjo ou remoção de colunas.
2. Repetição integral desse cabeçalho: `repeated_header`, sem candidato; os campos seguintes apontam para a repetição vigente. Caso sintético necessário, embora não observado aqui.
3. Linha somente com ausências/stubs/strings de espaço: `blank`, sem candidato; conservar a distinção no relatório. Não tratar marcadores como vazio.
4. Linha com Marca e Modelo textuais não vazios e não marcadores: `candidate`, mesmo sem Versão ou com métricas inválidas.
5. Qualquer outra linha não vazia: `unclassified`, preservada para revisão com diagnóstico; não presumir rodapé nem descartá-la. Cabeçalho parcial/incompatível não deve virar veículo.

Se a aba não tem o cabeçalho suportado, classificá-la `unsupported_layout`, sem aplicar mapeamento por posição. Uma entrada bruta malformada ou limite excedido rejeita a adaptação; não devolver sucesso truncado. A presença de campos pendentes não rejeita a extração das demais células da linha.

## Valores e estados

Estados locais de leitura, distintos dos estados silver: `parsed`, `absent_cell`, `empty_cell`, `marker_unresolved`, `invalid_value`, `unsupported_type`. Contexto incompleto e procedência incompleta são diagnósticos independentes de `parsed`: um decimal legível não é medição confirmada ou apta a cálculo.

- Texto: conservar literal e oferecer somente `trim()` em valor separado; nomes não viram chave de identidade. Tokens `_`, `-`, `--`, `ND`, `N.A.` e a barra invertida única U+005C permanecem marcadores não interpretados, com original. Não afirmar não aplicável, ausência declarada ou zero sem legenda. A regra vale por campo, nunca substitui ocorrência dentro de texto maior.
- Número: aceitar `n` finito sem fórmula ou texto integral compatível com o regex do descritor, após trim, trocando uma vírgula decimal por ponto. Não remover unidades/letras, interpretar milhares/expoentes, usar `parseFloat` parcial ou corrigir OCR. Negativo nas métricas K:M/O:Y é inválido; zero é preservado, não equivale a ausência. Para consumo/autonomia zero pode receber diagnóstico de domínio e fica indisponível para cálculo, sem alterar o original.
- Stub/null presente e célula inexistente são estados diferentes. Booleano/erro nativo não vira número. Texto `#VALUE!` em campo numérico produz `invalid_value`, não zero. Fórmula com cache conserva ambos e exige revisão; este adaptador não avalia nem promove seu cache a número validado.

## Mapeamento sem inferência de domínio

A:E preservam categoria, marca, modelo, versão e motor como rótulos. Não decompor cilindrada, válvulas, potência, turbo ou ano a partir deles; inclusive `(MY25)` na Versão continua texto. F permite somente normalização do rótulo declarado pela pequena tabela explícita: elétrico, combustão, híbrido não especificado, plug-in não especificado. Não separar HEV/MHEV nem atribuir BEV/PHEV canônico nesta fase. O literal `REEV` em D231 de 2026 ilustra por que não sobrescrever a declaração por um subtipo pressuposto.

G permanece código declarado de transmissão, incluindo espaçamentos e sufixos: `A`, `A-1`, `A-6`, `A - 6`, `Automática (A)`, `AT`, `M-5`, `M - 5`, `MT`, `CVT-7`, `eCVT`, `DCT-7`, `DHT - 2` etc. Não inferir marchas reais de um sufixo de CVT ou interpretar `A-` incompleto. H/I preservam códigos de ar/direção, sem transformar em booleanos ou tecnologias.

J contém exclusivamente `E/F/G/D`. Não há legenda expandindo os códigos nestes derivados; conservar `fuelCode`, com combustível normalizado pendente. Mesmo uma futura expansão desses códigos não resolve qual par R:S/T:U corresponde a qual combustível. Não deduzir combustível do motor, propulsão ou disponibilidade de métricas.

K:M identificam analitos NMOG+NOx, CO e NOx, mas não unidade; números podem ser lidos lexicalmente e ficam com `unit: null`. N contém letras A/B/C/D, apesar do título Redução Relativa; é rótulo, nunca percentual. O:P são slots independentes de CO2 fóssil, sem unidade/combustível explícitos; Q é CO2e fóssil com a mesma limitação. Não somar nem escolher um slot.

R/S e T/U preservam quatro medições distintas: cidade/estrada do slot 1 e cidade/estrada do slot 2. Unidade explícita `km/l`; combustível, modo e ciclo pendentes. O sufixo `2` é parte do cabeçalho/slot, não potência, ano ou combustível. V/W preservam `km/le`, cidade/estrada; unidade equivalente não vira `km/kWh`, e modo elétrico não é inferido. X preserva `MJ/km`, sem cenário, ciclo ou energia exclusivamente elétrica. Não converter X, inclusive quando F diz elétrico. Y tem `km` e modo elétrico explícitos, mas ciclo desconhecido; não chamar autonomia total. Z/AA/AB preservam classificações/selo como rótulos, sem hierarquia ou booleano derivado.

## Sentinelas reproduzíveis

Os rótulos abaixo remetem aos hashes completos do descritor; aba `Sheet1` nas três primeiras fontes e `Tabela` na última, sempre índice 0. Cada interpretação usa também o cabeçalho da mesma coluna na linha 1.

| Fonte/célula | Original | Resultado esperado |
|---|---|---|
| 2023 V2, W2, X2, Y2 | `s:48,8`, `s:36,8`, `n:0.48`, `s:197` | Decimais 48.8/36.8/0.48/197; unidades distintas, sem conversão. |
| 2023 J4, R4:S4, T4:U4 | `F`; `9,8`/`11,0`; `14,2`/`15,5` | Quatro valores, combustível pendente; não escolher gasolina/etanol. |
| 2023 F51, X51 | `Híbrido`; `n:2.03` | Híbrido não especificado; energia sem modo elétrico presumido. |
| 2023 D137 | Célula ausente | `absent_cell`; não copiar versão vizinha. |
| 2024 D161, T7/U7 | `z:null` | `empty_cell`, diferente da ausência física. |
| 2024 K2 e K43 | `s:0` e `s:ND` | Zero numérico versus marcador pendente. |
| 2023 V293 | `(km/l e) 35,9` | Texto contaminado; `invalid_value`, não 35.9. |
| 2023 V730, W730 | `(k3m0/,l7 e)`, `(k2m6/,l3 e)` | Não reconstruir 30.7/26.3. |
| 2023 P876 | `fó1s9s8il` | Não reconstruir 198. |
| 2025 Q538 | `s:#VALUE!` | `invalid_value`; manter tipo texto original. |
| 2026 B16:D16 e B17:D17 | Hyundai / HB20 / Limited em ambos | Dois candidatos. E16/E17: `1.0-12V`/`1.0-12V T`; G16/G17: `M-5`/`A-6`. |
| 2026 T123/U123 | Ambas ausentes | Não buscar valor em outra edição ou linha. |
| 2026 F231, D231 | `Plug-In`; `REEV` | Rótulo plug-in não especificado e versão literal preservados. |

Há contaminação textual nas métricas O:W de 2023 nas linhas 293, 359, 451, 625, 680, 730 e 876. Ela é compatível com problemas de conversão anteriores, mas a causa não foi verificada. A extração bruta fiel pode preservar dados de domínio inválidos: estes diagnósticos não contradizem o PASS da preservação bruta.

Aceitação do próximo recorte: todas as 3.799 linhas geram candidatos distintos; todas as 28 colunas conservam evidência e estado; sentinelas acima passam; repetição de cabeçalho, branco, layout desconhecido, fórmula/cache, zero/ausência/stub/erro e limites têm fixtures. Nenhum candidato alcança publicação, identidade aprovada ou cálculo por esta inspeção. O vínculo aos documentos originais e suas legendas continua obrigatório.
