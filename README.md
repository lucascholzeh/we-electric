# WE Electric

Ferramenta de apoio à venda para vendedores de concessionárias de veículos elétricos e híbridos. Durante o atendimento, o vendedor usa a plataforma para mostrar visualmente ao cliente as vantagens de trocar para um veículo eletrificado — com dados concretos de economia, recomendação de modelo e comparação lado a lado.

## Sobre

O WE Electric não é um comparador genérico de mercado: é uma ferramenta de **conversão em ponto de venda**. Três funcionalidades centrais sustentam esse objetivo:

- **Calculadora** — o vendedor informa o veículo a combustão atual do cliente e o modelo elétrico/híbrido oferecido. A plataforma calcula e exibe graficamente a economia mensal e anual em combustível.
- **Match** — um formulário de 7 campos (autonomia, orçamento, prioridade, passageiros, uso diário, tipo de veículo, prazo) é pontuado em 5 dimensões contra o catálogo de modelos disponíveis, retornando um top 3 com justificativas — ajuda o vendedor a recomendar o modelo certo para o perfil do cliente.
- **Compare** — comparação lado a lado de 2 a 3 modelos elétricos/híbridos com especificações, custos e gráficos, para evidenciar diferenciais entre opções durante o atendimento.

## Arquitetura

Monorepo com três aplicações independentes:

```
WE Electric/
├── FrontEnd-WEElectric/   SPA Vue 3 — interface do vendedor/cliente
├── BackEnd-WEElectric/    API REST Node.js/Express
├── we-electric-data/      Pipeline de ingestão de dados (Firecrawl + INMETRO)
└── docker-compose.yml     Orquestração de api + scraper
```

Fluxo de dados:

1. O pipeline (`we-electric-data`) faz scraping de fichas técnicas via Firecrawl, funde com dados oficiais de consumo do INMETRO e grava no PostgreSQL (Supabase em produção).
2. O backend (`BackEnd-WEElectric`) expõe esses dados via API REST, cuida de autenticação, perfis de condutor e busca veículos a combustão sob demanda (para a Calculadora) via API externa, com cache em banco.
3. O frontend (`FrontEnd-WEElectric`) consome a API e entrega as três funcionalidades (Calculadora, Match, Compare) numa SPA responsiva.

```mermaid
flowchart LR
    subgraph Ingestão
        WED[we-electric-data]
    end
    subgraph Dados
        DB[(PostgreSQL / Supabase)]
    end
    subgraph API
        BE[BackEnd-WEElectric]
    end
    subgraph Cliente
        FE[FrontEnd-WEElectric]
    end

    WED -->|seed / upsert| DB
    BE <-->|queries| DB
    FE -->|REST /api/v1| BE
```

## Stack

| Camada | Tecnologias |
|---|---|
| Frontend | Vue 3 (Composition API), Vite, Pinia, Vue Router 4, Axios, Tailwind CSS 3 |
| Backend | Node.js, Express 4, JWT (jsonwebtoken), bcryptjs, Zod, PostgreSQL (`pg`), Axios |
| Pipeline de dados | Node.js ≥ 20 (ESM), Firecrawl (`@mendable/firecrawl-js`), `pg`, Pino, `xlsx`, Zod, Supabase JS |
| Banco de dados | PostgreSQL (Supabase em produção) |
| Infra local | Docker / Docker Compose |
| APIs externas | AutoData (dados de consumo de veículos a combustão), GNews (notícias sobre EVs), Firecrawl (scraping) |

## Como rodar

### Pré-requisitos

- Node.js ≥ 20
- PostgreSQL (local) ou uma instância Supabase
- Docker + Docker Compose (opcional, para subir a API containerizada)

### 1. Backend (`BackEnd-WEElectric/`)

```bash
cd BackEnd-WEElectric
npm install
```

Crie um `.env` com:

```
PORT=3000
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/we_electric
JWT_SECRET=troque-para-um-segredo-seguro
JWT_EXPIRES_IN=7d

# Opcionais — necessárias apenas para as rotas de combustão (Calculadora)
AUTODATA_PUBLIC_KEY=
AUTODATA_SECRET_KEY=

# Opcional — necessária para a seção de notícias
GNEWS_API_KEY=
```

```bash
npm run dev     # nodemon, hot-reload
# ou
npm start       # produção
```

A API sobe em `http://localhost:3000`, com as rotas montadas sob `/api`.

### 2. Frontend (`FrontEnd-WEElectric/`)

```bash
cd FrontEnd-WEElectric
npm install
```

Crie um `.env` (opcional — o valor abaixo já é o default):

```
VITE_API_URL=http://localhost:3000/api
```

```bash
npm run dev       # servidor de desenvolvimento Vite em http://localhost:5173
npm run build     # build de produção
npm run preview   # preview do build
```

### 3. Pipeline de dados (`we-electric-data/`)

```bash
cd we-electric-data
npm install
```

Crie um `.env` com:

```
FIRECRAWL_API_KEY=
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/we_electric
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
BRAND_URL=https://www.fichacompleta.com.br/carros/byd/
MODEL_FILTER=
VERSION_URLS=
YEAR_FILTER=
ONLY_ELECTRIFIED=
LOG_LEVEL=info
```

```bash
npm start                   # roda o pipeline completo (scrape + merge INMETRO + seed no banco)
npm run remerge:inmetro     # reaplica o merge INMETRO sobre registros já no banco, sem re-scrape
```

### 4. Via Docker Compose (API)

Com um `.env` na raiz contendo `SUPABASE_DATABASE_URL`, `JWT_SECRET` (e opcionalmente `API_PORT`, `AUTODATA_PUBLIC_KEY`, `AUTODATA_SECRET_KEY`):

```bash
docker compose up api
```

O serviço `scraper` fica atrás do profile `scrape` e não sobe por padrão:

```bash
docker compose --profile scrape run --rm scraper
```

## Estrutura

### `FrontEnd-WEElectric/`

```
src/
├── components/         componentes reutilizáveis, organizados por domínio
│   ├── home/            seção hero e índice de funcionalidades da Home
│   ├── shared/           componentes genéricos (ex.: imagem de veículo com fallback)
│   ├── calculadora/      seletor de veículo, painel de resultados, gráficos
│   ├── match/            cards de resultado, score ring, radar chart
│   └── compare/          colunas de comparação, TCO, veredicto, gráficos de barras
├── composables/         estado e lógica de Calculadora e Match (useCalculadora, useMatch)
├── layouts/             layout padrão com Navbar
├── router/              definição das rotas (Vue Router)
├── services/            camada de chamadas HTTP via Axios (auth, modelos, veículos, notícias)
├── stores/               estado global via Pinia (auth, condutor, modelos)
├── utils/                helpers de custo/consumo, cores de modelo, scoring do Match, vencedores do Compare
└── views/                telas: Home, Login, Perfil, Área do Condutor, Calculadora, Match, Compare
```

### `BackEnd-WEElectric/`

```
src/
├── app.js               Express: CORS, JSON, montagem de rotas, error handler
├── server.js             inicialização do banco → start do servidor
├── config/               variáveis de ambiente
├── database/             conexão, setup e schema SQL (init.sql, migrate.sql)
├── middlewares/          auth (JWT), validação (Zod), tratamento de erros
├── routes/                /v1/auth, /v1/condutores, /v1/modelos, /v1/combustion, /v1/noticias
├── controllers/          handlers HTTP, delegam para services
├── services/              regra de negócio, incluindo integração com AutoData e GNews
├── repositories/          queries SQL diretas ao PostgreSQL
└── validations/           schemas Zod por domínio
```

**Fluxo de requisição:** Route → Middleware (auth/validate) → Controller → Service → Repository → Banco.

### `we-electric-data/`

```
src/
├── index.js               pipeline principal: scrape → merge INMETRO → seed no banco
├── config.js               validação de variáveis de ambiente (Zod)
├── merge.js                 funde registros scraped com dados INMETRO
├── remergeInmetro.js        reaplica merge INMETRO sem re-scrape
├── schema.js                 schema Zod do registro de veículo
├── db/                       pool de conexão e seed (upsert) no PostgreSQL
├── firecrawl/                cliente Firecrawl configurado
├── fichacompleta/             scraping de marca, modelo e versão
├── inmetro/                   leitura da planilha INMETRO, aliases por marca, geração automática de aliases
└── scripts/                    scripts avulsos de aplicação/inspeção de dados INMETRO
```

## Endpoints principais da API

Todas as rotas abaixo estão sob o prefixo `/api`.

| Método | Rota | Descrição |
|---|---|---|
| POST | `/v1/auth/register` | Cria usuário |
| POST | `/v1/auth/login` | Autentica e retorna token JWT |
| GET | `/v1/auth/me` | Dados do usuário autenticado |
| PUT | `/v1/auth/me` | Atualiza perfil básico |
| GET / PUT / PATCH | `/v1/condutores/me` | Perfil de condutor (protegido) |
| GET | `/v1/marcas` | Lista marcas de veículos eletrificados |
| GET | `/v1/modelos` | Lista modelos |
| GET | `/v1/modelos/com-specs` | Lista modelos com especificações completas |
| GET | `/v1/modelos/:id` | Detalhe de um modelo |
| GET | `/v1/modelos/:id/historico-precos` | Histórico de preços de um modelo |
| GET | `/v1/veiculos` | Lista veículos (Calculadora/Match) |
| GET | `/v1/combustion/buscar` | Busca veículo a combustão (cache-first: banco → AutoData) |
| GET | `/v1/combustion/marcas` | Marcas de veículos a combustão |
| GET | `/v1/combustion/modelos` | Modelos de uma marca (combustão) |
| GET | `/v1/noticias` | Notícias sobre veículos elétricos |

## Licença

Projeto proprietário. Todos os direitos reservados — uso, cópia ou distribuição não autorizados são proibidos.

## Referências

- [Vue 3](https://vuejs.org/)
- [Vite](https://vitejs.dev/)
- [Pinia](https://pinia.vuejs.org/)
- [Tailwind CSS](https://tailwindcss.com/)
- [Express](https://expressjs.com/)
- [Zod](https://zod.dev/)
- [node-postgres (pg)](https://node-postgres.com/)
- [Supabase](https://supabase.com/docs)
- [Firecrawl](https://docs.firecrawl.dev/)
