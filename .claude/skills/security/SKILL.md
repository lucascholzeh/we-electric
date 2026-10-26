---
name: security
description: Padrões de segurança aplicáveis a este repositório (Express + JWT + PostgreSQL/Supabase, Vue 3, pipeline Firecrawl) e como revisar um diff por SQL injection, XSS, CSRF, SSRF, command injection, authn/authz, segredos, exposição de dados, logs, uploads, validação de entrada e dependências. Use no agent security-reviewer ou ao implementar algo que toca essas superfícies.
---

# Security

Analise **a superfície que o diff toca**. Para cada classe: vetor de ataque concreto → existe no código? → severidade.

| Classe | O que procurar aqui | Padrão seguro |
|---|---|---|
| SQL injection (CWE-89) | template string com input em `query()`; `ORDER BY`/nome de coluna vindo do request | `$1..$n`; whitelist para colunas/ordenação |
| XSS (CWE-79) | `v-html`, `innerHTML`, conteúdo de notícia (GNews) ou nome de veículo renderizado como HTML | interpolação `{{ }}`; sanitizar se HTML for inevitável |
| AuthN | rota nova sem `authMiddleware`; `jwt.decode` no lugar de `verify`; segredo fraco/fallback (KI-002) | `router.use(authMiddleware)`; `jwt.verify` com `env.JWT_SECRET` |
| AuthZ / IDOR (CWE-639) | `:id` do request usado sem checar dono; `usuario_id` vindo do body | usar `req.user.id`, nunca id do cliente para recursos do usuário |
| Privilege escalation | campos extras aceitos no body (`role`, `admin`) | Zod `object` (descarta desconhecidos); nunca `...req.body` direto no SQL |
| CSRF | auth por cookie | hoje é Bearer no header (não afetado); se mudar para cookie → SameSite + token |
| SSRF (CWE-918) | URL de fetch/Firecrawl vinda do usuário | URLs fixas/whitelist (`BRAND_URL` é config, não input) |
| Command injection (CWE-78) | `exec`/`spawn` com input | sem shell; args em array |
| Segredos (CWE-798) | chave/token/URL com senha no código, em logs, no frontend (`VITE_*` é público!) | `process.env`; nunca expor no bundle |
| Exposição de dados | resposta retornando `senha_hash`, e-mail de terceiros, stack trace | selecionar colunas; `errorHandler` genérico |
| Logs sensíveis | `console.log(req.body)` em login/registro; token no log | logar ids, nunca credenciais |
| Validação de entrada | rota nova sem Zod; `parseInt` sem checar NaN; limites ausentes (`.max()`) | schema Zod com limites |
| Upload | (não existe hoje) | tipo/tamanho/destino controlados |
| Dependências | pacote novo, versão vulnerável | `npm audit --omit=dev`; Dependency Guardrail |
| Rate/custo | endpoint que dispara AutoData/GNews sem cache/limite | cache-first (`combustion_vehicles`), debounce no front |

## Severidade

- **CRITICAL** — explorável sem autenticação, vaza segredo/dado de usuários, ou executa código/SQL arbitrário.
- **HIGH** — explorável por usuário autenticado (IDOR, escalation) ou vaza dado sensível em condição comum.
- **MEDIUM** — exige condição improvável ou tem impacto limitado.
- **LOW** — hardening.

CRITICAL/HIGH **relacionados à tarefa** bloqueiam a entrega. Pré-existentes/fora do diff → Known Issue.
Nunca inclua exploit funcional no relatório — descreva a classe e o vetor.
