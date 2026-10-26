# WE Electric — Instruções do projeto

Monorepo com três apps:
- `BackEnd-WEElectric/` — API Node.js (Express, controllers/services/repositories/validations).
- `FrontEnd-WEElectric/` — SPA Vue (components, views, stores, router, services).
- `we-electric-data/` — Pipeline de ingestão de dados (Firecrawl + INMETRO).

---

## Engineering Harness (obrigatório)

> **Implementar não é concluir.** Concluir = implementar + testar + revisar + corrigir + validar, **com evidência**.
> Não pare quando o código estiver escrito — pare quando a mudança estiver validada.

- **Toda tarefa que altera arquivos** (código, testes, SQL, config, dependências) segue a skill **`orchestrator`**
  (`.claude/skills/orchestrator/SKILL.md`). A sessão principal é o Orchestrator; os agents em `.claude/agents/` são
  acionados conforme o risco (LOW → inline; MEDIUM → + `reviewer`; HIGH → ciclo completo). Mapa de risco e
  comandos: `.claude/memory/project.md`.
- **Validação:** `node .claude/tools/validate.mjs --level quick|standard|full` (risco LOW|MEDIUM|HIGH). É a evidência
  dos gates — o hook Stop bloqueia a entrega se houver código editado sem validação posterior.
- **No fake confidence:** nunca afirmar teste executado, arquivo revisado, API funcionando ou correção feita sem ter
  executado/lido/testado de novo. O que não foi validado é declarado **NOT VERIFIED**.
- **Escopo:** problema fora do escopo não é corrigido — registrar "Found but intentionally not changed".
- **Iteração:** máx. 3 ciclos FIX→TEST→REVIEW; depois parar com ⚠️ CONCLUÍDO COM RESSALVAS ou ❌ NÃO CONCLUÍDO.
- **Guardrails mecânicos** (`.claude/guardrails/`, aplicados por hooks): segredos, `.env`, comandos destrutivos,
  **banco = Supabase de PRODUÇÃO** (todo `DATABASE_URL` aponta para ele), git (force push, reset, Co-Authored-By),
  dependências novas, anti-tamper do próprio Harness. `deny` não se contorna; `ask` exige explicar ao usuário antes.
- **Resposta final:** formato de `.claude/templates/final-response.md` — Implementado · Arquivos · Testes ·
  Revisão · Segurança · Quality Gates · Pendências · Status (✅ / ⚠️ / ❌).
- Visão geral do Harness: `.claude/README.md`.

---

## Regra de Negócio

Ferramenta de apoio à venda para vendedores de concessionárias. O vendedor usa a plataforma durante o atendimento para mostrar visualmente ao cliente as vantagens de comprar o veículo elétrico/híbrido da montadora. O foco é convencer e engajar o cliente com dados concretos, não ser um comparador genérico de mercado.

Três funcionalidades principais:

1. **Calculadora** — Vendedor insere o veículo a combustão atual do cliente e o modelo EV/Híbrido que está oferecendo. A plataforma calcula e exibe graficamente a economia mensal/anual em combustível, mostrando quanto o cliente vai economizar ao trocar.
2. **Match** — Vendedor (ou cliente) preenche perfil com 7 campos (autonomia, orçamento, prioridade, passageiros, uso diário, tipo de veículo, prazo). O sistema pontua os modelos disponíveis em 5 dimensões e apresenta o top 3 mais adequado com justificativas — ajuda o vendedor a recomendar o modelo certo.
3. **Compare** — Comparação lado a lado de 2–3 modelos elétricos/híbridos com specs, custos e gráficos — para o vendedor mostrar diferenciais entre opções ao cliente.

---

## Arquitetura

> Árvore de diretórios de cada app: `.claude/memory/project.md` › *Estrutura dos apps* (consultada sob demanda).

### Frontend — `FrontEnd-WEElectric/`
**Stack:** Vue 3 + Vite, Pinia, Vue Router 4, Axios, Tailwind CSS 3

### Backend — `BackEnd-WEElectric/`
**Stack:** Node.js, Express 4, JWT, bcrypt, Zod, PostgreSQL (pg), Axios

### Pipeline de Dados — `we-electric-data/`
**Stack:** Node.js ESM ≥20, Firecrawl, pg, pino, xlsx, zod, @supabase/supabase-js

Pipeline de ingestão de dados de veículos elétricos/híbridos.

**Scripts npm (`we-electric-data/`):**
```
npm start                   # pipeline principal (requer BRAND_URL ou VERSION_URLS)
npm run remerge:inmetro     # re-merge INMETRO sem re-scrape (requer BRAND_NAME=<marca>)
```

**Variáveis de ambiente do pipeline (`we-electric-data/.env`):**
```
FIRECRAWL_API_KEY
DATABASE_URL                # Supabase de PRODUÇÃO (não há banco local em uso — KI-001)
SUPABASE_URL                # usado por scripts auxiliares (check_db.mjs)
SUPABASE_SERVICE_ROLE_KEY   # usado por scripts auxiliares (check_db.mjs)
BRAND_URL                   # ex.: https://www.fichacompleta.com.br/carros/byd/
VERSION_URLS                # URLs de versões específicas separadas por vírgula (alternativa ao BRAND_URL)
MODEL_FILTER                # filtro de modelos por nome (CSV)
YEAR_FILTER                 # anos a incluir (CSV de inteiros)
ONLY_ELECTRIFIED            # 1/true/sim para filtrar só elétricos/híbridos
LOG_LEVEL                   # debug|info|warn|error (default: info)
```

---

## APIs Externas

### AutoData API
- **Uso:** Buscar veículos a combustão (Calculadora). Fluxo: busca marca → busca modelo → obtém consumo.
- **Integração:** `autodataService.js` no backend. O frontend chama `/v1/combustion/search`, `/v1/combustion/brands`, `/v1/combustion/models`.
- **Cache:** Resultados salvos em `combustion_vehicles` no banco para evitar chamadas repetidas.

### GNews API
- **Uso:** Notícias sobre EVs na `HomeView` e seção de notícias.
- **Integração:** `noticiasService.js` — busca "electric car brazil", categoriza por regex.

### Supabase (PostgreSQL)
- **Uso:** Banco de dados principal. Não há banco local em uso: todo `DATABASE_URL` (raiz, backend, pipeline) aponta para o Supabase de PRODUÇÃO (KI-001).
- **Conexão DB:** `connection.js` (pg Pool com SSL, session pooler do Supabase) via `DATABASE_URL`; o `docker-compose.yml` preenche esse `DATABASE_URL` a partir de `SUPABASE_DATABASE_URL` do `.env` da raiz.

### Firecrawl
- **Uso:** Scraping do site fichacompleta.com.br no pipeline `we-electric-data`.
- **Integração:** `we-electric-data/src/firecrawl/client.js`.

---

## Padrões de Código

### Frontend
- **Componentes:** `<script setup>` + Composition API. Props tipadas com `defineProps`. Emits com `defineEmits`.
- **Estado global:** Pinia stores. Estado local de formulário/cálculo em composables (`useCalculadora`, `useMatch`).
- **Chamadas de API:** Sempre via `services/`. Nunca chamar axios diretamente em componentes/views.
- **Estilo:** Tailwind classes inline. Sem CSS scoped, exceto casos de animação/SVG.
- **Formatação:** Usar helpers de `utils/custos.js` para valores monetários e consumo.
- **Fornecedores de dados externos (AutoData, Firecrawl, GNews, etc.):** NUNCA expor o nome do fornecedor em texto visível ao usuário — labels, botões, tooltips, mensagens de loading, descrições, títulos de hover (`title=`), aria-labels, copy de marketing, qualquer string renderizada. Usar textos genéricos como "Buscando...", "Buscar online", "Resultado online", "dados de consumo obtidos de fontes externas". Nomes de fornecedores podem aparecer em código interno (nomes de variáveis, comentários, IDs de endpoints, classes CSS condicionais, chaves de dados). Só incluir o nome do fornecedor na UI quando o usuário pedir explicitamente.

### Backend
- **Fluxo:** Route → Middleware (auth/validate) → Controller → Service → Repository → DB.
- **Validação:** Zod em todas as rotas que recebem body/query. Middleware `validate.js`.
- **Auth:** JWT Bearer token. `authMiddleware.js` injeta `req.user` nas rotas protegidas.
- **Erros:** Lançar erros com `status` e `message`. `errorHandler.js` formata a resposta.

### Pipeline de Dados
- **Módulos ESM** (`"type": "module"`). Node.js ≥20.
- **Config via Zod** em `config.js` — falha com mensagem clara se variável ausente.
- **Logging** com pino. Nunca `console.log` — usar `logger.info/warn/error`.
- **Rate limiting** de 500ms entre requisições ao Firecrawl para não sobrecarregar o site.
- **INMETRO aliases** ficam em `inmetro/aliases/{marca}.json` — um arquivo por marca.

### Testes e Lint (os 3 apps)
- **Testes:** Vitest (5 no backend e no pipeline; 3.2 no frontend, que usa Vite 5 — ADR-003) — `npm test` em cada app.
  Arquivos `*.test.js` ao lado do código, imports explícitos de `vitest`.
- **Lint:** ESLint 10 (flat config, regras de corretude) — `npm run lint`. Erros pré-existentes congelados em
  `eslint-suppressions.json`: o lint falha só para erros novos. Não suprimir erros novos.

---

## Princípios de UI — Mobile-First (obrigatório)

Todo trabalho de frontend deve ser mobile-first:

- CSS base para viewports ≥320px. Desktop via `@media (min-width: ...)` — nunca `max-width`.
- Layouts em coluna única primeiro; grids/multi-coluna só em breakpoints maiores.
- Alvos de toque mínimos 44×44px. Ações primárias no alcance do polegar.
- Unidades fluidas: `clamp()`, `rem`, `%`, `vw`. Evitar pixels fixos em tipografia e espaçamento.
- Validar layout em ~375px antes de considerar qualquer tarefa de UI concluída.
- **Referências de estilo:** `Navbar.vue` (nav responsiva), `AreaCondutorView.vue` (layout responsivo com breakpoints).

---

## Variáveis de Ambiente

```
# Postgres local (no .env da raiz; sem uso hoje — KI-001)
POSTGRES_DB, POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_PORT

# Banco de PRODUÇÃO (docker-compose → DATABASE_URL dos containers)
SUPABASE_DATABASE_URL

# App
API_PORT=3000
JWT_SECRET
JWT_EXPIRES_IN=7d

# APIs externas
AUTODATA_KEY (ou similar — ver config/env.js)
GNEWS_API_KEY
FIRECRAWL_API_KEY

# Pipeline we-electric-data (ver seção Pipeline de Dados acima para lista completa)
DATABASE_URL
SUPABASE_URL
SUPABASE_SERVICE_ROLE_KEY
```
