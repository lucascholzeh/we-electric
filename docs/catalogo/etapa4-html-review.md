# Etapa 4 — revisão independente do HTML bruto

2026-11-06. **Veredito final de código: APPROVE.** Os dois findings IMPORTANT de atributos SVG foram corrigidos e rechecados. Zero CRITICAL e zero IMPORTANT abertos neste escopo. A aprovação cobre o incremento de extração HTML bruta offline; não declara concluída toda a etapa 4.

## Escopo

Leitura direta integral de `we-electric-data/src/catalogo/extraction/{html.js,htmlSchema.js,htmlWorker.mjs,html.test.js,isolatedRunner.js,isolatedRunner.test.js}`, `scripts/build-catalogo-html-parser.mjs`, `containers/catalogo-html-parser/Dockerfile` e `package.json`. No lockfile foram conferidos os registros do Cheerio e dependências DOM/parse5, versões, integridades e layout; mudanças anteriores de PDF, Supabase e aquisição ficam fora deste parecer. Os arquivos novos estão untracked, portanto foram lidos diretamente.

Critérios: [etapa4-html-contrato.md](etapa4-html-contrato.md), `.claude/skills/pr-review/SKILL.md`, `.claude/agents/reviewer.md`, `.claude/memory/patterns.md` e `C:/Users/User/.codex/RTK.md`. Nenhuma implementação foi editada nesta revisão.

## Findings reproduzidos

| Severidade | Arquivo:linha no primeiro snapshot | Entrada e falha | Correção solicitada |
|---|---|---|---|
| IMPORTANT | `we-electric-data/src/catalogo/extraction/html.js:56` | `<svg viewBox="0 0 1 1"></svg>` e `<svg><linearGradient gradientUnits=userSpaceOnUse></linearGradient></svg>` geram `HTML_INVALID`: nomes DOM camelCase não localizam as chaves lexicais lowercase de parse5. | Usar a grafia qualificada de localização fornecida por parse5, preservando nome DOM e intervalo original. |
| IMPORTANT | `we-electric-data/src/catalogo/extraction/html.js:52` | `<svg><a href=plain xlink:href=namespaced>x</a></svg>` perde o atributo `href` sem namespace e o link correspondente. O adapter domhandler colapsa atributos com o mesmo nome local. | Preservar o vetor parse5 completo por nome e namespace antes do colapso, inclusive em reparos/clones, sem inferência lexical; adicionar regressão para as duas ordens dos atributos. |

As reproduções iniciais foram probes locais focados sobre entradas sintéticas. No recheck delimitado, `html.js` passa a consultar localizadores lexicais lowercase e conserva o vetor parse5 original em WeakMap pelo treeAdapter, incluindo namespace e adoção de atributos. Os testes de SVG preservam `viewBox`, `gradientUnits`, ambos os atributos `href`/`xlink:href`, seus namespaces e o link simples nas duas ordens. Ambos os findings estão **RESOLVIDOS**. A fixture sintética do verificador real também cobre esses atributos e passou na imagem final.

## Critérios já inspecionados

O extrator separa texto por nó, mantém atributos como vetor, usa offsets UTF-16 e conserva BOM na referência. O traversal é iterativo, conta nós não emitidos e fragmentos de template, distingue pais emitidos de posições DOM e mantém tabela aninhada vinculada ao ancestral mais próximo. Links são strings inertes, sem resolução, aquisição ou normalização.

O host importa somente schema, valida chaves e referências, recalcula identidade e comprimento UTF-16 da entrada, e exige o perfil fixo HTML separado. O worker lê caminho fixo. O build seleciona o fechamento transitivo e produz manifesto ordenado, sem reconstruir PDF; os comandos PDF/XLSX mantêm ramificações próprias. A evidência final confirma manifesto e descriptor PDF preservados; a regressão de cache permanece no conjunto de testes coordenado, sem replay de originais nesta revisão.

Há recusa deliberada de reparos que mesclam atributos de um segundo `<html>`/`<body>` sem localizador parse5 no elemento receptor. O teste exige `HTML_INVALID`; a limitação precisa constar no relatório final, pois nenhum intervalo será inventado para tornar o caso aceito.

Ficam fora do escopo persistência HTML, inferência automotiva, DOM visual, navegação, silver, publicação e alterações SQL. Não foram repetidos Harness full, build ou parsing real nesta revisão.

## Evidência final e recheck delimitado

Foram relidos os arquivos dos findings, `html.test.js`, `htmlSchema.js`, `isolatedRunner.js`, o build/Dockerfile HTML e `scripts/verify-catalogo-html.mjs`. A correção LOW de caminhos/prazo descrita no parecer de segurança permanece aplicada. Nenhum código de implementação foi alterado pelo revisor; somente estes pareceres foram atualizados por solicitação do coordenador.

Leitura direta de `.catalogo-local/html-review/verification.json`: imagem `sha256:4a6d56589a6ee2ea2b135f5cc5c6b942fa77f63dfb393cbef2c169a43f088a78`, build `59556aef6f0cf4f643dc9c6f3ad98fbe08afb961be81be1576696720ad54d157`. O manifesto tem 1.217 inputs; os hashes de `html.js`, `htmlSchema.js` e `htmlWorker.mjs` conferem com os fontes atuais.

O original INMETRO local de 159.054 bytes foi extraído duas vezes com igualdade: 4.198 nós, 466 links e zero tabelas. As tabelas vazias/aninhadas são cobertas pela fixture sintética. Resultado bruto de 1.036.044 bytes, SHA-256 `00f053c1b093049eac580f3fb98c9993e9179fc8318d22e131e9c91e933c8f83`; conferência independente do hash do arquivo salvo passou. O sintético também é determinístico e seu hash salvo confere. O relatório registra nove diagnósticos esperados, localizadores, mutação da entrada pelo chamador ignorada, controles Docker, timeout, limite de stdout e cleanup.

A mudança final de fixture é legítima: o texto único de 16 MiB esgotava o heap V8 durante parsing (exit 139, stdout vazio), antes da validação de saída. `.catalogo-local/html-review/output-diagnostic.json` comprova a causa. A nova entrada de 3.149.312 bytes distribui U+0001 em 512 parágrafos: só o texto serializado exigiria 18.874.368 bytes, acima do limite fixo de 16.777.216. Ela produz `OUTPUT_LIMIT`, exit 1 e stdout vazio no container real, sem aumento de memória, prazo ou limites. Alteraram-se apenas teste e verificador, sem necessidade de reconstruir a imagem.

Preservação PDF comprovada antes/depois no verificador: manifesto SHA-256 `029ea9d9906a3215cf9462051c3bd54d2c224af18b9194141fa533421b8041c3`; descriptor SHA-256 `4f4b249f2b00bccf8d37e040c64aedd5d95ff69566479776ebab036548d83374`; imagem/build aprovados inalterados e carregamento aprovado idêntico. O hash atual do manifesto também foi conferido independentemente. Não houve rebuild nem reparse PDF/XLSX neste fechamento.

Full final após a alteração da fixture, informado pelo coordenador: **PASS**, coletor 687 testes/8 skip, backend 81, frontend 56 e Harness 243; lint/build/scanner (157)/syntax (94) passaram e auditoria de produção do coletor retornou zero vulnerabilidades. As regressões de PDF/XLSX/persistência/cache integram esse conjunto coordenado. Não houve repetição dessas suítes pelo revisor.
