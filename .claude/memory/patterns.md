# Patterns (extraídos do código real — siga-os, não invente variações)

## Backend (`BackEnd-WEElectric/src`, ESM, sem ponto e vírgula, aspas simples)

**Fluxo:** `routes/*Routes.js` → `authMiddleware` (rotas protegidas: `router.use(authMiddleware)`) →
`validate(schema)` (body) → controller → service → repository → `database/connection.js`.

**Controller** (ex.: `controllers/authController.js`):
```js
export async function register(req, res, next) {
  try {
    const result = await authService.registerUser(req.body)
    res.status(201).json({ success: true, data: result })
  } catch (err) {
    if (err.status) return res.status(err.status).json({ success: false, error: err.message })
    next(err)
  }
}
```
**Service** — erro de negócio é `Error` com `.status`:
```js
const error = new Error('Perfil de condutor não encontrado')
error.status = 404
throw error
```
**Repository** — SQL parametrizado (`$1`), colunas explícitas, nunca interpolar input:
```js
const { rows } = await query(`SELECT ${SELECT_COLS} FROM perfis_condutor WHERE usuario_id = $1`, [usuario_id])
return rows[0] || null
```
**Validação:** schemas Zod em `validations/*Schemas.js`. Body → middleware `validate(schema)` (substitui `req.body`
pelo dado parseado; campos desconhecidos são descartados). Query string → `schema.safeParse(req.query)` no
controller (ex.: `modeloController.js`).

**Resposta:** sempre `{ success: true, data }` ou `{ success: false, error: '<mensagem pt-BR>' }`.
`errorHandler` responde 500 genérico (ver KI-003).

## Frontend (`FrontEnd-WEElectric/src`, Vue 3 `<script setup>`, sem ponto e vírgula)

- API só via `services/*.js` usando `api.js`; retorno padrão `data?.data ?? []`.
- Estado global em Pinia (`stores/`); estado de formulário/cálculo em composables (`useCalculadora`, `useMatch`).
- Lógica de negócio em funções puras de `utils/` (testáveis sem Vue). Formatação monetária/numérica via
  `formatarMoeda` / `formatarNumero` de `utils/custos.js`.
- Tailwind inline; CSS scoped só para animação/SVG. Mobile-first (`min-width`, nunca `max-width`).

## Pipeline (`we-electric-data/src`, ESM **com** ponto e vírgula)

- Config via Zod em `config.js`; logging com `logger` (pino) — nunca `console.log`.
- Importar `logger.js` carrega `config.js` (exige env). Em teste: `vi.mock('./logger.js', ...)` (ver `merge.test.js`).

## Testes

- Vitest (5 no backend/pipeline, 3.2 no frontend), arquivo `*.test.js` co-localizado, `import { describe, it, expect, vi } from 'vitest'`.
- Backend: teste que importa `config/env.js` (direta ou indiretamente) faz `vi.mock('dotenv', …)` — o `.env` real aponta
  para o Supabase de PRODUÇÃO e nunca é carregado em teste (ver `middlewares.test.js`).
- Funções puras: tabela de casos com `it.each`; cobrir happy path, null/vazio/inválido e limites.
- Middleware Express: `req` literal + `res` mock (`status`/`json` com `vi.fn(() => res)`) — ver `middlewares.test.js`.
- Valores `Intl` pt-BR têm espaço não separável: normalize com `.replace(/\s/g, ' ')` antes de comparar.
