# Project Memory

Stack e convenções de código estão no `CLAUDE.md` da raiz; aqui fica o que o Harness precisa para operar e, no fim,
a árvore de diretórios de cada app. Detecção automática a qualquer momento: `node .claude/tools/detect.mjs`.

## Comandos por app

| App | Testes | Lint | Build | Dev |
|---|---|---|---|---|
| `FrontEnd-WEElectric/` | `npm test` (Vitest 3.2 — KI-009) | `npm run lint` | `npm run build` (Vite 5) | `npm run dev` (:5173) |
| `BackEnd-WEElectric/` | `npm test` (Vitest 5) | `npm run lint` | — | `npm run dev` (:3000, nodemon) |
| `we-electric-data/` | `npm test` (Vitest 5) | `npm run lint` | — | `npm start` ⚠️ grava em produção |

Testes: arquivos `*.test.js` ao lado do código (`src/utils/custos.test.js`), imports explícitos de `vitest` (sem globals).
Vitest 5 (backend/pipeline) exige Node `^22.12 || ^24` para rodar os testes.
Lint: ESLint 10 flat config focado em corretude; erros pré-existentes congelados em `eslint-suppressions.json` (ver KI-005).

## Comandos do Harness

| Comando | Para quê |
|---|---|
| `node .claude/tools/validate.mjs --level quick\|standard\|full` | Quality Gate (evidência para o Stop gate) |
| `node .claude/tools/scope.mjs set "<tarefa>" <paths>` | registrar escopo planejado |
| `node .claude/tools/report.mjs` | o que o Harness fez nesta sessão |
| `node .claude/tools/secret-scan.mjs [--staged]` | secret scanning |
| `node --test ".claude/tests/*.test.mjs"` | testes do próprio Harness |

## Fatos de ambiente (críticos)

- **Há Supabase local isolado em uso**, via `we-electric-data/scripts/supabase-local.mjs`,
  API/Storage15421 e DB15422 somente loopback. Estado mais recente em `docs/catalogo/retomada.md`;
  em23/11 há dezesseis migrations instaladas,37 artefatos/objetosStorage e5.229 candidatos documentais privados. Toyota silver fechado:4veículos canônicos/32observações, gold ainda vazio. BYD fechado3candidatos/310decisõesdefer; Fiat4/268; VW1/64. Registro compartilhado nativo/Firecrawl, papéis reais, reuso e preservação PASS. Próximo: lacunas Etapa4 contra critérios, sem repetir gates/coletores/parsers fechados.
- Etapa6 API aceita25/11:19migrations,APIv2/v1readonly/loginrestrito;5gates+39HTTP
  PASS,full1468/8skip,94/56+build/243.75tabelas e credenciais antigas preservadas.
  Etapa7 aceita26/11:full1468/8skip,94,111+build,243 e browser14/14 em375/1280.
  Reviews fechados; próximaEtapa8 piloto50+transferência. Cabeçalho
  `docs/catalogo/retomada.md` é vigente. Não repetir gates/coletas fechados.
- Etapa5 Gold aceita25/11:18migrations,4veículos/32valores publicados localmente;
 66tabelas e papéis/senhas antigos preservados. Ensaio20PASS/full1458/8skip,
 81/56+build/243. PróximaEtapa6APIv2; `docs/catalogo/retomada.md` cabeçalho vigente.
- Etapa4 aceita tecnicamente em24/11: `docs/catalogo/etapa4-aceite-integrado.md`.
  PróximaEtapa5Gold;18observaçõesToyota opcionais NÃO bloqueiam avanço. Sem repetir
  coleta/parsers/gates. OCR condicional não acionado, não implementado.
- Aprovações versionadas fechadas:17migrations locais, três raízes/vínculos;
 44tabelas antigas e papéis preservados. Full24/11T01:25:24.350Z PASS1442/8skip,
 81/56/243. `docs/catalogo/retomada.md` é o ponto vigente; não repetir17/gates.
- Firecrawl hospedado foi autorizado pelo usuário para páginas públicas oficiais,
  com navegação remota controlada pelo fornecedor e teto total1.000, sem compras/recargas.
  Blocos B/C aprovados; INMETRO,Toyota,FiatPulse eFiatFastback reconciliaram1crédito cada, restam996 no teto.
  Estado/evidência: `docs/catalogo/etapa3-canario-operacao.md`. Não repetir o canário
  ou pedir novamente autorização de hospedado/limite. Permissões de cada alvo permanecem próprias.
- Ponte offline HTML concluída em17/11, full/reviews PASS e operação real com
  repetição reused; `docs/catalogo/etapa4-firecrawl-html-implementacao.md`.
  Não repetir aquisição/implementação. As16migrations atualmente instaladas são imutáveis.
- Chevrolet silver real concluído em18/11 após full/reviews de código,segurança
  e qualidade:2candidatos deferred60/59campos,119decisões,nenhuma identidade ou
  observação confirmada. `docs/catalogo/etapa4-fabricante-silver.md` e retomada.
- Em17/11 usuário informou confirmação presencial e autorizou utilizar todas
  as fichas obtidas para criar a base. Registro fiel:
  `docs/catalogo/autorizacao-fichas-usuario-20261117.md`. Retomar aquisição e
  extração dos fabricantes; não reabrir pedido de confirmação/licença. Registrar
  como declaração do usuário, não como licença pública/escrita verificada.
- Eficiência na retomada do catálogo: os mapas documentais podem superar300KB.
  Conferir por script hashes/cobertura e imprimir somente resumos ou divergências;
  não despejar fixtures inteiras no contexto. Reutilizar gates fechados e provas
  operacionais. O incremento Fiat usa registro privado de manifestos aprovados
  aplicado localmente (15+16), para evitar copiar SQL a cada nova ficha.
- Coordenação: `send_message` não reativa agente concluído. Correções para estado
  `completed` exigem `followup_task`. Conferir responsável ativo antes de aguardar;
  não gastar turnos esperando trabalho que não foi iniciado.
- Os ambientes legados `.env`, `BackEnd-WEElectric/.env` e `we-electric-data/.env` continuam apontando
  para **produção** (pooler): não carregar nem executar pipeline legado. Usar `WE_ENV=local`, helpers
  e arquivos locais dedicados; credenciais não devem ser impressas ou copiadas para relatórios.
- DDL foi retirado do boot da API no gate1; migrations são explícitas pelo wrapper local.
  Não presumir ambiente local em comandos genéricos `npm start/dev` sem os runners/guards locais.
- O pipeline `we-electric-data` grava em produção e consome créditos do Firecrawl. Nunca rodar sem pedido explícito.
- Windows 11 + Git Bash/PowerShell. Node 24. Não há CI configurado.

## Mapa de risco (para classificar tarefas)

| Risco | Exemplos neste repo |
|---|---|
| **LOW** | texto/copy, classes Tailwind, ajuste visual isolado em `components/`, docs |
| **MEDIUM** | regras de negócio em `FrontEnd-WEElectric/src/utils/` (custos, matchScoring, compareWinners), composables, stores, `services/` do front; controllers/services/repositories/validations do backend (fora de auth); parsers/merge do pipeline |
| **HIGH** | auth (`authService`, `authMiddleware`, `authRoutes`, `authStore`, interceptors de `api.js`, JWT); `database/` (init.sql, migrate.sql, connection.js) e qualquer escrita em DB; `scripts/`; execução do pipeline; `config/env.js` e `.env`; dependências; Docker/infra; `.claude/` (guardrails/hooks/tools) |

## Regras de produto que afetam validação

- Mobile-first obrigatório: validar UI em ~375px antes de concluir (CLAUDE.md › Princípios de UI).
- Nunca exibir nome de fornecedor externo (AutoData, Firecrawl, GNews) na UI — checar strings renderizadas no review.

## Estrutura dos apps (movida do CLAUDE.md)

### Frontend — `FrontEnd-WEElectric/`

```
src/
├── assets/           main.css (Tailwind)
├── components/
│   ├── Navbar.vue              ← referência de estilo/layout
│   ├── MenuUsuario.vue
│   ├── Carousel.vue, CarouselItem.vue
│   ├── AutocompleteVeiculo.vue     (autocomplete genérico de veículo)
│   ├── NewsCard.vue, NewsSection.vue, HighlightCard.vue  (notícias na Home)
│   ├── FormLogin.vue, FormRegister.vue, FormCondutor.vue, FormPerfilEditar.vue
│   ├── home/
│   │   ├── HeroEditorial.vue           (seção hero da Home)
│   │   └── FuncionalidadesIndice.vue   (índice das 3 funcionalidades)
│   ├── shared/
│   │   └── ImagemVeiculo.vue           (imagem de veículo com fallback)
│   ├── calculadora/
│   │   ├── SeletorModo.vue             (toggle Elétrico/Híbrido)
│   │   ├── BlocoVeiculo.vue
│   │   ├── CampoEntrada.vue
│   │   ├── SeletorVeiculoCombustao.vue (seletor Marca→Modelo via AutoData)
│   │   ├── PainelResultados.vue        (resultados com gráfico SVG)
│   │   └── CardResultado.vue
│   ├── match/
│   │   ├── MatchVeiculoCard.vue
│   │   ├── MatchScoreRing.vue
│   │   ├── MatchRadarChart.vue
│   │   ├── MatchEficienciaChart.vue
│   │   ├── MatchVazio.vue
│   │   └── MatchPerfilResumo.vue
│   └── compare/
│       ├── FiltrosModelo.vue
│       ├── AutocompleteModelo.vue
│       ├── ColunaComparacao.vue           (cabeçalho da coluna: imagem, nome, chips)
│       ├── EspecificacoesLista.vue        (ficha completa, usada na tabela detalhada)
│       ├── VeredictoCompare.vue           (vencedor geral + insight comercial)
│       ├── VantagensDestaque.vue          (cards "vantagens em destaque" por modelo)
│       ├── DestaquesComparacao.vue        (destaques visuais de comparação)
│       ├── SimuladorTCO.vue               (slider de km/mês → custo até 5 anos)
│       ├── ComparativosBarras.vue         (custo/100km, custo mensal, performance)
│       ├── BarrasComparativas.vue         (primitiva de barra por métrica)
│       ├── ComparacaoCustos.vue           (tabela detalhada: consumo/custo/performance)
│       └── CardConsumoModelo.vue
├── composables/
│   ├── useCalculadora.js   (estado da calculadora: seleção, preços, cálculo)
│   └── useMatch.js         (estado do match: formulário 7 campos, ranking)
├── layouts/
│   └── DefaultLayout.vue   (wrapper com Navbar)
├── router/
│   └── index.js            (7 rotas: home, match, compare, calculadora, login, perfil, area-condutor)
├── services/
│   ├── api.js              (instância Axios com interceptors de auth, baseURL=/api/v1)
│   ├── authService.js      (register, login, get/update perfil, logout, token)
│   ├── modelosService.js   (listar marcas, modelos, get por ID)
│   ├── veiculosService.js  (listar calculadora/match, busca combustão, marcas/modelos)
│   └── newsService.js      (buscar notícias da API)
├── stores/
│   ├── authStore.js        ({ usuario, token, estaAutenticado, login(), registrar(), logout() })
│   ├── condutorStore.js    ({ perfil, temPerfil, buscarMeuPerfil(), salvarPerfil(), atualizarCampo() })
│   └── modelosStore.js     (compare: colunas, filtros, cache de detalhes)
├── utils/
│   ├── custos.js           (10+ helpers de custo/consumo, formatação moeda/número, paleta MODELO_CORES)
│   ├── compareWinners.js   (vencedor por categoria + vencedor geral + insight comercial)
│   └── matchScoring.js     (5 dimensões de score + top 3 com justificativas)
└── views/
    ├── HomeView.vue
    ├── LoginView.vue
    ├── PerfilView.vue
    ├── AreaCondutorView.vue        ← referência de layout responsivo
    ├── CalculadoraView.vue
    ├── MatchView.vue
    └── CompareModelosView.vue
```

### Backend — `BackEnd-WEElectric/`

```
src/
├── app.js              (Express: CORS, JSON, error handler)
├── server.js           (start: DB init → listen PORT)
├── config/env.js       (dotenv: PORT, DATABASE_URL, JWT_SECRET, AutoData keys)
├── database/
│   ├── connection.js   (pg Pool com SSL Supabase)
│   ├── setup.js        (inicializa tabelas, roda migrations)
│   ├── init.sql        (schema: users, condutores, modelos, combustion_vehicles, etc.)
│   └── migrate.sql     (alters e indexes)
├── middlewares/
│   ├── authMiddleware.js   (extrai e verifica Bearer token → req.user)
│   ├── validate.js         (validação Zod)
│   └── errorHandler.js
├── routes/
│   ├── index.js            (monta: /v1/auth, /v1/condutores, /v1/combustion, /v1/noticias, /v1/*)
│   ├── authRoutes.js       (POST register/login, GET/PUT me)
│   ├── condutorRoutes.js   (protegidas: GET/PUT/PATCH me)
│   ├── modeloRoutes.js     (GET marcas, modelos, specs, veículos, histórico preços)
│   ├── combustionRoutes.js (GET search/brands/models, POST select/seed-brands)
│   └── noticiasRoutes.js   (GET noticias)
├── controllers/        (handlers HTTP — delegam para services)
├── services/
│   ├── authService.js          (register em transação: user + vehicle types, login bcrypt)
│   ├── condutorService.js      (CRUD perfil condutor)
│   ├── modeloService.js        (listar/obter modelos com specs)
│   ├── combustionService.js    (cache-first: DB → AutoData, seed marcas)
│   ├── autodataService.js      (AutoData API externa: busca marcas/modelos/consumo, normaliza)
│   └── noticiasService.js      (GNews API: busca "electric car brazil", categoriza por regex)
├── repositories/       (queries SQL diretas ao PostgreSQL)
└── validations/        (schemas Zod: auth, condutor, modelo)
```

### Pipeline de Dados — `we-electric-data/`

```
src/
├── index.js                    (pipeline principal: scrape fichacompleta → merge INMETRO → seed DB)
├── config.js                   (Zod: FIRECRAWL_API_KEY, DATABASE_URL, BRAND_URL, MODEL_FILTER,
│                                VERSION_URLS, YEAR_FILTER, ONLY_ELECTRIFIED, LOG_LEVEL)
├── merge.js                    (merge dos registros scraped com dados INMETRO)
├── remergeInmetro.js           (re-aplica merge INMETRO sobre registros já no banco, sem re-scrape)
├── schema.js                   (schema Zod do registro de veículo)
├── logger.js                   (pino com pino-pretty)
├── db/
│   ├── pool.js                 (pg Pool via DATABASE_URL)
│   └── seed.js                 (upsert de registros no banco)
├── firecrawl/
│   └── client.js               (instância Firecrawl configurada)
├── fichacompleta/
│   ├── brandPage.js            (scrape da página de marca → lista de URLs de modelos)
│   ├── modelPage.js            (scrape da página de modelo → lista de versões + isEletrificado())
│   └── versionParser.js        (scrape da página de versão → registro completo)
├── inmetro/
│   ├── xlsxLoader.js           (lê planilha INMETRO .xlsx → Map<modelo, dados> por ano)
│   ├── aliasesLoader.js        (carrega aliases/{marca}.json → Map de variantes → nome canônico)
│   ├── autoAliasGenerator.js   (gera aliases automaticamente comparando nomes scraped vs INMETRO)
│   ├── unmatchedReport.js      (gera relatório JSON de versões sem match INMETRO)
│   └── aliases/                (JSONs por marca: {marca}.json com aliases de modelos)
├── utils/
│   └── parsers.js
└── scripts/
    ├── applyInmetro.js         (script avulso para aplicar INMETRO em lote)
    └── inspectInmetro.js       (inspeciona dados INMETRO carregados)
```
