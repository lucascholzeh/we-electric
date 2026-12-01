# Etapa 4 — extração HTML bruta offline

2026-11-06. **Implementação, verificação Docker HTML e Harness full concluídos.** Este relatório registra o bloco HTML do [contrato aprovado](etapa4-html-contrato.md); não declara concluída toda a etapa 4. Pareceres de código e segurança permanecem nos registros independentes vinculados abaixo.

## Entrega

`extractHtmlIsolated({ bytes })` extrai UTF-8 com Cheerio `1.2.0`/parse5, em imagem e manifesto HTML separados. O resultado inclui identidade da entrada, texto por nó, atributos ordenados com namespace, links inertes e referências de tabelas. Índices, pais e caminhos são determinísticos; localizadores são intervalos UTF-16 do original. Nós implícitos têm localizador null. O host valida envelope, identidade, referências, localizadores e limites sem importar Cheerio.

O adapter direto `parse5-htmlparser2-tree-adapter` está fixado em `7.1.0`. O wrapper preserva o vetor de atributos parse5 antes do colapso por nome local do domhandler, incluindo `href`/`xlink:href` nas duas ordens. Atributos SVG camelCase usam a chave lexical de localização parse5, mantendo o nome DOM no resultado. As regressões cobrem também adoção/reconstrução de atributos e texto reparado.

Scripts, handlers, iframes, esquemas de URL e recursos externos permanecem dados. Não há navegação, execução de JavaScript, aquisição, persistência HTML, interpretação automotiva, silver ou publicação. Nenhum SQL ou acesso ao banco foi necessário neste fechamento.

## Imagem final

Build HTML final concluído pelo coordenador antes desta verificação, sem reconstrução durante o ajuste da fixture:

| Identidade | Valor |
|---|---|
| Imagem | `sha256:4a6d56589a6ee2ea2b135f5cc5c6b942fa77f63dfb393cbef2c169a43f088a78` |
| `buildInputsSha256` | `59556aef6f0cf4f643dc9c6f3ad98fbe08afb961be81be1576696720ad54d157` |
| Base por digest | `node@sha256:c86ecead9e55a5210ac1727de38a4ca840bf03dcaf34dc9749addbf383b1920c` |
| Manifesto local | `.catalogo-local/parser/html-image.json` |

O perfil permanece fechado: entrada 50 MiB, saída JSON 16 MiB, prazo 120 s, memória/swap 512 MiB, heap Node 384 MiB, 1 CPU, 64 PIDs; 100.000 nós visitados, profundidade 256, 200.000 atributos, 500 tabelas e 100.000 células. Nenhum limite foi elevado.

## Verificação real local

`node scripts/verify-catalogo-html.mjs`, em `we-electric-data`, terminou com exit 0 usando Docker local e somente originais existentes/fixtures sintéticas. Evidência detalhada privada: `.catalogo-local/html-review/verification.json`; raw e amostras de localizadores ficam no mesmo diretório, sem publicação de derivados do INMETRO.

| Verificação | Resultado observado |
|---|---|
| Sintético repetido | Resultado idêntico; snapshot da entrada imune à mutação posterior do Buffer pelo chamador; 43 amostras de intervalos não vazias. |
| Semântica documental | Entidades, espaços, emoji/BOM, IDs repetidos, template, SVG, links relativos/perigosos inertes e tabelas vazias/aninhadas preservados. Texto de script conservado sem execução. |
| Erros | UTF-8 inválido/charset conflitante → `HTML_ENCODING`; vazio/atributo mesclado sem localização → `HTML_INVALID`; profundidade/nós/tabelas → `HTML_LIMIT`; saída → `OUTPUT_LIMIT`; entrada → `PARSER_INPUT_LIMIT`. |
| Original INMETRO | Artifact `34646338-fb5c-47ba-819d-94c06f79b791`, 159.054 bytes; duas extrações idênticas, 4.198 nós, 466 links, zero tabelas; tabelas cobertas pelo sintético. |
| Raw INMETRO | 1.036.044 bytes, SHA-256 `00f053c1b093049eac580f3fb98c9993e9179fc8318d22e131e9c91e933c8f83`. |
| Rastreabilidade | SHA-256 de entrada `c97a7e4bc311ce983b28c4b16992c5a404d81c4874320ac52313f713e6a16187`; oito links conferidos contra seus atributos e intervalos no original. |
| Controles reais | UID 65534, root/input read-only, somente loopback, conexão externa recusada, capabilities zero, no-new-privileges, eval bloqueado; nenhum segredo de ambiente, workspace ou socket Docker exposto. |
| Inspeção Docker | Memória/swap 536.870.912 bytes, 1 CPU, 64 PIDs, rede `none`, log driver `none`, core 0, um único bind read-only de entrada. |
| Timeout e stdout | Probe com prazo reduzido de 2 s rejeitado com `PARSER_TIMEOUT` (produção continua 120 s); stdout acima de 16 MiB rejeitado com `PARSER_OUTPUT_LIMIT`. |
| Cleanup | Containers e diretórios temporários removidos após sucesso, erro, timeout e excesso. O conjunto de containers do runner permaneceu igual ao inicial. |

Os probes usam imagem diagnóstica derivada localmente da imagem HTML, substituindo apenas o worker para observar controles e provocar timeout/stdout. Seu ID está na evidência; ela não substitui o manifesto nem a imagem do parser real.

## Falha inicial da fixture e correção delimitada

A primeira execução do verificador parou na fixture que usava um único texto de 16 MiB: esperava `OUTPUT_LIMIT`, mas recebeu `PARSER_PROCESS_FAILED`. Um diagnóstico controlado na mesma imagem e no mesmo perfil confirmou exit **139**, stdout **zero** e stderr V8 **`Reached heap limit` / `JavaScript heap out of memory`**. Docker registrou `State.OOMKilled: false`: o esgotamento observado foi do heap V8, antes do limite incremental de saída, e não uma morte pelo limite de memória do cgroup. Registro privado: `.catalogo-local/html-review/output-diagnostic.json`.

A fixture foi substituída, tanto no verificador quanto no teste unitário, por 512 parágrafos de 6.144 controles U+0001. Entrada: **3.149.312 bytes**; só o texto escapado em JSON exige **18.874.368 bytes**, acima dos **16.777.216 bytes** permitidos. Na mesma execução diagnóstica, retornou exit **1**, stdout **zero**, stderr estrito **`{"code":"OUTPUT_LIMIT"}`** e `OOMKilled: false`. O verificador completo passou com essa fixture. Nenhum parser, limite ou imagem foi alterado para contornar a falha.

## Preservação PDF e verificações de código

O verificador comparou antes/depois, sem reconstruir PDF ou reprocessar originais PDF/XLSX:

| Evidência | SHA-256/identidade antes e depois |
|---|---|
| `image.json` PDF | `029ea9d9906a3215cf9462051c3bd54d2c224af18b9194141fa533421b8041c3` |
| Descriptor de `loadApprovedExtractor()` | `4f4b249f2b00bccf8d37e040c64aedd5d95ff69566479776ebab036548d83374` |
| Imagem PDF | `sha256:bca467484d4fc6154c22cbc5940579f4d965303e50b64f830b33757c112a78db` |
| Build PDF | `a16e838a2e76ff0ecd8be5f2b69ead63079d05576c0c927c95e8cafa614dbb67` |

Lint integral do pipeline após a correção da fixture: `node node_modules/eslint/bin/eslint.js .`, exit **0**. O coordenador executou Harness full após a mudança final do teste; o registro `.claude/observability/state/last-validation.json`, timestamp **2026-11-06T13:31:22.027Z**, foi lido diretamente e registra **status pass**:

| Gate full | Resultado |
|---|---|
| Coletor | 27 arquivos aprovados; **687 testes aprovados e 8 skipped**. |
| Backend | **81 testes aprovados**. |
| Frontend | **56 testes aprovados**, build Vite aprovado. |
| Harness | **243 testes aprovados**, zero falhas. |
| Lint | Três apps aprovados. |
| Scanner/sintaxe | 157 arquivos sem credenciais detectadas; 94 arquivos aprovados na sintaxe. |
| Auditoria do coletor | Zero vulnerabilidades. |

O full também registra avisos de auditoria preexistentes fora do coletor: backend, sete vulnerabilidades (uma moderate, cinco high, uma critical); frontend, oito (uma moderate, sete high). A execução end-to-end paga/de produção, SQL contra banco e demais integrações não executadas automaticamente continuam fora deste aceite. O Docker HTML foi verificado separadamente pelo comando real documentado acima; o Harness não executa esse build/probe automaticamente. Não se repetiu o full neste fechamento.

## Limites e revisões

UTF-8 é o único encoding aceito. HTML malformado reparável segue parse5, mas reparos que mesclam atributos de tags `html`/`body` posteriores sem localizador no elemento receptor falham fechado com `HTML_INVALID`; nenhum intervalo é inventado. A construção DOM antecede o traversal e continua sujeita a timeout/heap/memória: uma entrada dentro do limite de bytes pode esgotar esses recursos, como demonstrou a fixture inicial. A validação síncrona do host reavalia o prazo antes/depois, mas não interrompe trabalho síncrono em progresso.

As correções SVG e o LOW de custo/prazo do validador estão descritos nas [revisões HTML](etapa4-html-review.md) e [segurança](etapa4-html-security.md). A revisão final de código registra **APPROVE**, zero CRITICAL/IMPORTANT abertos; a revisão de segurança registra a análise e o fechamento dos seus achados. A evidência deste bloco não amplia o escopo para os próximos incrementos da etapa 4.
