# Etapa 4 — qualidade dos dados da ficha Chevrolet Trailblazer

**PASS em 18/11/2026 para a ficha preservada de seis páginas.** Os dois candidatos mantêm as variantes, os valores, as unidades e as condições técnicas da fonte. A revisão identificou 45 campos numéricos elegíveis para promoção mediante identidade comprovada, dois torques condicionais que exigem deferência e 72 campos textuais. Nenhuma divergência material de conteúdo ou associação foi encontrada. Ano-modelo e mercado de venda continuam pendentes para ambas as variantes.

## Fonte e método

Conferi o SHA-256 e o tamanho do original e do envelope privados em `.catalogo-local/manufacturer-first-sheet/`, o vínculo pai/filho de `verification.json` e os hashes canônicos do resultado e do descritor.

| Objeto | Bytes | SHA-256 |
|---|---:|---|
| PDF original | 66.522 | `45128932473ebf1f4d8c232426fd0eae01727f3ce4c33ab9b144c3b2522d3a17` |
| Envelope preservado | 86.908 | `99a4a84196f413be1274702c9eb11f5e67970dcbd4f92c14917ea40926f32f00` |
| Resultado canônico | — | `c8b901a8fd3c2572f1f085ea207076ad8ded3b2979f6c02386eefd1add15deb8` |
| Descritor canônico | — | `ededb7313f999916ee77f8347c991f7bd7230e5cb4a64457df7c63206160c7e6` |

A leitura independente usou texto, índices e coordenadas de cada página do envelope. A partir dessa leitura, confrontei os 45 trios de domínio, unidade e valor com a saída de `adaptManufacturerPdf` e o mapeamento de revisão de `fieldMapping`, em memória, com Node 24.16.0. Conferi também a resolução das referências de cabeçalho, valor, contexto e diagnóstico nos limites da respectiva variante, a preservação do texto e as três capturas de marca, família e versão. O escopo visual se limita às coordenadas do texto extraído. O PDF não foi renderizado nem processado novamente. [Contrato](etapa4-fabricante-silver-contrato.md) · [Descritor](fixtures/chevrolet-trailblazer-2013-layout.json)

| Bloco | Páginas | Campos | Numéricos elegíveis | Numéricos condicionais | Textuais |
|---|---|---:|---:|---:|---:|
| LTZ 2.8 Turbodiesel CTDI, GR6 | 1–3 | 60 | 22 | 2 | 36 |
| LTZ 3.6 V6, motor 3.6 VVT, 6L50 | 4–6 | 59 | 23 | 0 | 36 |

Os 532 itens se distribuem em 243 referenciados, 261 espaços em branco, 13 elementos de página e 15 sem classificação. Inspecionei os 15 últimos. São seis inscrições “Press Release” e nove títulos de ficha ou seção. Todos os valores técnicos identificados na camada textual têm destino. As referências abaixo usam páginas a partir de 1 e índices de item a partir de 0.

## Valores e contexto técnico

| Grandeza | LTZ diesel | LTZ V6 | Itens de valor |
|---|---|---|---|
| Cilindrada e rotação máxima | 2776 cm³, 4500 rpm | 3564 cm³, 7000 rpm | p1 e p4, i42 e i78 |
| Potência máxima líquida | 180 cv a 3800 rpm | 239 cv a 6600 rpm | p1 e p4, i64 |
| Torque máximo líquido | 47,9 (AT) e 44,9 (MT) kgfm a 2000 rpm | 33,5 kgfm a 3200 rpm | p1 e p4, i70 |
| Bateria de 12 V e alternador | 12 V, 70 Ah, 140 A | 12 V, 70 Ah, 150 A | p1 e p4, i82 e i86 |
| Diâmetro de giro | 11,80 m | 11,80 m | p2 e p5, i34 |
| Entre-eixos e comprimento | 2845 e 4878 mm | 2845 e 4878 mm | p2 e p5, i60 e i64 |
| Largura da carroceria e largura total | 1902 e 2132 mm | 1902 e 2132 mm | p2 e p5, i68 e i72 |
| Altura e altura mínima do solo | 1841 e 232 mm | 1841 e 232 mm | p2 e p5, i76 e i84 |
| Ângulos de ataque e de saída | 32° e 21° | 32° e 21° | p2 e p5, i88 e i92 |
| Peso em ordem de marcha e capacidade de carga | 2157 e 593 kg | 2087 e 633 kg | p2/i96 e p3/i18, p5/i96 e p6/i14 |
| Tanque, óleo do motor com filtro, refrigeração | 76, 5,7 e 9,0 L | 76, 5,2 e 10,5 L | p3/i22,26,30 e p6/i18,22,24 |
| Velocidade máxima e aceleração de 0 a 100 km/h | 180 km/h e 10,8 s | 180 km/h e 9,1 s | p3/i36,40 e p6/i30,34 |

O mapa elegível contém 23 domínios distintos. Os decimais de saída preservam a precisão lexical, inclusive `11.80` e `9.0`. Os textos `10s8` e `9s1` estão na linha de aceleração cujo cabeçalho declara segundos. As duas larguras correspondem aos rótulos “carroceria” e “total”. A fonte deixa em aberto a posição dos espelhos.

- **Motor e protocolo.** Nas páginas 1 e 4, i60 e i66 qualificam potência e torque como máximos líquidos. Os itens i62 e i68 declaram “ABNT NBR 5484 – ISO 1585”, e i64 e i70 trazem o valor e a rotação na mesma linha. O bloco de motor, seu modelo e o combustível recomendado sustentam `component=thermal`. Os campos preservam cv, kgfm, rpm e protocolo. O combustível é declarado como recomendado em i72/74. As quatro dimensões de contexto `fuel`, `scenario`, `cycle` e `mode` permanecem nulas.
- **Aplicabilidade do torque diesel.** Na p1, i68 e i70 compartilham a ordenada 348,17. A própria linha i70 associa 47,9 a AT e 44,9 a MT. O item i92 identifica a transmissão GR6 automática desta ficha. Ambos os campos preservam a condição, a rotação comum, o diagnóstico `DOCUMENT_VARIANT_APPLICABILITY_UNRESOLVED` e a referência a i92. Ambos ficam `defer_only`. O V6 tem uma única leitura com transmissão identificada no seu próprio bloco.
- **Sistema elétrico.** Nas páginas 1 e 4, i80 identifica a bateria e i82 traz tensão e capacidade juntas. O componente `battery_12v` e os domínios de tensão e capacidade guardam V e Ah. Não há cálculo em kWh nem atribuição a bateria de tração. O rótulo i84 vincula a corrente i86 ao alternador.
- **Refrigeração e óleo.** No V6, p6/i24 começa em x = 45,36 e y = 619,90 e contém rótulo, unidade e valor no mesmo item. Cabeçalho e valor resolvem para esse único item físico, de onde se extrai `10.5`. No diesel, p3/i28 e i30 formam duas colunas. A condição “com o filtro” acompanha exclusivamente o volume de óleo em p3/i26 e p6/i22.
- **Distribuição de peso e bagagem.** O cabeçalho diesel começa em p2/i98 e termina em p3/i6. Na p3, i6 e i8 têm a mesma ordenada, 737,28. A distribuição dianteira/traseira é preservada como `54/46`. O V6 traz `53/47` na p5/i102, após i98 e i100. Em p3/i14 e p6/i10, o intervalo do porta-malas permanece integral como `235 a 1.830` litros. Nenhum extremo foi selecionado.

## Identidade e resultado de revisão

Os títulos p1/i6 e p4/i6 sustentam a edição documental 2013. Em ambas as páginas, i10/12 identifica “Chevrolet Trailblazer LTZ”, i28/30 identifica o motor e i90/92 identifica a transmissão. Já i22/24 localiza a fabricação em São José dos Campos, São Paulo, Brasil. Esses itens deixam ano-modelo e mercado de venda sem comprovação. A reprodução retornou `modelYear`, `canonicalIdentity`, `canonicalPropulsion` e `subjectId` nulos e os dois estados de identidade/publicação em `pending_review`.

As duas propostas preservadas em `.catalogo-local/manufacturer-silver/disposable-defer-proposals.json` cobrem exatamente os 60 e 59 campos. Ambas trazem `action=defer`, identidade nula e deferência em cada campo. O verificador de 17/11/2026 às 19:06:08 UTC registrou a aplicação no banco descartável e 45 promoções com complemento sintético. O principal foi preservado naquele teste, com zero veículos, observações ou revisões gold. Os resultados de identidade e publicação da ficha real continuam pendentes. Esta revisão de qualidade foi local e de leitura, sem consulta a banco, SQL adicional, download ou chamada paga. [Evidência do verificador](etapa4-fabricante-silver.md)
