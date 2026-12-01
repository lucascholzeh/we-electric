# Fiat Pulse e Fastback T200 Hybrid — contrato Silver documental

Em 23/11/2026, os dois envelopes privados da ponte PDF sustentam quatro ocorrências documentais. Cada ficha gera um lote com Audace e Impetus. São 67 campos por ocorrência, 268 ao todo. Todas as decisões admitem `defer` ou `reject` com motivo. Identidade, vínculo com veículo, ano-modelo, propulsão canônica e domínio de observação permanecem nulos. [Fontes Fiat](etapa4-fiat-fontes.md) · [Autorização privada relatada pelo usuário](autorizacao-fichas-usuario-20261117.md)

## Entradas fixas e rastreabilidade

| Prova | Pulse | Fastback |
|---|---|---|
| Resposta Firecrawl, bytes | `bf377b01-3cf0-4f1e-a55b-0496d85d0c1d`, 165131 | `105a1a98-a5ae-4fd9-ac0a-10d124bb6189`, 144495 |
| PDF derivado do campo da resposta, bytes | `d7333316-4012-43cb-a4be-33b197c60a61`, 123551 | `8c884e27-7148-4a44-a28e-e8645991f89a`, 108075 |
| Envelope, bytes | `df49457c-e55a-422a-bbff-98e167a102e8`, 34859 | `60ea9920-7033-482a-bf13-4e7182ecf7cf`, 37216 |
| Itens das páginas 1 e 2 | 117 + 96 = 213 | 130 + 100 = 230 |
| Campos por versão | 38 decimais e 29 textuais | 39 decimais e 28 textuais |
| Mapa por ficha | [Pulse](fixtures/fiat-pulse-t200-hybrid-2p-v1-layout.json) | [Fastback](fixtures/fiat-fastback-t200-hybrid-2p-v1-layout.json) |
| SHA-256 de `canonicalJson(mapa)` | `e4b8fdbcbe8b5ffe6db364580f6ab2fcb3b5ec8a4d2c86a4fa5b97fe52ec1aa9` | `9d0dbd944d6afaa52ac70f92cc8e6d0f7f5d1c4fdf0486be3819cb938eebfc43` |

Os mapas fixam URL exata, fabricante alvo `fiat_stellantis`, provedor Firecrawl, grant, manifesto, campo, codificação, IDs, bytes e SHA de cada artefato, extrator e hashes do resultado e das páginas. A equivalência com bytes obtidos diretamente do fabricante é desconhecida. A linhagem conserva `provenanceStatus=incomplete`. As provas locais de entrada são `verification.json`, `inspection.json` e `result-envelope.json` em `.catalogo-local/fiat-pdf-operation/{pulse,fastback}/`.

O título p1/i4 de cada ficha identifica modelo e designação comercial T200 Hybrid. As versões são nomeadas nas rodas p2/i38 (Pulse) e p2/i27 (Fastback), além das respectivas massas p2/i47 e i46. Os textos posicionados não apresentam ano-modelo, edição MY26 ou declaração explícita de mercado brasileiro. MY26 consta da pesquisa anterior sobre os índices. A autorização operacional vigente cobre as fichas técnicas. As evidências atuais sustentam rótulos de modelo e versão, combustíveis e componentes documentados. A classificação MHEV continua indeterminada.

## Leitura das células

`pN/iM` usa página a partir de 1 e item a partir de 0. Cada referência resolve o texto bruto, os seis elementos de `transform` e a largura. O mapa fixa também as posições em branco. Unir os itens selecionados em ordem por LF, comparar com `expectedText`/`expectedHeaderText` e validar a regra ancorada sobre a célula inteira. Manter texto bruto e grafia das unidades. Decimais são strings com precisão preservada, removendo pontos de milhar e substituindo vírgula decimal por ponto. Quantidades presentes só em texto composto podem continuar literais.

| Medida | Evidência e regra de leitura |
|---|---|
| Potência e torque térmicos | Nas duas fichas, a seção Motor p1/i6, cilindrada i17–18 e combustíveis i38,40 dão contexto a i23–27. São 125 cv a gasolina e 130 cv a etanol. A rotação de 5.750 rpm aparece uma única vez após “(etanol)”. Conservá-la no texto do par e na leitura do etanol. A leitura da gasolina retém o diagnóstico de escopo da rotação. O torque é 20,4 kgfm a 1.750 rpm explicitamente repetido para cada combustível. A natureza máxima/líquida e o percentual de combustível são indeterminados. |
| Motor elétrico | Posição dianteira transversal e tensão 12V em ambos, p1/i42–50. Fastback acrescenta “– 3kW” na mesma linha da tensão, i52,54. Capturar 3 kW nesse contexto com diagnóstico de regime indeterminado. Pulse termina a linha em 12V. Torque elétrico, potência combinada e torque combinado estão ausentes. |
| Baterias | Em Sistema elétrico, Pulse p1/i52–63 e Fastback p1/i56–67. Tensão do sistema 12V, “Bateria” de chumbo 68Ah e “Bateria auxiliar” íon-lítio 11Ah. Preservar os rótulos e a carga em Ah. Papel de tração, tensão individual, capacidade energética em kWh e regime útil/bruto ficam indeterminados. |
| Transmissão e chassi | Preservar CVT, sete marchas emuladas no modo manual, variação no automático, sete relações, intervalo de ré, diferencial e tração dianteira. Freios, suspensão, direção e diâmetro mínimo de curva 10,5 m têm linhas próprias. No Pulse, o freio traseiro continua na p2, após o cabeçalho p1/i112. No Fastback, amortecedor e mola dianteiros na p2 herdam o título p1/i125. |
| Rodas e pneus | Rodas explicitamente etiquetadas Audace / Impetus. Pulse R16 / R17 em p2/i38, Fastback R17 / R18 em i27. Os pneus só se associam às versões pela coincidência única de diâmetro e ordem. Preservar código, índice de carga/velocidade, marca(s) e diagnóstico. Pulse tem a célula integral em i42. Fastback divide a célula entre i31,33,35,37,39,41. |
| Massa e capacidades | Massa em ordem de marcha Audace / Impetus de 1234 / 1245 kg no Pulse e 1253 / 1271 kg no Fastback. Ambos indicam carga de 400 kg. Porta-malas 370 / 600 litros (Pulse / Fastback), configuração de bancos desconhecida. Tanque 45 litros em ambos. |
| Dimensões | Comprimento / entre-eixos de 4095 / 2532 mm no Pulse e 4440 / 2533 mm no Fastback. Largura com espelhos 1989 mm em ambos. Somente Pulse explicita 1776 mm sem espelhos, p2/i56–57. Altura do veículo vazio Pulse p2/i59–60 com “1.550” / “1.547” e unidade ausente, preservar texto por versão. Fastback p2/i58–59 com 1547 / 1544 mm e unidade única ao final do par. |
| Vão livre e ângulos | Pulse p2/i65,67 informa altura mínima do solo vazio 202,4 / 198,1, com mm no primeiro termo. Fastback p2/i64,66,67 indica 200,4 / 198,6 mm e omite a condição de carga. Registrar a quebra antes de “(Impetus)”. Preservar os ângulos de entrada e saída de cada versão e o símbolo impresso “º” no Pulse e “°” no Fastback. |
| Desempenho | Nas duas fichas, 0 a 100 km/h em 9,7 s a gasolina e 9,4 s a etanol. As linhas “Velocidade máxima” imprimem literalmente 187,0 s / 189,0 s no Pulse e 194,0 s / 196,0 s no Fastback (p2/i86–87 e i90–91). Capturar os dois literais por combustível com diagnóstico de unidade incompatível. |
| Consumo PBEV | Urbano / estrada e combustível acompanham cada valor em km/l. Pulse p2/i89–95 a gasolina 13,4 / 14,4 e a etanol 9,3 / 10,2. Fastback p2/i93–99 a gasolina 12,6 / 13,9 e a etanol 8,9 / 9,8. A ficha apresenta um conjunto por modelo. Conservar essa abrangência em ambos os candidatos. |

As demais especificações do motor incluem posição, configuração dos cilindros, diâmetro/curso, cilindrada, compressão, válvulas e injeção. A injeção contém “GPEC 5 - GSE” no Pulse e “GPEC 5 - GSE PL8” no Fastback. Ausência, unidade indeterminada e condição desconhecida continuam distinguíveis de zero. As fichas não declaram autonomia elétrica, eficiência em km/kWh ou consumo energético em MJ/km.

## Aceite do adaptador e da revisão

1. Selecionar exclusivamente pelos descritores e linhagem pinados. Usar `fiat-firecrawl-pdf-candidates@1`, contrato `fiat-firecrawl-pdf-text-candidates-v1` e política `fiat-manufacturer-documentary-v1`. A chave do bloco distingue as duas versões que compartilham o item de âncora. Manter no relatório as provas de identidade documental e, em cada campo, as referências de contexto e diagnóstico.
2. Resolver as 443 posições do envelope. Em cada bloco, a união dos cabeçalhos, valores e contexto cobre todos os itens com texto (130 no Pulse, 138 no Fastback). Verificar célula integral, captura esperada, posição e hash da página antes de aceitar o lote. Todos os 268 campos têm `promotion=defer_only`, com 154 decimais documentais. As rotações pertencem ao campo térmico que qualificam.
3. Exercitar troca de versão, combustível, cenário e unidade, fonte ou resposta trocadas, coordenada alterada e nota de diagnóstico removida. Cobrir a divergência de unidade de velocidade, a altura do Pulse e a potência elétrica exclusiva do Fastback. Toda aprovação de identidade ou campo e toda criação de observação ficam fora desta política.

A conferência documental usou os textos e coordenadas já preservados pelo PDF.js. A inspeção foi feita sem renderização independente. Os resultados de persistência e revisão operacional pertencem à etapa posterior.
