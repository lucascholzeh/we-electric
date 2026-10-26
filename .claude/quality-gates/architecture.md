# Gate 7 — Architecture

**PASS quando o diff respeita `memory/patterns.md` e o `CLAUDE.md`:**
- backend: Route → Middleware → Controller → Service → Repository; erro de negócio com `.status`; SQL parametrizado; Zod em toda entrada;
- frontend: API só via `services/`; estado global em Pinia, local em composables; lógica pura em `utils/`; Tailwind inline; mobile-first;
- pipeline: logger pino (nunca `console.log`), config via Zod, rate limit do Firecrawl;
- nenhum nome de fornecedor externo em texto visível ao usuário;
- nenhuma abstração nova sem segundo uso real.

**FAIL quando:** camada pulada (controller com SQL, componente chamando axios), padrão novo concorrente a um existente, ou decisão arquitetural sem ADR.

**Evidência:** seção Architecture do review.
