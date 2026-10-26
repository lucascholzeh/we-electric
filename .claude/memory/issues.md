# Known Issues

Encontrados e **intencionalmente não alterados** (fora do escopo de quem os achou). Formato: [templates/known-issue.md](../templates/known-issue.md).
Ao resolver um item, mude o status para `resolvido (AAAA-MM-DD, commit)` em vez de apagar.

## KI-001 — Todo DATABASE_URL aponta para o Supabase de produção
- **Impacto:** HIGH. Não há banco local em uso; qualquer teste de integração, seed, reset ou pipeline escreve em produção.
- **Causa:** `.env` da raiz, do backend e do pipeline usam o pooler do Supabase.
- **Workaround:** testes unitários sem DB; guardrails `prod-*` pedem confirmação para SQL/scripts/pipeline.
- **Status:** aberto. Sugestão: banco local via Docker (`POSTGRES_*` já existe no `.env` da raiz) para testes de integração.

## KI-002 — Fallback hardcoded de JWT_SECRET
- **Impacto:** HIGH (segurança). `BackEnd-WEElectric/src/config/env.js` usa `'troque-para-um-segredo-seguro'` quando `JWT_SECRET` falta → tokens forjáveis se a variável sumir em produção.
- **Causa:** `BackEnd-WEElectric/src/config/env.js:8` (fallback com `||`).
- **Workaround:** garantir `JWT_SECRET` no ambiente (o `docker-compose.yml` já exige).
- **Status:** aberto. Correção sugerida: falhar no boot sem `JWT_SECRET` quando `NODE_ENV=production`.

## KI-003 — errorHandler ignora `err.status`
- **Impacto:** LOW. `middlewares/errorHandler.js` sempre responde 500; quem trata `err.status` é cada controller. O `CLAUDE.md` diz que o errorHandler "formata" os erros com status.
- **Causa:** `BackEnd-WEElectric/src/middlewares/errorHandler.js` não lê `err.status`.
- **Workaround:** manter o padrão de controller (ver patterns.md).
- **Status:** aberto.

## KI-004 — Regex com `\Z` em modelPage.js
- **Impacto:** MEDIUM. `we-electric-data/src/fichacompleta/modelPage.js:14` usa `(?=^##\s|\Z)`; em JavaScript `\Z` casa a letra "Z", não o fim da string. Se "## Versões" for a última seção, ela só é capturada até o primeiro "Z" (ou não é capturada).
- **Causa:** sintaxe de PCRE/Python. Correção provável: `(?=^##\s|$(?![\s\S]))`.
- **Workaround:** nenhum no código; ao mexer no parser, cobrir com teste o caso "## Versões" como última seção.
- **Status:** aberto (detectado pelo ESLint `no-useless-escape`, suprimido no baseline).

## KI-005 — Baseline de lint com 16 erros suprimidos
- **Impacto:** LOW. `eslint-suppressions.json` — backend 4, frontend 11, pipeline 1: variáveis não usadas (`PainelResultados.vue`, `ColunaComparacao.vue`, `EspecificacoesLista.vue`, `SimuladorTCO.vue`, `VantagensDestaque.vue`, `MatchVeiculoCard.vue`), atribuições inúteis (`custos.js:70`, `MatchEficienciaChart.vue:80-81`, `SimuladorTCO.vue:462`, `autodataService.js` `totalPages` ×4) e KI-004.
- **Causa:** código anterior ao ESLint (ADR-004).
- **Workaround:** o lint falha só para erros novos; não suprimir erros novos.
- **Status:** aberto. Ao corrigir: `npx eslint . --prune-suppressions` (pede confirmação).

## KI-006 — Vulnerabilidades em dependências de produção
- **Impacto:** HIGH. `npm audit --omit=dev` (2026-10-24), idêntico antes e depois da instalação de Vitest/ESLint
  (comparado com os lockfiles do commit `0157c75`; os números cresceram desde 2026-10-23 por advisories novos no registry):
  - backend — 7 (1 critical, 5 high, 1 moderate): **proxy-addr (critical, transitiva do Express)**, axios, body-parser, follow-redirects, form-data, qs, zod;
  - frontend — 8 (7 high, 1 moderate): vue / @vue/server-renderer, axios, follow-redirects, form-data, nanoid, postcss, source-map-js;
  - pipeline — 7 (6 high, 1 moderate): @mendable/firecrawl-js, axios, fast-copy, follow-redirects, form-data, xlsx, zod.
- **Causa:** versões desatualizadas (diretas e transitivas); `xlsx` sem release corrigida no npm.
- **Workaround:** `npm audit fix` sem `--force` resolve a maioria (pede confirmação — Dependency Guardrail). `xlsx` no npm
  está parado em 0.18.5; correção exige a distribuição oficial do SheetJS.
- **Status:** aberto.

## KI-007 — Credenciais em `.claude/settings.local.json`
- **Impacto:** MEDIUM. Regras antigas de `permissions.allow` embutem credenciais (contagem da revisão de 2026-10-23, sem
  valores): 9 connection strings com senha (8 de banco local, 1 de outro host) e 10 chaves Firecrawl `fc-`
  (3 valores distintos; 2 ocorrências são iguais à chave ativa do `.env`). O arquivo é ignorado pelo git e está em
  `forbiddenCommitPaths`, mas fica em texto puro no disco.
- **Causa:** aprovações "sempre permitir" de comandos que tinham a credencial na linha de comando.
- **Workaround:** o arquivo nunca entra em commit; editá-lo pelo Claude pede confirmação (anti-tamper, desde a revisão).
- **Status:** aberto. **Ação do usuário:** remover essas entradas manualmente e rotacionar a chave do Firecrawl (e a
  senha do host não local, se for real).

## KI-008 — Skills de terceiros são symlinks absolutos
- **Impacto:** LOW. `.claude/skills/{brainstorming,frontend-design,supabase,supabase-postgres-best-practices,ui-ux-pro-max}` (e `skills/` na raiz) apontam para `.agents/skills/` (ignorado) com caminho absoluto — não funcionam em outro computador.
- **Causa:** o instalador de skills cria symlinks absolutos; o `skills-lock.json` (com as fontes) é local e ignorado pelo git.
- **Workaround:** reinstalar em cada máquina a partir das fontes: `obra/superpowers` (brainstorming), `anthropics/skills`
  (frontend-design), `supabase/agent-skills` (supabase, supabase-postgres-best-practices),
  `nextlevelbuilder/ui-ux-pro-max-skill` (ui-ux-pro-max).
- **Status:** aberto.

## KI-009 — Frontend com Vitest 3.2.7: advisories de desenvolvimento aceitos
- **Impacto:** LOW (só desenvolvimento; nada vai para o bundle). `npm audit` completo do frontend: `tinypool` ≤2.1.1
  (critical — GHSA-5gmw-xhrv-c9v3, GHSA-85c8-ppgw-ccpr), `vitest` ≤4.1.10 (critical — GHSA-82fw-gwwq-j7x9 e os de
  tinypool/mocker), `@vitest/mocker` ≤4.1.11 (moderate — GHSA-82fw-gwwq-j7x9, GHSA-qxg6-89mg-rqv8).
- **Causa:** a correção é o Vitest 5, que exige Vite ≥6.4; o frontend usa Vite 5.4.21.
- **Workaround:** aceito por **decisão do usuário** (2026-10-23, ADR-003); testes só locais (não há CI).
- **Status:** aberto até atualizar o Vite do frontend (aí subir o Vitest para 5).

## KI-010 — Melhorias da revisão do Harness adiadas (N8, N9, N10)
- **Impacto:** LOW/MEDIUM.
  - N8: escopo com glob terminado em `**/` (ex.: `src/**/`) lança SyntaxError no hook — `tools/lib/glob.mjs:4` não escapa `*`.
  - N9: `validate.mjs --level full` roda `npm audit --omit=dev` e não vê advisories de devDependencies.
  - N10: o pre-commit escaneia o working tree, não o conteúdo staged; Edit escaneia só o `new_string`;
    `observability/state/*.json` (validação, acks) pode ser editado sem confirmação; o log de guardrails não registra o agent.
- **Causa:** limitações conhecidas, fora do escopo aprovado na revisão de 2026-10-23.
- **Workaround:** N8 — usar `dir/` no `scope.mjs`; N9 — rodar `npm audit` completo ao adicionar dependência de dev.
- **Status:** aberto (decisão do usuário: registrar para depois).

## KI-011 — Lacunas conhecidas das regras de comando e de segredo
- **Impacto:** MEDIUM. As regras são regex sobre o texto do comando: freiam acidentes, não são fronteira de segurança.
  Encontradas na revisão de 2026-10-23, fora da lista aprovada (não corrigidas):
  - `printenv DATABASE_URL`, `Get-ChildItem env:DATABASE_URL` e `node -e` lendo `process.env` imprimem segredo sem pedir confirmação;
  - `rm -rf <pasta de app>` e `git checkout -- <arquivo>` descartam trabalho sem pedir confirmação;
  - escrita por interpretador (`node -e "fs.writeFileSync('.claude/…')"`, `tee`) não passa pelo anti-tamper;
  - curinga que não começa com `.env` (`cat .e?v`) não é reconhecido;
  - senha real que contenha `example`, `your-` ou (desde 2026-10-26) `exemplo`, `sua-`/`seu-`, `aqui`, `coloque`,
    `insira`, `preencha` é tratada como placeholder (comparação por substring);
  - Bearer token opaco só é detectado se for igual a um valor do `.env`;
  - erro de sintaxe/import num arquivo do Harness derruba o hook antes do tratamento de erro (o Claude Code segue);
  - Read/Grep/Glob não passam pelo PreToolUse do Harness (só `Read(**/.env)` pede confirmação, via `settings.json`).
- **Causa:** limite do modelo de regras por regex.
- **Workaround:** instruções (CLAUDE.md, `guardrails/*.md`) + revisão humana/agent.
- **Status:** aberto.

## KI-012 — Falso positivo do secret scan em `FrontEnd-WEElectric/src/services/authService.js:3`
- **Impacto:** MEDIUM. `TOKEN_KEY = '<nome da chave no localStorage>'` casa `generic-secret-assignment` (nome com TOKEN +
  string ≥12): o pre-commit nega qualquer commit do Claude que inclua esse arquivo.
- **Causa:** a regra genérica não distingue nome de chave de valor secreto (pré-existente; scanner antigo e novo dão o mesmo achado).
- **Workaround:** ao precisar commitar o arquivo, ajustar a regra com aprovação do usuário (anti-tamper) — nunca contornar o pre-commit.
- **Status:** aberto.

## KI-013 — Achados LOW/NICE_TO_HAVE da revisão da Fase 3 adiados
- **Impacto:** LOW/MEDIUM. Encontrados por reviewer e security-reviewer em 2026-10-26, fora do que bloqueia
  (CRITICAL/HIGH/IMPORTANT e regressões foram corrigidos no ciclo 1):
  - anti-tamper sem aliases/verbos do PowerShell: `ri`/`del`/`rd`/`erase`/`move`/`copy`, `New-Item -Force`,
    `Clear-Content` e `cd .claude && rm -rf hooks` não pedem confirmação (`policy.json` `guardrail-tamper-cmd`);
  - pipeline: `npm run start` (com `cd`, `--prefix` ou no cwd do pipeline), `npm start --prefix we-electric-data`,
    `npm --prefix=… start`, `npm -C … start` e `node src/index.js --check` (o `--check` vai para o script) não pedem;
    com a flag `i`, a exclusão `-c` também casa `-C` (`--conditions`);
  - `prod-api-write`: `curl -sd`, `-fsSd @body.json`, `--form-string`, `LOCALHOST` maiúsculo e o alias `curl` do
    Windows PowerShell 5.1 (`curl -Method Post … -Body`) não pedem;
  - `secret-env-grep`: `rg -uu`, `rg --hidden --no-ignore`, `find … -exec grep`, `Get-ChildItem -Recurse | Select-String`
    e operando em variável (`"$PWD"`) leem `.env` sem pedir;
  - fail-closed: falha ao gravar estado (`markSessionStart`, `writeState` do pre-commit em `pre-tool-use.mjs`) faz um
    `deny` virar `ask`; com JSON malformado no stdin, o `systemMessage` ecoa trecho da entrada sem redação (`hook-io.mjs`);
  - pre-commit: mensagem que começa com `>` (`-m ">fix"`) é tomada por redirecionamento e o pathspec seguinte some;
    `git commit <pasta>` inclui untracked da pasta (checks espúrios); commit seguido de comando que falha
    (`git commit … && npm test`) não vai para `commits-*.jsonl`;
  - `yaml-secret-unquoted` pega a última propriedade de objeto JS sem vírgula com dígito (`token: novoToken1`) → deny raro;
  - testes: o e2e de `filesToCommit` fica vazio com working tree limpo; sem e2e da fiação do Stop gate (`startedAt`,
    ctime, `changedFiles`) nem de "a decisão sobrevive à falha do log"; o mock de `dotenv` vale só para
    `middlewares.test.js` (teste novo que importe `services/*` carrega o `.env` real — considerar `setupFiles` global);
  - docs: `observability/README.md` não cita `startedAt`; `hooks/README.md` lista o matcher do PostToolUse sem `Task`;
  - `secrets.mjs` `envFiles`: nome `.ENV` (maiúsculo) não é carregado e subpasta ilegível derruba o hook (vira `ask`);
  - desempenho: entrada adversarial de ~100–180 KB (milhares de `curl`/`iwr`/`pwsh` ou `.env` repetidos) leva 1–3,3 s em
    `secret-env-file`, `fs-catastrophic-ps`, `remote-code-exec` e `prod-api-write*` (O(n²) da mesma ordem de antes da
    revisão; comandos reais medem < 20 ms; timeout do PreToolUse é 300 s);
  - re-check do ciclo 2 (2026-10-26): shell aninhado com continuação (`bash -c 'rm -rf \⏎ /'` pela ferramenta PowerShell,
    `pwsh -Command 'Set-Content` + crase⏎`…'` pela Bash) não junta as linhas; `powershell "rd -r -fo ."` (comando
    posicional, sem `-Command`) não dá deny; no PowerShell, splatting (`Invoke-RestMethod @p`), `-Method $m` e
    `"$($base)/…"` não pedem confirmação; `eval`/`exec` em qualquer segmento fazem um texto que só cita "git commit"
    rodar o pre-commit completo; a maior parte de `guards.test.mjs` chama `evaluateCommand` sem `shell` (o hook sempre passa);
  - re-check do ciclo 3 (limite de ciclos atingido): `fs-catastrophic-ps` não dá deny com o pwsh chamado por caminho entre
    aspas (`"C:\Program Files\PowerShell\7\pwsh.exe" -c "rd -r C:\"`, `& "…\pwsh.exe" -Command …`) nem com argumento entre
    aspas antes do `-c` (`pwsh -WorkingDirectory "C:\x" -c "rd -r ."`) — correção sugerida: `(?:\.exe)?['"]?` e trecho
    `(?:[^;&|\n"']|"[^"\n]*"|'[^'\n]*')*`; `guardrail-tamper-cmd` casa `.claude` fora do repo (ex.: `cp -r` de uma cópia
    em pasta temporária pede confirmação).
  - re-check do ciclo 1 (2026-10-26), falsos positivos do lado seguro (pedem confirmação sem precisar): `[ -f .env ]`,
    `if [ -f .env ]`, `if (-not (Test-Path .env))`, `stat -c '%n (%s)' .env`, `grep -rn X */src`, `grep -rn X App/*`,
    `grep --include *.js` (com espaço), `node --test src`; arquivo removido antes da sessão conta como editado se a pasta
    dele mudar (`gate.mjs` `parentTime`, 1 bloqueio por causa do ack);
  - re-check do ciclo 1, lacunas anteriores à revisão: `Get-Content README.md,.env` e `cat {.env,.env.example}` (prefixo
    `,`/`{` antes de `.env`); `cat .e\⏎nv` (o Bash remove `\⏎` sem espaço); `grep -rn X ~`, `grep -d recurse` /
    `--directories=recurse` e caminho com espaço escapado; `{ ri -r C:\}`/`(rd -r C:\)` sem espaço antes de `}`/`)`,
    `Remove-Item -Recurse ..`/`rd -r ..` e `$x = ri -r C:\*` não dão deny; atribuição sem aspas no meio da linha
    (`docker run -e JWT_SECRET=…`, `$env:JWT_SECRET=…`) e atribuição com aspas quebrada em duas linhas não são detectadas
    nem redigidas; de uma chave privada só a linha `BEGIN` é detectada; texto que só cita "git commit" ainda roda o
    pre-commit sobre o que está staged (deny se um staged falhar, ex.: KI-012).
- **Causa:** limites do modelo de regex e itens fora da lista aprovada.
- **Workaround:** instruções + revisão; regras continuam freio contra acidente, não fronteira (KI-011).
- **Status:** aberto (decisão do usuário: NICE_TO_HAVE registrado, não aplicado).

## KI-014 — Navegar na Calculadora grava no banco de PRODUÇÃO
- **Impacto:** MEDIUM. Usar a UI com o backend local (ex.: verificação manual do agent `tester` com Playwright) chama
  `GET /combustion/buscar` (upsert em `combustion_vehicles`) e `/combustion/marcas` (seed em background quando a tabela
  de marcas está vazia) no Supabase de PRODUÇÃO.
  Nenhum guardrail cobre: a escrita não passa pelo shell.
- **Causa:** rotas GET com efeito de escrita (`BackEnd-WEElectric/src/controllers/combustionController.js`,
  `services/combustionService.js`) + KI-001.
- **Workaround:** na verificação manual, não buscar veículos a combustão na Calculadora sem autorização; preferir telas de leitura.
- **Status:** aberto.

## KI-015 — Rotas da AutoData desatualizadas na documentação
- **Impacto:** LOW. `CLAUDE.md` (APIs Externas › AutoData) cita `/v1/combustion/search|brands|models`; as rotas reais são
  `buscar|marcas|modelos|modelos-banco` (GET) e `selecionar|seed-marcas` (POST). A árvore em `memory/project.md` repete os
  nomes antigos. As regras `prod-api-write*` usam os nomes certos.
- **Causa:** documentação anterior à renomeação das rotas.
- **Workaround:** conferir em `BackEnd-WEElectric/src/routes/combustionRoutes.js`.
- **Status:** aberto.

## KI-016 — `docker compose config` imprime segredos interpolados
- **Impacto:** MEDIUM. Sem `--no-interpolate`, o comando (diagnóstico comum) imprime o compose com os valores do `.env`
  da raiz: `DATABASE_URL` (Supabase de PRODUÇÃO), `JWT_SECRET`, `FIRECRAWL_API_KEY` (`docker-compose.yml:8-9,28-29`).
  Nenhuma regra pede confirmação; `docker inspect` de um container tem o mesmo efeito.
- **Causa:** `secret-env-dump` (`guardrails/policy.json`) não cobre comandos do Docker (anterior à revisão; achado do
  security-reviewer em 2026-10-26, não executado).
- **Workaround:** usar `docker compose config --no-interpolate`; não rodar `docker inspect` em container com segredos.
- **Status:** aberto (fora da lista aprovada).
