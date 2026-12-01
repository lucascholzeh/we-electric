# Etapa 4 — contrato semântico limitado dos PDFs INMETRO

2026-11-05. **Contrato fechado para extrair candidatos privados dos dois PDFs já adquiridos**, com campos de domínio pendentes explícitos. A qualidade do texto permite implementar o adaptador; não autoriza identidade canônica, cálculo ou publicação. O gate técnico do PDF.js está em [etapa4-pdf.md](etapa4-pdf.md), e a procedência/licença foi tratada em [etapa4-originais-inmetro.md](etapa4-originais-inmetro.md). Esta análise usa somente os JSONs integrais de `.catalogo-local/pdf-review`, sem novo download, OCR, parser ou acesso a banco.

O contrato executável de referência é [fixtures/inmetro-pdf-layouts.json](fixtures/inmetro-pdf-layouts.json): hashes completos dos originais e resultados brutos, artefatos, geometria por página, colunas, cabeçalhos literais e seus itens por página, exceções de fragmentação, contextos explícitos e **17 sentinelas reais**. Página é base 1; `itemIndex` é base 0. As sentinelas são recortes com localizadores; os itens completos permanecem na extração bruta.

## Avaliação independente da qualidade

| Original | Páginas / itens brutos | Colunas | Linhas demonstradas | Total declarado |
|---|---:|---:|---:|---:|
| 2026, SHA-256 `43e928f8…` | 9 / 65.736 | 33 | 968 | 976 |
| 2013, SHA-256 `40e6bae5…` | 18 / 21.702 | 23 | 448 | 448 versões |

Em 2026, marca, modelo, categoria, combustível e propulsão constituem cinco contagens independentes coincidentes: **76, 127, 111, 99, 116, 109, 104, 105, 121** linhas por página. Os códigos de combustível somam 968: E=186, F=310, G=320, D=144, E100=8. Propulsão declarada: Elétrico=186, Combustão=556, Híbrido=114, Plug-in=111 e Plug-In=1. São classificações por eixos diferentes; não somar combustíveis com propulsões ou tratá-los como subtipos canônicos.

O cabeçalho 2026 p1/i177 declara `976`, acompanhado de `Modelos/Versões` em i179. A diferença de oito permanece **não resolvida**. Não há texto de novas linhas de veículos abaixo da última linha de cada página na inspeção bruta, mas isso não prova cobertura visual integral, ausência de conteúdo gráfico nem erro do documento. Produzir os 968 candidatos demonstráveis e um diagnóstico de discrepância; não fabricar oito linhas, completar pelo XLSX ou bloquear as demais linhas. Contagens esperadas são verificações deste hash, jamais uma instrução para gerar dados.

Em 2013, marca, modelo, combustível e transmissão confirmam **6, 20, 25, 33, 29, 30, 31, 31, 33, 32, 30, 19, 20, 19, 20, 27, 24, 19** linhas por página. Combustíveis: F=263, G=185. A categoria ocupa mais de uma linha em 135 candidatos; não serve para contar veículos por item isolado. O texto confirma 448 versões, sem provar fidelidade visual integral.

| Ocorrência observada | 2026 | 2013 |
|---|---:|---:|
| Versão sem texto | 18 | 17 |
| Selo CONPET sem texto | 3 | 337 |
| Versão com múltiplas linhas | 6 | 57 |
| Motor com múltiplas linhas | 3 | 0 |
| Categoria com múltiplas linhas | 0 | 135 |
| Itens não classificados no corpo | 1 | 0 |

Em 2026, cada campo de consumo gasolina/diesel cidade, estrada e combinado tem 11 ausências textuais. Isso não significa zero nem não aplicável. O único item do corpo sem coluna segura é p9/i7140, `-`, x=659,14: situa-se entre classificação geral e selo. Mantê-lo como `unclassified_body`, sem forçar o selo. O `#####` em p5/i115 é valor numérico inválido no CO2 total de Fiat Fastback; preservar candidato e demais campos. Esses problemas de conteúdo/posicionamento não invalidam a preservação técnica do PDF.js.

Cobertura literal das marcas piloto: 2026 BYD=29, CHEVROLET=67, FIAT=53, TOYOTA=40, VW=39; 2013 FIAT=41, TOYOTA=12, VOLKSWAGEN=43, CHEVROLET=0 e BYD=0. A ausência em 2013 é deste documento. Não a transformar em afirmação de mercado ou completar marcas com outra edição. O roteamento `VW`/`VOLKSWAGEN` para a fila Volkswagen é explícito no descritor e não aprova identidade.

## Entrada, geometria e reconciliação

O adaptador recebe resultado bruto e procedência validados, sem I/O interno. Confere SHA-256 **canônico do resultado** e do original, versão de schema/parser, artefato e layout autorizado. Aceita somente os dois hashes e as geometrias descritas: páginas sem rotação, `userUnit=1`, `view` esperado. Cabeçalhos desconhecidos, colunas extras, mudança de geometria ou hash não autorizado produzem `unsupported_layout`, sem aplicar um mapa aproximado. Entrada malformada e excesso de limite rejeitam o resultado inteiro. Limites: 16 MiB de JSON bruto, 500 páginas, 1.000.000 itens, 100.000 candidatos e 128 MiB de saída UTF-8; nunca truncar para caber.

Compatibilidade com bronze: calcular `SHA-256(UTF-8(canonicalJson(result)))` usando a função de `we-electric-data/src/catalogo/extraction/persist.js` e comparar a `canonicalResultSha256` do layout. O resultado pode ser o objeto original do cache ou `envelope.result` lido do bronze: a ordenação recursiva de chaves durante a persistência não altera conteúdo e deve ser aceita. Aplicar a canonicalização ao resultado integral, sem remover campos ou normalizar textos, números, cabeçalhos ou geometria; a ordem dos arrays permanece significativa. Divergência desse hash rejeita a adaptação. A validação do envelope, artefato e procedência do bronze continua independente e obrigatória.

`rawSha256` continua sendo o hash histórico dos bytes do arquivo `.raw.json` original, preservado na evidência; não comparar esse hash com uma nova serialização do resultado. Os hashes canônicos adicionados, calculados dos caches existentes sem parse de PDF ou banco, são 2026 `e969d983514347a0c4906d67def5a6a4af698516b7d6fb42e07dd2a86babc9c9` e 2013 `d1bed7dee67689d65b615dfc68f5a6212675c116e985560afd62e85d1a9bff79`. Verificação executada nos dois resultados: inverter recursivamente as chaves dos objetos preserva o hash; serializar o envelope canonicamente e reler `result` também preserva; acrescentar um espaço ao texto de um item, remover um campo ou inverter a ordem dos itens muda o hash e exige rejeição. Os testes do adaptador devem reproduzir esses casos. Este ajuste integra os contratos de persistência e adaptação sem relaxar integridade dos valores.

1. Conferir cabeçalhos pelos localizadores e textos do descritor, incluindo fragmentação específica por página. A ordem de itens do PDF.js não é a ordem visual: vários cabeçalhos 2026 aparecem depois dos dados no array. Em 2013 os itens 0–110 são cabeçalhos de cada página; os metadados iniciais, rodapé final e paginação têm regras próprias. Não usar uma sequência contígua de itens como tabela.
2. Usar `transform[4]` como x e `transform[5]` como baseline y, origem inferior esquerda. As faixas de corpo por página são inclusivas com epsilon de 0,02 ponto. Cabeçalhos/notas explicitamente reconhecidos não viram dados mesmo se sua geometria tocar a região do corpo.
3. Criar âncoras de linha pelos itens textuais não vazios de Marca dentro da região de corpo e da coluna. Validar as outras âncoras previstas. Cada linha com Marca/Modelo válidos gera candidato mesmo que Versão, combustível ou métricas estejam ausentes/inválidos. Texto sem identidade suficiente permanece em linha não classificada com evidência, sem ser descartado.
4. Atribuir coluna pelo centro x no intervalo semiaberto `[min,max)`, exigindo que o span textual `[x,x+width]` caiba com tolerância numérica de 0,1 ponto. Esses intervalos são regras de roteamento revisadas, não linhas gráficas recuperadas do PDF. Não usar a coluna mais próxima para itens em lacunas ou cruzando limites.
5. Atribuir o item à baseline de linha mais próxima, somente se for única e respeitar a tolerância do campo. Empate até 0,02 ponto fica não classificado. Em 2026 campos multilinha Versão/Motor permitem 1,4 ponto; os demais, 0,5. Em 2013 Categoria/Versão permitem 7,5 pontos; os demais, 0,1. Nunca unir linhas vizinhas por semelhança de nomes nem continuar uma identidade entre páginas.
6. Ordenar fragmentos por y decrescente, x crescente e índice. Unir na mesma baseline com espaço e baselines distintas com quebra de linha; guardar separadamente rótulo NFC com trim e espaços colapsados. Não modificar os itens brutos, preencher valor anterior ou deduplicar veículos.

Cada item bruto recebe uma disposição primária: `candidate_field`, `page_header`, `document_metadata`, `note_or_footer`, `whitespace`, `unclassified_body` ou `unclassified_outside_body`. Referências de evidência podem ser reutilizadas, mas não duplicar a contagem de itens. Fora do corpo não significa automaticamente rodapé: texto não reconhecido permanece não classificado. Conciliar o total de itens com as disposições e o total de linhas com candidatos/não classificadas. Relatar ausências, multilinhas, cabeçalhos e valores inválidos por campo/página. Novas anomalias permanecem visíveis; não ajustar o algoritmo silenciosamente para atingir a contagem esperada.

Saída determinística com versão/layout, referência da extração, candidatos, disposições e diagnósticos. Chave candidata deriva de hash do original + página + índice da âncora de marca + versão do contrato. Cada campo conserva os itens completos ou referência resolvível ao bruto imutável, seus localizadores, cabeçalho vigente e localizadores, texto reconstruído, valor lexical separado, estado e contexto. Cada atributo não nulo do contexto cita cabeçalho, nota ou item de combustível que o sustenta. Campo ausente tem localizador de posição esperada, sem inventar evidência de valor. Não gerar identidade canônica, `subject_id` ou publicação confirmada.

## Valores e contexto

Estados: `parsed`, `absent_text`, `empty_text`, `marker_unresolved`, `invalid_value`. `absent_text` significa nenhum texto de valor; não certifica célula visual vazia. `empty_text` distingue item explicitamente vazio/só espaços atribuível à posição, sem convertê-lo em valor. Espaços entre fragmentos não são um segundo valor numérico. Marcadores integrais `\`, `ND` e `-` permanecem não resolvidos; nunca zero. A regra de marcador não remove sinais dentro de rótulos maiores. `***`, `**` e `*` na redução relativa 2013 são rótulos preservados, sem percentual inferido.

Número exige um único item não vazio integralmente compatível com `^[+-]?[0-9]+(?:[.,][0-9]+)?$` depois de trim. Trocar somente a vírgula decimal por ponto, preservando precisão lexical (`11,0` → `11.0`), sem arredondamento binário, separador de milhares, expoente, unidade embutida ou correção por plausibilidade. Múltiplos itens numéricos exigem regra explícita revisada; na ausência dela são inválidos. `#####` permanece `invalid_value`. Métrica negativa é inválida com token preservado. Zero é valor; zero em consumo/autonomia recebe diagnóstico de domínio e não é habilitado para cálculo. `parsed` significa legibilidade lexical, não validade automotiva.

Unidade, combustível, ciclo, modo e cenário começam nulos e só recebem evidência explícita. Cidade/estrada/combinado são cenários declarados, não ciclos de ensaio. Ano-modelo fica nulo: `Ano:2013`, edição 2026 e suas atualizações são metadados documentais. Não decompor motor/transmissão/versão em cilindrada, potência, marchas reais, turbo ou ano.

## Diferenças que impedem reutilizar o mapa XLSX

O PDF 2026 tem 33 colunas, contra 28 no derivado XLSX: inclui CO2 **total**, consumo **combinado** para ambos os grupos de combustível e dois campos elétricos equivalentes **VEHP FLEX Etanol**. Preservar os cinco campos adicionais. CO2 total, CO2 fóssil e CO2e fóssil são campos distintos; não somar nem escolher um substituto.

| Grupo | 2026 | 2013 |
|---|---|---|
| Identificação | Categoria, Marca, Modelo, **Versão, Motor**, Propulsão | Categoria, Marca, Modelo, **Motor, Versão**; sem propulsão |
| Poluentes | NMOG+NOx e CO em **mg/km**; NOx em **g/km** | NMHC, CO e NOx em **g/km** |
| CO2 | Fóssil etanol; total e fóssil gasolina/diesel; CO2e fóssil VEHP | Fóssil etanol e fóssil gasolina |
| Consumo líquido | Etanol e gasolina/diesel, cada um cidade/estrada/combinado, km/l | Etanol e gasolina, cada um cidade/estrada, km/l |
| Elétrico equivalente | Quatro campos independentes cidade/estrada em km/le, dois grupos de aplicação | Não existe |
| Energia / autonomia | MJ/km; autonomia no modo elétrico em km | MJ/km; sem autonomia elétrica |

**Preservar literalmente `NOx (g/km)` de 2026**, mesmo ao lado de dois campos em mg/km. Não corrigir para mg/km por plausibilidade, converter silenciosamente nem renomear NMHC 2013 para NMOG+NOx. O descritor aponta aos itens de cabeçalho de cada campo em todas as páginas.

Etanol no cabeçalho de uma medição sustenta `fuel=ethanol`. Para o grupo gasolina ou diesel, somente F/G → gasolina e D → diesel, com evidência conjunta do cabeçalho e código de linha. Outros códigos deixam combustível nulo e preservam o grupo declarado. O E de 2026 ocorre nas 186 linhas elétricas, embora a legenda apresente E como etanol; conservar a contradição, sem atribuir etanol ao veículo. E100 não é expandido pela legenda capturada. Em 2013 a legenda permite preservar a expansão declarada E/G/F, sem fazer `flex` virar o combustível único de uma medição.

Os quatro campos equivalentes 2026 têm modo elétrico explícito; `km/le` não vira `km/kWh` nem consumo real de gasolina/etanol. Preservar o literal de unidade e o grupo de aplicação/referência separadamente; `fuel` permanece nulo nesses campos. Energia MJ/km não assume modo elétrico por propulsão. Autonomia elétrica não vira autonomia total. A nota 2026 p1/i5360–5362 menciona gasolina E22 e diesel B7: preservar a nota, sem substituí-la por composição de combustível comercial atual. Em 2013 p1/i425–428 registra ensaio NBR7024 e ajuste para uso mais comum; manter protocolo/nota, sem inventar ciclo WLTP/EPA/NEDC.

Propulsão permite somente rótulos declarados normalizados: `combustion`, `hybrid_unspecified`, `plug_in_unspecified`, `electric`. Não atribuir HEV/MHEV, BEV/PHEV canônico ou subtipo a partir de modelo, marca, motor, REEV ou presença de métricas. Mesmo nomes familiares continuam pendentes. Selos, classes, ar-condicionado e direção são rótulos/códigos, não booleans ou qualidade aprovada.

## Sentinelas e critérios de implementação

As 17 fixtures incluem valores esperados e referências exatas; não substituem o bruto integral. Exemplos prioritários:

| Caso | Referência | Resultado exigido |
|---|---|---|
| Uno 2013 multilinha | p1/i202–209; consumo i230–236 | Motor `1.0 8V`; versão `Mille Fire Economy 2 Portas`; quatro consumos separados |
| Uno seguinte | p1/i248–255 | `Mille Fire Economy 4 Portas`, candidato distinto |
| Valor inválido 2026 | p5/i115 | CO2 total `#####` inválido; não excluir Fiat Fastback |
| Selo deslocado 2026 | p9/i7136, i7138, i7140 | Classes E/E; `-` não classificado; selo sem texto atribuído |
| Total divergente | 2026 p1/i177, i179 | Declarado 976, observado 968; diagnóstico sem oito linhas inventadas |
| Versão ausente 2013 | p18/i113–127 | Aventador candidato sem versão; não copiar página anterior |
| Última linha e rodapé 2013 | p18/i878–923 | Panamera Turbo candidato; CONPET/nota/paginação não viram veículo |

As demais sentinelas cobrem BYD elétrico com E, Chevrolet Onix E100, quatro campos elétricos de plug-in flex, Toyota/Fiat híbridos sem subtipo, motor multilinha/REEV, VW com versões repetidas em linhas distintas, diesel e cabeçalho fragmentado. A lista `requiredSyntheticCases` exige casos de layout/hash desconhecido, mudança de cabeçalho/coluna, rotação/unidade geométrica, empates de linha/coluna, identidade ausente, espaço/marcador/zero, unidades contaminadas, limites e reconciliação. Não alegar que esses testes de implementação foram executados nesta análise documental.

Validação desta entrega: JSON válido; hashes dos dois brutos coincidem com o descritor; todos os itens das 17 sentinelas coincidem em texto e coordenadas; localizadores de cabeçalho existem e seus textos de referência coincidem; recontagem geométrica reproduz os totais por página, ausências, multilinhas e o único item não classificado documentado. A implementação deverá repetir essas verificações contra a saída do adaptador e testar limites antes de persistência.

O contrato encerra a decisão de **como ler estes dois layouts**, mantendo discrepância de cobertura 2026, identidade, ano-modelo, subtipos e contextos sem evidência pendentes. Não liga automaticamente XLSX a PDF por ano, nome de arquivo ou semelhança de linhas, e não altera o estado dos derivados sem vínculo. Persistência, revisão do adaptador e promoção de domínio continuam gates próprios da etapa 4.
