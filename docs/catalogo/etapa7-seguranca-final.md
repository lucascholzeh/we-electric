# Etapa 7 — revisão final de segurança delimitada

**Resultado: PASS estático no recorte; nenhum bloqueador identificado.**
Revisão em 26/11/2026 do cliente/domínio Gold, seus consumidores
Calculadora/Match/Compare, runner, configuração Playwright e `tests/e2e`.
Foram lidos contrato, revisão de domínio e relatório browser da etapa.
Não houve rede, aquisição, execução de testes, novo audit ou alteração de
código/configuração. Este resultado não reabre nem substitui gates de runtime.

Os relatórios privados existentes `e2e-audit.json` e
`e2e-audit-production.json` registram, respectivamente, 19 avisos
(8 moderados, 9 altos, 2 críticos) e 8 (1 moderado, 7 altos, nenhum crítico).
`e2e-dependencies.json` registra somente três adições, sem mudança das
versões anteriores: `@playwright/test`, `playwright` e `playwright-core`
1.65.1. Nenhum dos três consta do grafo de avisos salvo. Isso é evidência
daquele audit, não declaração de ausência universal de vulnerabilidades.

## Caminhos dos avisos altos/críticos

| Pacote instalado / mecanismo | Prova de caminho e conclusão neste recorte |
| --- | --- |
| **Axios 1.15.0**: proxy/NO_PROXY, redirecionamento com credenciais, HTTP/2, recursos do adaptador Node | `api.js` cria o cliente usado no navegador. O mapeamento `browser` do próprio Axios substitui `lib/adapters/http.js` por `helpers/null.js`; o runner não importa o serviço frontend. As rotinas Node de proxy, HTTP/2 e conversão `data:` não recebem as leituras Gold. URLs usam raiz `/v2/catalogo`, `baseURL` de configuração e IDs codificados, sem destino escolhido pelo DTO. Não há upload/stream nesse fluxo. Esses mecanismos não são alcançados pelo novo caminho. |
| **Axios**: gadgets de prototype pollution, injeção de headers/config e roubo de credenciais | `catalogoService.js` passa apenas objetos próprios de `params`; filtros e cursor ficam dentro deles, sem virar configuração de adaptador, header ou reviver. `contextOf`/`adaptVehicle` criam objetos com spread, sem escrever no protótipo. O `Object.assign` de `modelosStore` recebe eventos de `FiltrosModelo` com chaves locais `marca`/`combustivel`; o do runner recebe constantes. Não foi encontrado nesse recorte um produtor da poluição exigida pelos gadgets. Os gadgets continuam perigosos se outro código previamente poluir o ambiente; não há dispensa para o aplicativo inteiro. |
| **Axios**: ReDoS por nome de cookie | `resolveConfig.js` chama `cookies.read(xsrfCookieName)`, mas o nome permanece o default constante `XSRF-TOKEN` de `defaults/index.js`. Nenhum consumidor Gold fornece `xsrfCookieName` nem copia propriedades do DTO para a configuração Axios. O nome de regex controlado pelo atacante não chega ao sink. |
| **form-data 4.0.5**: CRLF em nomes/filenames multipart | O fluxo Gold contém somente GET com query; não constrói multipart. O mapeamento browser do Axios também remove o FormData Node. Não alcançado. |
| **Vue / @vue/server-renderer 3.5.32**: XSS em nome de atributo SSR com CR | `main.js` usa `createApp(...).mount('#app')`, com SFCs compilados pelo Vite; `vue` resolve para `vue.runtime.esm-bundler.js`, sem compilação runtime. Não há `renderToString`, template recebido, `v-html`, `innerHTML` ou nomes de atributos derivados do DTO nos consumidores revistos. `CatalogoFatos` e nomes/preços usam interpolação textual. O sink SSR não participa. |
| **PostCSS 8.5.9 / source-map-js 1.2.1**: fechamento `</style>`, leitura por `sourceMappingURL`, offsets de mapas | São alcançados no build local via Vite/plugin Vue/PostCSS; não são chamados pelo DTO em runtime. As entradas são CSS/SFCs/mapas do checkout e plugins locais (`tailwindcss`, `autoprefixer`), sem conversão de dados Gold em CSS, mapa ou HTML. Estilos dinâmicos dos consumidores usam números/paletas locais. O build continua dependendo da confiança no checkout: CSS/mapas hostis submetidos ao build reabrem esses mecanismos. |
| **nanoid 3.3.11**: tamanhos negativos/zero/overflow | O caminho observado de PostCSS é `Input` → `nanoid(6)` em `postcss/lib/input.js:80`; o tamanho é constante positivo. Não há import de nanoid nos novos consumidores/runner. Valores do catálogo não controlam tamanho ou gerador. |
| **browserslist 4.28.2**: cache sem limite / stats hostis | O build chama Autoprefixer com configuração local fixa e termina antes do preview. Não há consulta Browserslist por request nem stats recebidos da API. O runner não herda variáveis `BROWSERSLIST*`. Uma execução finita com entradas do checkout não expõe consultas distintas ilimitadas ou stats externos pelo novo fluxo. |
| **Vite 5.4.21**: optimized-deps `.map`, `server.fs` e launch-editor | `webServer` chama `catalogo-e2e.mjs serve`: build seguido de **preview**, loopback, porta estrita. A implementação instalada de `preview` (`dep-BK3b2jBa.js:66220`) serve `dist` por sirv e fallback; não monta `serveRawFsMiddleware`, optimized-deps nem `/__open-in-editor` (montados no servidor de desenvolvimento, linhas 63364–63377). A configuração local não acrescenta proxy/middleware customizado. Portanto as rotas vulneráveis desses avisos não são abertas pelo runner. Loopback sozinho não seria prova suficiente; aqui a separação decorre das rotas efetivamente montadas. |
| **Vitest 3.2.7 / tinypool 1.1.1**, críticos: mock server e gadgets de opções de worker | O runner importa/executa `@playwright/test`; seus manifests encadeiam somente Playwright → playwright-core. Não importa Vitest/tinypool nem inicia servidor Vitest. Os specs e fixtures importam Playwright e arquivos locais; não passam dados Gold como opções de worker. O script unitário existente é `vitest run`; esta revisão não o executou nem atesta todas as suas condições. Os críticos não são introduzidos no processo do novo runner. |

## Harness e limites

`spawn(process.execPath, [script, ...args])` não usa shell; scripts e diretórios
são resolvidos localmente. Operações permitidas são enumeradas. Argumentos
adicionais de `test` são escolhas do operador local, não entrada de página.
O ambiente dos filhos é uma lista de variáveis do sistema mais constantes
locais: não propaga `NODE_OPTIONS`, proxies, credenciais de banco ou segredos
do shell. A configuração local existente do backend continua fora deste aceite.
Portas ocupadas encerram a tentativa; cleanup atua somente nos filhos próprios.

Os testes interceptam DTOs SYNTHETIC apenas no navegador, restringem requisições
de página HTTP(S) a `127.0.0.1` e a consulta direta do teste real tem URL local
constante. Fixtures de perfil/identidade não fazem gravações no backend.
Traces de falha ficam no diretório privado ignorado e podem conter respostas;
este parecer não autoriza publicá-los.

O PASS significa ausência de caminho explorável identificado **nas entradas
e mecanismos descritos**, com checkout/configuração confiáveis e sem poluição
prévia por outro módulo. Não comprova resistência dinâmica a payloads enormes,
não constitui auditoria do backend/autenticação/aplicativo inteiro e não remove
os avisos salvos. Alterar para Vite dev/UI de testes, SSR, compilação de template,
CSS/mapas externos, destinos/configuração Axios ou workers controlados por dados
exige nova avaliação dos caminhos afetados.

## Adendo — descoberta e seletores dos testes

Rechecagem estática limitada ao delta posterior: os quatro specs passaram de
`*.spec.js` para `*.e2e.js`, e `playwright.config.js` passou a declarar
`testMatch: '**/*.e2e.js'` dentro de `testDir: './tests/e2e'`. Os quatro arquivos
atuais correspondem ao padrão; permanecem as sete jornadas (incluindo os três
casos parametrizados de Match) em ambos os projetos. A nomenclatura separa a
descoberta padrão do Vitest sem excluir essas jornadas do Playwright.

Nos selects da Calculadora, Compare e piloto real, `getByLabel` foi substituído
por `getByRole('combobox', { name: ..., exact: true })`, preservando nomes e
valores selecionados. As expectativas numéricas, contagens, bloqueios por dados
ausentes/incompatíveis, distinção REAL/SYNTHETIC e chamadas de `readableLayout`
permanecem iguais à leitura anterior. Não foram acrescentados skips, retries,
interceptações ou permissões. O `webServer` já revisto permanece igual.

**PASS estático mantido:** não há enfraquecimento identificado das assertions
ou da segurança nesse delta. Como esses arquivos ainda são untracked, o diff
Git está vazio; a comparação usou a leitura anterior desta revisão e o conteúdo
atual. Nenhum teste, rede ou audit foi executado nesta rechecagem.
