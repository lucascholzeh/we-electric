# Etapa 4 — revisão independente dos candidatos PDF

2026-11-05. Revisão semântica e de qualidade do adaptador puro [inmetroPdf.js](../../we-electric-data/src/catalogo/extraction/inmetroPdf.js), de seus [testes](../../we-electric-data/src/catalogo/extraction/inmetroPdf.test.js) e do [verificador dos caches](../../we-electric-data/scripts/verify-inmetro-pdf-candidates.mjs). Referências: [contrato fechado](etapa4-pdf-dados.md) e [descritor executável](fixtures/inmetro-pdf-layouts.json).

**Resultado: sem impedimento identificado para gerar candidatos privados destes dois resultados brutos, após as correções descritas abaixo.** Esta revisão não encerra a etapa 4, não aprova identidade ou métricas para cálculo/publicação e não substitui a validação da procedência no bronze.

## Evidência examinada

Foram lidos os caches existentes de `.catalogo-local/pdf-review` e os resultados já produzidos em `.catalogo-local/inmetro-pdf-candidates`. Não houve novo download, consulta web, parse de PDF, OCR, banco, migração ou execução em produção. O revisor não repetiu a execução integral do verificador: inspecionou seu código, a evidência gravada e realizou verificações independentes sobre os arquivos resultantes.

| Resultado | 2026 | 2013 |
|---|---:|---:|
| Colunas por candidato | 33 | 23 |
| Páginas | 9 | 18 |
| Itens reconciliados | 65.736 | 21.702 |
| Candidatos | 968 | 448 |
| Campos examinados independentemente | 31.944 | 10.304 |
| Sentinelas reais | 12 | 5 |
| Itens das sentinelas conferidos em texto/x/y | 103 | 53 |
| Itens do corpo sem classificação | 1 | 0 |
| Bytes do JSON candidato | 36.662.098 | 11.277.893 |

Os SHA-256 dos arquivos candidatos foram recalculados independentemente e coincidem com `.catalogo-local/inmetro-pdf-candidates/verification.json`:

- 2026: `a3c7eedaed297969d88356b3a3e74406479eb9fede24ff1d77007139541b19a8`.
- 2013: `6502e526079a7e5c8ad416022b1f9983055f2c114410ecfddab92b6ded6d80ae`.

Os hashes históricos dos dois `.raw.json` e os hashes canônicos integrais também foram recalculados e coincidem com o descritor. Os 156 localizadores das 17 sentinelas reproduzem exatamente os textos e as coordenadas do bruto. O verificador verifica seus resultados esperados, contagens por página, ausências, multilinhas, marcas piloto e reconciliação de cada item.

Validação final informada pelo implementador, com os arquivos finais examinados nesta revisão: **54/54 testes direcionados**, ESLint direcionado sem erros e verificador real concluído com **87.438 itens, 1.416 candidatos e 17 sentinelas**. Essas execuções são distintas das verificações independentes de hashes, sentinelas e contextos realizadas pelo revisor.

## Integridade e fronteira de confiança

A compatibilidade com o bronze foi comprovada independentemente sobre ambos os caches: inverter recursivamente a ordem das chaves mantém `canonicalResultSha256`; chamar a implementação real de `extractionEnvelope`, serializar seus bytes e reler `result` também mantém esse hash. Nessa verificação foi usado um descritor de teste somente para exercitar a serialização; não se simulou aprovação do extrator ou validação de um artefato bronze. Alterar texto ou trocar a ordem dos itens muda o hash. O teste adicional do adaptador troca/reindexa itens, mantendo o schema válido, e exige `unsupported_layout`, sem candidatos.

O verificador final também chama `extractionPayload`/`extractionEnvelope` com `descriptorFromManifest(metadata.image)`, compara a saída adaptada após o roundtrip e registra `bronzeEnvelopeSha256`. Isso exercita o formato real do envelope com o manifesto aprovado, sem escrever no bronze.

`rawSha256` identifica os bytes históricos do cache; não é recalculado a partir da nova ordem de chaves do bronze. A integridade da entrada adaptada depende do hash canônico integral, do hash do original, do identificador do artefato e do schema/parser. Alterações de cabeçalho, rotação, unidade, view ou viewport não recebem mapa aproximado. JSON malformado e limites excedidos rejeitam o resultado inteiro, sem truncamento.

**`contract` e `layout` são configuração confiável fornecida pelo host.** O adaptador não autentica um descritor recebido de usuário nem contém uma segunda allowlist independente do descritor. O parâmetro de layout injetável é usado pelos testes para casos sintéticos com novos hashes. Um futuro chamador deve carregar o descritor revisado, impedir que entrada externa selecione/substitua essa configuração e validar separadamente envelope, artefato e procedência bronze. Esta revisão aprova somente o descritor do repositório para os dois hashes documentados.

Os limites examinados são 16 MiB de resultado bruto, 500 páginas, 1.000.000 de itens, 100.000 candidatos e 128 MiB de saída UTF-8. Os testes reduzem cada limite e exigem falha integral. O adaptador não chama banco, rede ou parser e não altera os objetos de entrada. A importação de `canonicalJson` reutiliza a serialização da persistência, sem executar o fluxo de persistência.

## Geometria, valores e contexto

A atribuição respeita centro x em intervalo semiaberto, span com tolerância de 0,1 ponto, região do corpo com epsilon de 0,02 e baseline próxima única. Empates, lacunas e spans que cruzam limites ficam visíveis. Versão/motor 2026 usam 1,4 ponto e os outros campos 0,5; categoria/versão 2013 usam 7,5 e os demais 0,1. Fragmentos são ordenados por y/x/índice, preservando texto reconstruído e rótulo normalizado separadamente. Cabeçalhos fora da ordem visual e exceções de fragmentação são tratados pelos localizadores revisados. Não há preenchimento entre linhas/páginas ou deduplicação por semelhança.

Cada item tem uma disposição primária; referências reutilizadas nos campos e contextos não duplicam a contagem. Ausência de identidade suficiente mantém linha/itens não classificados. Os 176 itens de 2026 classificados como `unclassified_outside_body` permanecem expostos; estar fora do corpo não os transforma automaticamente em rodapé.

Os cinco estados de leitura permanecem distintos. Números são strings decimais, com precisão e sinal lexicais preservados, sem conversão de unidade ou arredondamento binário. Marcadores não viram zero; `#####`, negativos e unidades embutidas não viram número válido. Zero de consumo/autonomia permanece legível, com diagnóstico e sem elegibilidade para cálculo. As estrelas de redução relativa 2013 continuam rótulos.

Foram examinados independentemente os contextos dos **42.248 campos** dos resultados gravados: unidade, combustível, ciclo, modo, cenário, grupo de combustível, aplicação, referência de combustível e protocolo correspondem ao descritor e às regras de código da própria linha. Todo atributo não nulo tem referência de evidência; cabeçalho e valor têm localizadores distintos, e campo ausente tem posição esperada sem evidência inventada de valor.

- `NOx (g/km)` de 2026 é conservado. NMHC 2013 não é renomeado. CO2 total, CO2 fóssil e CO2e, consumos combinados e os quatro campos elétricos equivalentes permanecem separados.
- F/G e D resolvem gasolina/diesel somente no grupo correspondente. E e E100 não são expandidos indevidamente; os quatro campos em km/le têm modo elétrico, combustível nulo e aplicação/referência próprias. MJ/km não herda modo elétrico.
- NBR7024 permanece protocolo com evidência na nota 2013; ciclo continua nulo. Ano-modelo, identidade canônica e propulsão canônica permanecem nulos. Rótulos híbrido/plug-in não geram HEV/MHEV/PHEV/BEV.
- Todos os campos dos candidatos examinados têm `calculationEligible=false` e `publicationStatus=pending_review`; os candidatos mantêm identidade pendente.

As sentinelas cobrem Uno 2/4 portas separados, motor/versão sem troca de coluna, REEV sem inferência, VW adjacentes sem fusão, Aventador sem versão copiada, Panamera final sem incorporar rodapé, diesel, E100, elétrico com E e os quatro campos equivalentes do plug-in flex. O Fiat Fastback com `#####` continua candidato. O único item do corpo sem coluna segura é 2026 p9/i7140; as classes E/E continuam separadas do selo sem texto.

A divergência 2026 permanece explícita: **976 declarados e 968 candidatos demonstráveis**, com evidência p1/i177/i179. Não foram geradas oito linhas adicionais nem afirmado erro do documento ou cobertura visual integral.

## Achados resolvidos e limites da aprovação

Foi reproduzido um defeito com fixture sintética confiável: o código de combustível `toString` atingia propriedade herdada de um mapa e produzia função em `context.fuel`, perdida ao serializar JSON. Os arquivos reais autorizados não contêm esse token. A implementação passou a consultar somente propriedades próprias; regressões cobrem `toString`, `__proto__` e `constructor`, exigindo nulos e preservação por roundtrip JSON. A procedência também passou pela validação canônica antes da cópia, rejeitando valores não JSON, protótipos inesperados e ciclos.

A revisão solicitou ainda distinguir rejeição por schema de rejeição por hash: além da troca de itens com índices inválidos, há agora caso de reordenação com schema válido. Isso evita que uma falha anterior de validação seja apresentada como prova do hash canônico.

Foi examinada também a correção da detecção de modelo órfão: uma associação ambígua a marcas próximas não cria uma nova baseline artificial. Somente ausência de marca dentro da tolerância permite registrar uma linha sem marca; os itens ambíguos continuam não classificados.

Persistência de candidatos, integração a tarefas/leases, vínculo de derivados, revisão de domínio, identidade, anos-modelo, subtipos, cálculo e publicação continuam gates separados. Os resultados não demonstram cobertura visual integral dos PDFs e não resolvem a diferença de oito registros em 2026.
