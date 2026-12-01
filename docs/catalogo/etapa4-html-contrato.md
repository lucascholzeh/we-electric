# Etapa 4 — contrato mínimo de extração HTML

Data: 2026-11-05. Análise documental; implementação, build, auditoria e testes HTML ainda **NOT VERIFIED**. Plano oficial aprovado; baseline full 664 informado pelo coordenador. Nenhum código, dependência, banco ou Harness alterado neste bloco.

## Decisão e fronteira

Adicionar extração bruta HTML offline ao runner isolado existente, com perfil fechado, imagem e manifesto próprios. Reutilizar criação/execução/limpeza Docker e validação de limites, sem transformar configuração em parâmetros livres. Texto, atributos, links e tabelas são evidência documental; não há interpretação automotiva, conectores, normalização, silver, publicação, navegação ou persistência HTML neste incremento.

| Alternativa | Consequência | Decisão |
|---|---|---|
| Reconstruir imagem PDF/XLSX com Cheerio | Muda ID/build; `persist.js` rejeita o descriptor e pode impedir replay já aprovado. | Rejeitada. |
| Imagem/manifesto HTML separados; runner compartilhado com ramificação fixa | Preserva contratos PDF/XLSX, permite validar e aprovar HTML independentemente. | Adotada. |
| Runner HTML integralmente duplicado | Evita alteração no runner, mas duplica controles de segurança e cleanup. | Desnecessária. |

Manter `.catalogo-local/parser/image.json`, tag `we-electric-catalogo-parser:local`, Dockerfile e script de build PDF/XLSX sem alteração. Imagem aprovada: `sha256:bca467484d4fc6154c22cbc5940579f4d965303e50b64f830b33757c112a78db`; build aprovado: `a16e838a2e76ff0ecd8be5f2b69ead63079d05576c0c927c95e8cafa614dbb67`. Não mudar `persist.js`, `PDF_VERSION`, opções PDF, schema PDF ou descriptor fixo; não reconstruir a imagem existente nem reparsear caches.

HTML terá `.catalogo-local/parser/html-image.json`, tag `we-electric-catalogo-html-parser:local`, manifesto `schemaVersion: 1`, `format: html`, `parserName: cheerio`, versão exata, versão de contrato/validador, opções/limites, `imageId`, `baseDigest`, lista ordenada de inputs e `buildInputsSha256`. Runner valida perfil completo e imagem local pelo ID, com `--pull never`. Nome/caminho/imagem/entrypoint/opções não são selecionáveis pelo documento, CLI ou payload. `extractHtmlIsolated({ bytes })` é a única nova entrada de extração.

## Dependência e build

Consulta read-only `npm view cheerio version engines dependencies dist.integrity dist.tarball --json` em 2026-11-05 retornou **Cheerio 1.2.0**, engines **Node >=20.18.1**: compatibilidade declarada com Node 24. Fixar `cheerio: 1.2.0` e lockfile; a compatibilidade real e ausência de HIGH/CRITICAL relacionadas dependem da instalação/auditoria e do teste em container.

- Tarball: `https://registry.npmjs.org/cheerio/-/cheerio-1.2.0.tgz`.
- Integridade publicada: `sha512-WDrybc/gKFpTYQutKIK6UvfcuxijIZfMfXaYm8NMsPQxSYvf+13fXUJ4rztGGbJcBQ/GF55gvrZ0Bc0bj/mqvg==`.
- Usar parser HTML padrão parse5, `cheerio.load` sobre string já decodificada, modo documento, `scriptingEnabled: false`, `sourceCodeLocationInfo: true`. Não usar `fromURL`, fetch, browser ou carregamento de recursos. A opção scripting controla interpretação de `noscript`, não é a barreira de isolamento.
- Não usar `cheerio/slim` neste contrato: htmlparser2 tem reparos diferentes dos navegadores. parse5 fornece a semântica HTML e localização dos nós; nós inseridos implicitamente devem ser identificáveis como tais. Referência primária: [configuração Cheerio](https://cheerio.js.org/docs/advanced/configuring-cheerio/).
- Build novo com contexto temporário explícito: somente worker, parser, schema, package mínimo e fechamento transitivo das dependências realmente necessário. Nenhum `COPY` do workspace/node_modules inteiro, credenciais ou instalação durante build. Registrar todos os arquivos copiados e integridade no manifesto; build sem rede. Usar base Node 24 por digest, preferindo o digest já disponível, sem atualizar a base PDF.

## Entrada, saída e localizadores

V1 aceita bytes HTML **UTF-8**, com ou sem BOM; decodificação fatal, preservando a posição do BOM na string de referência. UTF-8 inválido, BOM de outra codificação ou declaração HTML de charset conflitante geram `HTML_ENCODING`; não substituir caracteres nem adivinhar charset. Ausência de declaração aceita UTF-8 válido. A limitação é explícita; ampliação de encoding exigirá nova versão de contrato. O original INMETRO declara UTF-8.

Envelope JSON estrito: `schemaVersion: 1`, `parser: { name: cheerio, version: 1.2.0 }`, `input: { sha256, byteLength }`, `document: { encoding: utf-8, offsetUnit: utf16-code-unit, textLength }`, `nodes`, `links`, `tables`. SHA e bytes são recalculados no worker e comparados pelo host ao snapshot de entrada. Não incluir timestamps, caminhos locais ou valores aleatórios.

`nodes` é vetor plano em pré-ordem determinística; cada registro tem índice único, índice do pai ou null, tipo (`element`/`text`), caminho estrutural e localizador. O caminho é sequência de índices zero-based dos filhos DOM; comentários e demais tipos contam nas posições mesmo quando não emitidos. Elementos incluem tag, namespace e atributos como vetor ordenado de nome/namespace/valor/localizador, evitando chaves de objetos controladas pela página. Textos incluem o valor decodificado, sem trim ou colapso de espaços. Não concatenar texto de ancestrais, evitando duplicação quadrática. Texto dentro de script/style/template permanece dado inerte, reconhecível pela ancestralidade; não se afirma visibilidade visual nem executa JSON-LD.

Localizador é `startOffset/endOffset` inteiro, intervalo semiaberto na string UTF-8 decodificada, com `0 <= start < end <= textLength`; **não são offsets de bytes**. Elementos/atributos usam localização de origem fornecida por parse5, texto usa seu próprio intervalo. Elemento implícito tem localizador null e `synthetic: true`, nunca coordenada inventada. Caminho e índice distinguem IDs HTML repetidos. Grafia original/entidades/atributos duplicados continuam recuperáveis no original pelo intervalo do elemento; atributos extraídos representam a interpretação DOM, não uma cópia lexical perfeita.

`links` referencia índices de elementos `a`/`area` com `href` e contém o valor do atributo decodificado. Não resolver URL relativa, aplicar `<base>`, filtrar esquemas ou baixar destino: `javascript:`, `data:`, fragmentos e URLs externas são strings inertes. Texto do link é recuperável pelos nós descendentes. O consumidor futuro validará destino antes de qualquer aquisição.

`tables` lista cada elemento table em ordem documental com índice de nó, linhas e células por referência aos nós. Linha tem índice zero-based dentro da tabela; célula tem índice zero-based na linha e tipo `th`/`td`. Usar o ancestral table mais próximo para evitar misturar tabelas aninhadas; preservar grupos thead/tbody/tfoot pelos nós. `rowspan`/`colspan` são atributos brutos; não expandir grade, inferir cabeçalhos/unidades nem duplicar células. Tabela vazia é válida. Todos os valores continuam vinculados ao original e a um nó/localizador.

Validador host não importa Cheerio: aceita somente chaves previstas, tipos finitos, índices sequenciais, pais anteriores, caminhos consistentes, referências existentes e corretas por tipo, ranges válidos, limites e tamanho final serializado. Resultado estranho ou divergente falha fechado com `PARSER_INVALID_RESULT`. Não renderizar nenhum conteúdo extraído como HTML.

## Limites e erros

Preservar os controles atuais: entrada 50 MiB, saída JSON 16 MiB, prazo total 120 s, memória/swap 512 MiB, heap Node 384 MiB, 1 CPU, 64 PIDs, usuário 65534, filesystem read-only, único arquivo de entrada read-only, sem rede/capabilities/credenciais, `no-new-privileges`, core=0, logs Docker desabilitados e stderr limitado. Worker HTML usa também `--disallow-code-generation-from-strings`.

Adicionar limites fixos HTML: 100.000 nós DOM visitados (inclusive não emitidos), profundidade 256, 200.000 atributos, 500 tabelas e 100.000 células no total. HTML representa um único documento, sem paginação; o limite PDF de 500 páginas permanece intacto. Traversal iterativo e tamanho de saída incrementalmente controlado; estouro nunca produz sucesso truncado. Timeout/OOM na construção do DOM continuam contidos pelo container.

Allowlist nova: `HTML_ENCODING`, `HTML_LIMIT`, `HTML_INVALID`; reutilizar códigos existentes de tamanho, saída, timeout, versão, configuração e cleanup. Documento vazio/falha de parsing gera diagnóstico; HTML malformado reparável segue o DOM parse5, sem prometer fidelidade a uma execução de navegador. Falha na limpeza continua anulando sucesso, como hoje.

## Fixture e aceites do próximo bloco

Original existente: `.catalogo-local/originals/c97a7e4bc311ce983b28c4b16992c5a404d81c4874320ac52313f713e6a16187.html`, 159.054 bytes, artifact `34646338-fb5c-47ba-819d-94c06f79b791`, manifesto `inmetro-manifest.json`. Hash local conferido nesta análise. Reusar sem download e sem chamadas Firecrawl; preservar termos de uso privados, sem publicar derivados.

1. Fixtures sintéticas cobrem texto/entidades/espaços/emoji, atributos e IDs repetidos, UTF-8 com BOM, encoding inválido/conflitante, links relativos/base/esquemas perigosos, script/event handler/iframe inertes, reparo de HTML e nós implícitos, tabelas vazias/aninhadas, spans e cabeçalhos múltiplos. Verificar que cada intervalo aponta ao trecho esperado no original.
2. Resultado determinístico em duas execuções offline; host rejeita hash/bytes/versão/ranges/índices/referências falsos, chaves extras e limites ultrapassados. Excesso falha com diagnóstico, sem JSON parcial aceito.
3. Container real lê original local e fixtures; comprovar sem rede, read-only, usuário/limites, ausência de execução JS e cleanup após sucesso, timeout, limite e erro. Original INMETRO deve produzir textos e links rastreáveis; tabelas sintéticas cobrem o caso se o índice real não as contiver.
4. Snapshot de `image.json`, descriptor PDF e resultado de carregamento aprovado idênticos antes/depois. Regressões PDF/XLSX e persistência PDF passam; cache válido continua retornando `reused: true` sem invocar runner. Verificação não reconstrói imagem PDF nem reprocessa originais PDF.
5. Instalação exata + auditoria, testes unitários/integração isolada, Harness full e revisões independentes conforme plano antes de aprovar HTML. Nenhuma alegação de gate completo da etapa 4 apenas por esse bloco.

## Próximos arquivos e sequência

1. Dependência exata: `we-electric-data/package.json`, `package-lock.json`.
2. Novos `src/catalogo/extraction/htmlSchema.js`, `html.js`, `htmlWorker.mjs` e testes adjacentes.
3. Novo `containers/catalogo-html-parser/Dockerfile`, `scripts/build-catalogo-html-parser.mjs`; extensão pequena e fechada de `isolatedRunner.js`/testes para formato, manifesto, validação e códigos HTML. Reutilizar helpers de ambiente, prazo, diretório seguro e cleanup.
4. Novo `scripts/verify-catalogo-html.mjs` com fixtures reais locais e sintéticas, regressões existentes e evidência de isolamento/preservação PDF. Documentar resultados sem alterar Harness.

Não editar `persist.js`, schemas/migrations SQL, runtime de aquisição ou CLI de persistência neste bloco. Persistir HTML exigirá contrato posterior específico; a saída bruta isolada não autoriza reutilizar o descriptor PDF para HTML.
