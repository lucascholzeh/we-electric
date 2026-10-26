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

- **Não existe banco local em uso.** `.env`, `BackEnd-WEElectric/.env` e `we-electric-data/.env` apontam para o
  **Supabase de produção** (pooler). Qualquer escrita via script/shell atinge produção (KI-001).
- `npm run dev` / `npm start` do backend executa `init.sql` no boot — é idempotente (`CREATE TABLE IF NOT EXISTS`),
  mas qualquer DDL novo nele roda em produção no próximo start.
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
