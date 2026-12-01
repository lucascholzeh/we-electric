# Etapa 4 — candidatos privados dos PDFs INMETRO

2026-11-05. O adaptador puro `we-electric-data/src/catalogo/extraction/inmetroPdf.js` implementa o [contrato fechado](etapa4-pdf-dados.md) e seu [descritor revisado](fixtures/inmetro-pdf-layouts.json). Não lê arquivos, não chama PDF.js, rede, Storage ou banco. Não modifica a extração XLSX, o parser isolado nem a persistência bronze.

`adaptInmetroPdf({ result, provenance, contract, layout?, limits? })` recebe o resultado PDF validado, procedência e configuração confiável. `provenance` exige `sourceSha256`, `originalArtifactId` e `byteLength`; pode conservar metadados adicionais JSON. `contract` é o descritor revisado carregado pelo host, nunca configuração extraída do PDF ou fornecida por uma tarefa não confiável. `layout` opcional deve ser igualmente confiável; quando omitido, é selecionado pelo hash dentro de `contract.layouts`. Os testes sintéticos fornecem descritores de teste deliberadamente revisados para seus próprios resultados; não ampliam a lista operacional.

O adaptador valida schema, integridade canônica integral, vínculo entre hash e artefato, geometria, viewport e cabeçalhos literais por página. Hash, artefato ou layout incompatível produz `unsupported_layout`, referências ao bruto e zero candidatos. Entrada malformada ou limites inválidos/excedidos lançam erro e rejeitam o resultado inteiro. Os limites máximos são 16 MiB de JSON bruto, 500 páginas, um milhão de itens, 100 mil candidatos e 128 MiB de saída. O chamador pode somente reduzi-los. Não há truncamento.

As linhas derivam de âncoras de marca e da geometria real, sem usar as contagens esperadas para gerar veículos. Colunas usam centro em intervalo semiaberto e span com tolerância de 0,1 ponto; atribuições de linha exigem baseline mais próxima única. Empates, lacunas e spans incompatíveis permanecem não classificados. Modelos sem marca estabelecem linhas não classificadas com evidência. Fragmentos seguem y decrescente, x crescente e índice; texto reconstruído e rótulo NFC são separados. A ausência de combustível não impede candidato nem copia combustível de outra linha. Não há continuação de identidade entre páginas.

Cada campo contém estado de leitura, texto, valor lexical, localizadores dos itens, cabeçalho e localizadores, posição esperada e contexto com evidência para cada atributo não nulo. Os localizadores resolvem em `result.pages[pageNumber - 1].items[itemIndex]`, sob a referência imutável em `output.extraction`: hash do original, artefato original, hash canônico do resultado e hash histórico do arquivo bruto. Não é preciso repetir todos os itens ou cabeçalhos em cada campo. Campo ausente tem lista de evidência vazia e posição esperada; posição não vira evidência de valor. Itens em branco podem justificar `empty_text` quando atribuíveis, conservando a disposição primária `whitespace`.

Cada item bruto recebe exatamente uma disposição primária, inclusive os desconhecidos fora do corpo. A saída inclui relatório por página/linha, contagens de estados, multilinhas, diagnósticos por campo e conciliação global. Referências usadas por contexto podem se repetir sem duplicar a contagem. Em 2026 há 176 itens textuais fora do corpo que não têm regra explícita de cabeçalho/metadado/nota; permanecem `unclassified_outside_body`, visíveis para revisão. Não foram chamados genericamente de rodapé.

Números são strings decimais, mantendo precisão e sinal; só a vírgula decimal vira ponto. Zero continua valor com diagnóstico em consumo/autonomia. Tokens negativos não nulos, unidades embutidas e múltiplos itens numéricos são inválidos; marcadores integrais ficam pendentes. Não há conversão de unidade ou correção por plausibilidade. Os quatro campos elétricos equivalentes, CO2 total, CO2 fóssil, CO2e e NOx literal em g/km permanecem distintos. Propulsão declara somente rótulos permitidos. Ano-modelo, identidade canônica e propulsão canônica ficam nulos; todos os campos/candidatos permanecem `pending_review` e indisponíveis para cálculo.

## Verificação reproduzível

Executado em 2026-11-05:

```powershell
cd we-electric-data
node node_modules/vitest/vitest.mjs run src/catalogo/extraction/inmetroPdf.test.js
node node_modules/eslint/bin/eslint.js src/catalogo/extraction/inmetroPdf.js src/catalogo/extraction/inmetroPdf.test.js scripts/verify-inmetro-pdf-candidates.mjs
node scripts/verify-inmetro-pdf-candidates.mjs
```

Os testes cobrem integridade e ordem de chaves, arrays alterados, hashes/layouts/cabeçalhos/viewport não suportados, geometria e empates, multiline e linhas adjacentes, identidade/combustível ausentes, continuação entre páginas, estados de texto, marcadores, zeros, números contaminados, contexto, reconciliação e limites. Rótulos desconhecidos como `toString`, `constructor` e `__proto__` não acessam propriedades herdadas. Procedência fora do contrato JSON é rejeitada.

O verificador lê exclusivamente os dois JSONs e metadados existentes de `.catalogo-local/pdf-review`. Confere os hashes históricos e canônicos, todas as **17 sentinelas**, contagens por página, ausências, multilinhas, marcas piloto, evidência de todos os campos/contextos e as **87.438 disposições**. Repete a adaptação, inverte recursivamente as chaves dos objetos e relê `result` dos bytes produzidos por `extractionEnvelope` real; os três caminhos conservam exatamente o hash de saída. Nenhum PDF é adquirido ou analisado novamente e nenhum banco é acessado.

| Layout | Candidatos | Itens brutos | Resultado |
|---|---:|---:|---|
| 2026, 33 colunas | 968 | 65.736 | Discrepância explícita com 976 declarados; oito linhas não foram fabricadas |
| 2013, 23 colunas | 448 | 21.702 | Total observado coincide com versões declaradas |

O único item textual do corpo não classificado é 2026 p9/i7140, `-`; não foi deslocado ao selo. O `#####` de p5/i115 permanece `invalid_value` no CO2 total, preservando o candidato Fiat Fastback. As contagens observadas são verificações destes hashes, não estimativa de cobertura visual completa.

A execução salva resultados integrais e metadados com SHA-256 em `.catalogo-local/inmetro-pdf-candidates/`, já ignorado pelo Git. O resumo reproduzível está em `verification.json`; o console mostra somente contagens, hashes e diagnósticos limitados. O cache local é evidência de adaptação, não persistência normalizada nem publicação. Persistência de candidatos, revisão e promoção de domínio seguem gates separados.

Gate combinado: Harness full PASS em 2026-11-05T12:45:05.643Z, coletor 664 PASS/8 SKIPPED; revisão independente APPROVE em etapa4-pdf-candidatos-review.md. Recorte aprovado; etapa 4 integral permanece aberta.
