# Etapa 4 — extração textual bruta de PDF

Recorte: PDF.js textual com página e posição, executado exclusivamente no container local. Sem inferir tabela, identidade, ano, combustível ou unidade; sem OCR, normalização, persistência bronze/silver ou publicação. Os originais já adquiridos são lidos do manifesto local, sem novo download.

## Dependência e execução

`pdfjs-dist` está fixado em **6.5.438**, com integridade SHA-512 no lockfile. A [distribuição estável oficial](https://mozilla.github.io/pdf.js/getting_started/) e `npm view pdfjs-dist version engines optionalDependencies dist.integrity --json` confirmaram a versão; o pacote declara Node `>=22.13.0 || >=24`. `npm audit --omit=dev --json` executado após instalação retornou **zero vulnerabilidades**.

Usa `legacy/build/pdf.mjs` e `legacy/build/pdf.worker.mjs`. O build modern falhou no teste sintético em Node 24 com `hashOriginal.toHex is not a function`; o [código oficial recomenda legacy para Node](https://github.com/mozilla/pdf.js/blob/v6.5.438/src/display/node_utils.js). Não foram adicionados polyfills próprios. O contexto contém apenas esses dois módulos JS, metadados/licença, CMaps e fontes padrão locais, além dos arquivos já necessários ao XLSX. Não copia `@napi-rs/canvas`, binários Windows, WASM ou o viewer. Avisos de renderização emitidos no import são suprimidos dentro do worker; exceções continuam diagnósticos explícitos.

O worker entrega bytes por `data`, nunca URL. Usa `stopAtErrors: true`, `isEvalSupported: false`, `useWasm: false`, `useWorkerFetch: false`, fontes locais, `disableFontFace: true`, `useSystemFonts: false`, `enableXfa: false`, range/stream/autofetch desabilitados. A versão 6.5.438 já não possui o avaliador dinâmico antigo; a opção `isEvalSupported: false` permanece declarada e Node também recebe `--disallow-code-generation-from-strings`. Não chama renderização, scripting, ações de anotações, attachments ou rede. [Contrato oficial das opções](https://mozilla.github.io/pdf.js/api/draft/module-pdfjsLib.html).

`extractPdfIsolated({ bytes })` reutiliza os mesmos controles do XLSX: cópia antecipada dos bytes, SHA-256, único arquivo readonly, rede `none`, raiz readonly, UID 65534, capabilities removidas, sem credenciais/workspace/socket Docker, 512 MiB, heap 384 MiB, 1 CPU, 64 PIDs e prazo compartilhado de 120 s. Imagem selecionada por ID imutável e `--pull never`. Entrada até 50 MiB, até 500 páginas e 1.000.000 itens; stdout até 16 MiB e stderr até 64 KiB. Excesso falha sem devolver resultado truncado. A limpeza existente continua obrigatória.

## Contrato de evidência

Saída versão 1: `parser` (nome/versão), `input` (hash/tamanho) e todas as páginas em ordem. Cada página preserva número base 1, `view`, rotação, `userUnit`, viewport em escala 1 (largura, altura e transformação) e itens na ordem retornada pelo PDF.js. Cada item preserva `str`, `dir`, `transform`, `width`, `height`, `fontName`, `hasEOL` e índice base 0. `disableNormalization: true` evita a normalização Unicode opcional; não há trim, reconstrução de linhas/tabelas ou conversão de números/unidades. Esses itens são o resultado textual do PDF.js, não transcrição literal dos operadores binários do PDF.

`pdfSchema.js` valida chaves exatas, versão, hash/tamanho esperado, páginas/índices sequenciais, coordenadas finitas, geometria, direção, EOL e limite de saída. O host importa somente esse contrato e o runner, nunca PDF.js. O manifesto da imagem registra versões, opções/limites e SHA-256 de cada arquivo fornecido ao build, mais o hash agregado ordenado `buildInputsSha256` e digest da base. Nenhum timestamp/UUID é inserido na saída bruta.

Diagnósticos: `PDF_FORMAT`, `PDF_INVALID`, `PDF_ENCRYPTED`, `PDF_PAGE_LIMIT`, `PDF_ITEM_LIMIT`, `DOCUMENT_SIZE`, `OUTPUT_LIMIT`, além dos códigos do runner. PDFs com senha são recusados sem pedir senha; arquivos criptografados com senha vazia também são recusados via permissões do documento. Falha de página invalida a extração inteira. PDFs de imagem podem ter páginas sem itens: isso não produz OCR nem afirma ausência de conteúdo visual. Recuperações estruturais que o próprio PDF.js tolera não constituem uma certificação de conformidade PDF.

## Verificação reproduzível

Na pasta `we-electric-data`:

```powershell
node scripts/build-catalogo-parser.mjs
node node_modules/vitest/vitest.mjs run src/catalogo/extraction/pdf.test.js src/catalogo/extraction/isolatedRunner.test.js src/catalogo/extraction/workbook.test.js src/inmetro/sheetjsCompatibility.test.js
node scripts/verify-catalogo-pdf.mjs
```

O verificador executa duas vezes um PDF sintético com posições conhecidas, CropBox/Rotate/UserUnit e ação JavaScript inerte, incluindo mutação posterior do Buffer do chamador. Testa PDFs corrompido, com senha, criptografado com senha vazia, 501 páginas e entrada acima de 50 MiB. Executa os probes reais existentes de isolamento/timeout/excesso de saída na nova imagem e compara o hash de um XLSX à evidência anterior, sem repetir os outros três.

Cada um dos dois originais INMETRO é extraído uma vez e preservado integralmente em `.catalogo-local/pdf-review/<sha256>.raw.json`; `<sha256>.metadata.json` registra original, hash da saída e manifesto completo da imagem. `verification.json` concentra os resultados. Todos são ignorados pelo Git e servem à revisão semântica posterior. Reexecução reutiliza o cache apenas se hash dos bytes, identidade da entrada, schema, imagem e insumos coincidirem; divergência falha. O cache não é persistência bronze nem prova de fidelidade semântica ao documento.

## Resultado executado

Build final: `sha256:bca467484d4fc6154c22cbc5940579f4d965303e50b64f830b33757c112a78db`, insumos `a16e838a2e76ff0ecd8be5f2b69ead63079d05576c0c927c95e8cafa614dbb67`. **25/25 testes** nos quatro arquivos indicados; ESLint dos dez arquivos JS/MJS do recorte passou. O verificador real passou: dois parses idênticos do sintético, seis diagnósticos negativos, três probes de isolamento e hash de um XLSX idêntico à baseline. O teste sintético confirmou `hasEOL: true` no primeiro texto, preservando a quebra de linha devolvida pelo PDF.js.

| Original do manifesto | Páginas | Itens | Bytes do JSON bruto | SHA-256 da saída |
| --- | ---: | ---: | ---: | --- |
| INMETRO 2026, `43e928f8…` | 9 | 65.736 | 10.630.940 | `e5a3a9ee7c7915f40e00cc2cd2c423f48e358983abe54183389c948ada2d52ed` |
| INMETRO 2013, `40e6bae5…` | 18 | 21.702 | 4.024.117 | `b2695edf4d31972fcd29fb5c6609bfec1a0507b7a041c78d0a9ea6f87aefc166` |

Ambos foram extraídos uma única vez; o JSON integral e os metadados estão no cache descrito acima. A execução com imagem mínima e sem canvas concluiu todos os PDFs sintéticos/reais, comprovando esse caminho textual em Node 24 Linux. A base é `node@sha256:c86ecead9e55a5210ac1727de38a4ca840bf03dcaf34dc9749addbf383b1920c`. O timeout real do probe usa 2 s pelo mesmo executor; o limite operacional permanece 120 s. O Harness full e as revisões independentes são responsabilidade do gate coordenador. A conclusão deste recorte não aprova o gate completo da etapa 4.

Gate técnico do recorte **APROVADO**: Harness full `2026-11-05T02:18:05.397Z`
PASS, coletor 526 PASS/8 SKIPPED, backend81/frontend56/Harness243, lint/build/scanner
PASS e audit produção coletor zero. Os oito testes SQL opt-in não foram executados
pelo full. Auditorias preexistentes backend7/frontend8 permanecem. Evidência em
`.claude/observability/state/last-validation.json` e log mensal correspondente;
integração Docker em `verification.json`, separada dos NOT VERIFIED genéricos do
Harness. Revisões independentes `etapa4-pdf-review.md` APPROVE e
`etapa4-pdf-security.md` PASS. Interpretação dos documentos e persistência das
extrações no bronze são os próximos blocos, sem aprovação antecipada.
