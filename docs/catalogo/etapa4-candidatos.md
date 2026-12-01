# Etapa 4 — candidatos de linha INMETRO

Implementado o contrato fechado em [etapa4-inmetro-colunas.md](etapa4-inmetro-colunas.md), usando o [descritor local](fixtures/inmetro-layouts.json). A função pura `adaptInmetroWorkbook({ workbook, manifest, layout })` está em `we-electric-data/src/catalogo/extraction/inmetro.js`; não faz I/O, não importa o parser e não acessa banco ou serviços externos.

Cada candidato preserva os 28 campos originais, localizadores de célula e cabeçalho, contexto com evidência por atributo, estados de leitura e diagnósticos. Ausência física e stub/null permanecem distintos. Fórmula e cache são preservados, sem promoção do cache. Decimais exigem correspondência integral; marcadores continuam pendentes. Cabeçalhos repetidos atualizam a evidência vigente; linhas vazias, não classificadas e abas não suportadas permanecem no relatório. Coordenadas duplicadas/inconsistentes e limites excedidos rejeitam a adaptação inteira.

Não há conversão entre km/le, km/l ou MJ/km; combustível e ciclo continuam nulos. Os slots de consumo permanecem separados. Derivados mantêm `kind: derived`, `provenanceStatus: incomplete` e `parentArtifactId: null`. Nenhum candidato recebe identidade canônica, ano-modelo inferido, deduplicação, aprovação de publicação ou elegibilidade para cálculo.

## Validação local

Executados a partir de `we-electric-data`:

```text
node node_modules/vitest/vitest.mjs run src/catalogo/extraction/inmetro.test.js
node node_modules/eslint/bin/eslint.js src/catalogo/extraction/inmetro.js src/catalogo/extraction/inmetro.test.js scripts/verify-inmetro-candidates.mjs
node scripts/verify-inmetro-candidates.mjs
```

Resultado: 58 testes herméticos PASS; lint focado PASS; verificador real PASS com 3.799 candidatos distintos e 43 verificações de sentinelas. Os testes cobrem decimais estritos, marcadores, ausência/stub/zero/erro, fórmula/cache, cabeçalhos repetidos e parciais (inclusive com espaços), linhas vazias/não classificadas, layouts não suportados, abas ocultas/vazias, mesclas, entradas malformadas e limites operacionais. Há teste do teto de saída no byte exato e um byte abaixo, sem sucesso truncado.

O verificador lê exclusivamente os quatro JSONs integrais já referenciados em `.catalogo-local/raw-review/manifest.json`. Não reabre XLSX. Confere todas as células e cabeçalhos originais, os 28 contextos/evidências, os estados de procedência e identidades pendentes e a unicidade dos identificadores por linha. Executa novamente cada adaptação e compara o SHA-256 da saída serializada para verificar estabilidade. Preserva separadamente os Hyundai/HB20/Limited das linhas 16 e 17 de 2026, inclusive motor e transmissão diferentes.

| Rótulo local | Candidatos | Parsed | Marcadores pendentes | Ausentes | Empty | Inválidos |
|---|---:|---:|---:|---:|---:|---:|
| 2023 | 952 | 20.314 | 6.252 | 29 | 0 | 61 |
| 2024 | 1.193 | 25.286 | 8.064 | 0 | 54 | 0 |
| 2025 | 893 | 18.710 | 6.252 | 0 | 41 | 1 |
| 2026 | 761 | 15.962 | 5.323 | 23 | 0 | 0 |
| Total | 3.799 | 80.272 | 25.891 | 52 | 95 | 62 |

As 62 métricas inválidas conservam os textos contaminados de 2023 e `s:#VALUE!` em Q538 de 2025. Um zero de consumo/autonomia em 2025 recebe `zero_measurement_requires_review`. Os 106.372 campos têm diagnóstico de procedência incompleta; os 53.186 campos numéricos têm diagnóstico independente de contexto pendente. Estes diagnósticos não invalidam a preservação bruta nem autorizam corrigir o domínio.

## Hashes reproduzíveis

Os SHA-256 do artefato XLSX são os do descritor e do manifesto, conferidos contra `workbook.input`; o verificador não lê nem recalcula o hash dos XLSX. Os hashes abaixo são calculados sobre os bytes dos JSONs em cache e sobre `JSON.stringify(output)` do adaptador 1.0.0, respectivamente.

| Rótulo | JSON bruto SHA-256 | Saída SHA-256 |
|---|---|---|
| 2023 | `91219289fdd717505dbad26fb3baca64779543868e9a9812bda66d378c690c47` | `b9207fea4af8ef3ee6c043cb90b235cab5862e2b89cfc236fb72b01812fd6273` |
| 2024 | `a9b997aea6ebc3f3509edfb0cadc2c930a5fb98ef57704271658c67978bb60af` | `250082aa53e77c4107c38d8ba5b8dac15e25468b77615fee44edc75abf9483af` |
| 2025 | `1c3287e143baf853aa559a05c7646ded9ea6ad69ff5cd6b19ac1c16e7aca50e3` | `0b464500327d8b3493ba66f8d2220f20449a1f8777de7bea1d40c3bc054bef21` |
| 2026 | `d09ff7784731c764d794a65844a4916d86323a795beb5a46af9fbc6da1cb2c8b` | `f36bf79203bf74b8ea92a51e7004b5217f7b09f7abdae2adc4bd93e87db07231` |

O resumo local `.catalogo-local/inmetro-candidates-review.json` contém contagens, hashes, diagnósticos e evidência das sentinelas. As saídas completas, entre 25 e 40 MB por workbook, não são persistidas. O resumo não inclui timestamp variável e pode ser regenerado pelo comando acima.

Revisão deste recorte: sem alteração de contratos anteriores, dependências, logger, ambiente ou configuração; entradas e limites conferidos antes do mapeamento; originais mantidos sem propagação de mesclas. O vínculo aos documentos originais e às legendas segue pendente. Esta entrega conclui apenas `raw workbook → candidatos de linha`; não encerra a etapa 4 nem aprova o conteúdo para publicação ou cálculo.
