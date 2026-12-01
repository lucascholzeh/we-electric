# Etapa 4 — revisão independente do PDF bruto

2026-11-04. **Veredito: APPROVE no recorte PDF revisado.** Zero findings CRITICAL ou IMPORTANT. Esta aprovação cobre extração textual bruta com página e geometria, contrato de retorno e extensão do isolamento existente; não encerra a etapa 4 nem aprova interpretação automotiva, normalização ou publicação.

Revisão por leitura seguindo `.claude/skills/pr-review/SKILL.md`, `.claude/agents/reviewer.md` e `.claude/memory/patterns.md`, com baseline XLSX em [etapa4-review.md](etapa4-review.md). Nenhuma implementação ou teste foi alterado por esta revisão. Sem aquisição, pesquisas externas, leitura de `.env`, banco ou execução do loader legado.

## Escopo lido

Doze arquivos lidos integralmente: `we-electric-data/src/catalogo/extraction/{pdf.js,pdfSchema.js,pdfWorker.mjs,isolatedRunner.js,pdf.test.js,isolatedRunner.test.js}`, `we-electric-data/scripts/{build-catalogo-parser.mjs,verify-catalogo-pdf.mjs,verify-catalogo-parser.mjs,fixtures/pdf.mjs}`, `we-electric-data/containers/catalogo-parser/Dockerfile` e `we-electric-data/package.json`. No lockfile foram revisados o diff relacionado e o registro exato de `pdfjs-dist`, incluindo versão, URL, integridade, engine e dependência opcional; não a totalidade das dependências anteriores. O diff agregado do workspace contém trabalhos anteriores fora deste parecer.

Comparados os contratos `etapa4-extracao.md`, `etapa4-isolamento.md` e `etapa4-pdf.md`. A mudança final da asserção sintética de `hasEOL` para `true` foi relida: acompanha o fim de linha retornado pelo PDF.js sem alterar o extrator.

## Findings

| Severidade | Arquivo:linha | Problema | Cenário concreto | Sugestão |
|---|---|---|---|---|
| — | — | Nenhum bloqueador concreto identificado no recorte. | — | — |

## Critérios avaliados

- **Corretude:** percorre todas as páginas em ordem e conserva itens, texto, direção, transformação, dimensões, fonte e EOL retornados pelo PDF.js. Preserva CropBox/view, rotação, UserUnit e viewport. Não reconstrói tabelas, não converte unidades e não promove texto a veículo/ano/combustível. PDF de imagem pode devolver páginas sem texto; isso não significa ausência de conteúdo visual.
- **Arquitetura:** o host importa somente runner/schema, sem PDF.js, configuração, logger, rede ou banco. Copia bytes antes do primeiro `await`, calcula hash/tamanho e valida o JSON completo antes de retornar. O formato seleciona apenas mount/worker fixos de XLSX ou PDF.
- **Qualidade e limites:** schema exige chaves exatas, versão, identidade da entrada, páginas/itens sequenciais e geometria finita. Entrada, páginas, itens, saída, memória, CPU e prazo são limitados. Erros invalidam a extração inteira; diagnósticos permitem somente códigos conhecidos, sem stderr arbitrário. A limpeza existente continua obrigatória.
- **Compatibilidade:** PDF.js está fixado em 6.5.438 com SHA-512; a imagem Node 24 atende ao engine do pacote. O build usa a distribuição legacy e dados locais, sem viewer, WASM ou canvas nativo. O worker XLSX mantém seu comando e há regressão de hash na nova imagem.
- **Manutenção e testes:** manifesto registra digest da base, imagem imutável, versões, opções/limites e hashes dos insumos. Testes de contrato distinguem texto literal, coordenadas, índice, versão, entrada e campos desconhecidos; integração real complementa os mocks.

**Checklist:** Correctness ☑ · Architecture ☑ · Quality ☑ · Performance ☑ · Compatibility ☑ · Maintainability ☑ · Testes proporcionais ao recorte ☑.

## Evidência final

Inspecionados `.catalogo-local/parser/image.json` e `.catalogo-local/pdf-review/verification.json`:

- Imagem principal: `sha256:bca467484d4fc6154c22cbc5940579f4d965303e50b64f830b33757c112a78db`.
- Insumos agregados: `a16e838a2e76ff0ecd8be5f2b69ead63079d05576c0c927c95e8cafa614dbb67`.
- Sintético executado duas vezes com igualdade, mutação posterior do Buffer ignorada e geometria conhecida. Recusas reais registradas para formato inválido, PDF corrompido, senha, senha vazia, 501 páginas e entrada acima de 50 MiB.
- Três probes atuais: controles de isolamento, timeout de 2 s pelo executor limitado e saída acima de 16 MiB. O prazo normal permanece 120 s. O teste de ação JavaScript é específico e é complementado pela leitura das APIs chamadas; não prova ausência universal de falhas do parser.
- Um XLSX conservou o hash de saída do baseline: `91219289fdd717505dbad26fb3baca64779543868e9a9812bda66d378c690c47`.

| PDF original (SHA-256) | Páginas | Itens | Bytes do JSON |
|---|---:|---:|---:|
| `43e928f89a526f7b59013faca3501b2b0716e5a8cdc2e097b8653638aa688ba0` | 9 | 65.736 | 10.630.940 |
| `40e6bae5e3ef1b26b67e9c5d8c26afad526104602739769a78aa1bec15411620` | 18 | 21.702 | 4.024.117 |

**Checagens próprias desta revisão:** leitura dos dois JSONs brutos e respectivos metadados, recálculo de SHA-256/tamanho, validação com `validatePdfResult`, reconciliação de contagens e identidade de imagem. Também conferidos o hash agregado dos insumos e os hashes atuais de `pdf.js`, `pdfSchema.js` e `pdfWorker.mjs` contra o manifesto. Nenhum PDF foi interpretado no host por esta revisão.

**Execuções informadas pelo implementador, sem repetição nesta revisão:** `node scripts/build-catalogo-parser.mjs` concluído; `node node_modules/vitest/vitest.mjs run src/catalogo/extraction/pdf.test.js src/catalogo/extraction/isolatedRunner.test.js src/catalogo/extraction/workbook.test.js src/inmetro/sheetjsCompatibility.test.js` passou 25/25; ESLint dos dez arquivos JS do recorte passou; `node scripts/verify-catalogo-pdf.mjs` concluiu e gerou a evidência inspecionada. Não foi repetida suíte completa, integração ou Harness full; o gate global é registrado pela coordenação após a árvore estável.

## Limites e fora do escopo

As contagens e hashes demonstram extração estrutural completa segundo o contrato, não fidelidade semântica dos valores automotivos. Os dois originais foram extraídos uma vez cada; o determinismo executado duas vezes refere-se ao sintético. O limite de um milhão de itens foi inspecionado no código, sem fixture real adicional nessa fronteira.

Persistência bronze/silver, vínculo semântico com os XLSX convertidos, normalização, identidade, OCR, HTML, consolidação, API/DB e publicação permanecem fora desta aprovação. A revisão de segurança e o Harness full têm pareceres/resultados próprios. Não houve reaprovação integral do baseline XLSX nem das alterações anteriores de dependências ou de outros aplicativos.
