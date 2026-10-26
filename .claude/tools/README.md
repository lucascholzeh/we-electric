# Tools do Harness

Princípio: **READ → ANALYZE → WRITE → TEST → VALIDATE.** O Harness usa as ferramentas que o projeto já tem
(detectadas, nunca instaladas automaticamente).

## Camada de ferramentas

| Necessidade | Ferramenta | Proteção |
|---|---|---|
| Inspeção do filesystem / busca no código | Read, Glob, Grep (nativas) | `Read(**/.env)` pede confirmação |
| Edição | Edit, Write | PreToolUse: secrets, arquivos sensíveis, deps, anti-tamper |
| Shell | Bash, PowerShell | PreToolUse: `commandRules` (produção, git, destrutivos, segredos) |
| Testes / lint / build / análise estática | `validate.mjs` (Vitest, ESLint, `node --check`, vite build) | resultado vira evidência |
| Git / análise de diff | `git diff`, `git log`, `git show` | Git Guardrail + pre-commit |
| Banco | só via código da aplicação, leitura | Production Guardrail (DB = produção) |
| APIs | `curl` em `localhost` (rotas de leitura) | sem escrita em produção |
| Navegador | Playwright MCP (`browser_resize` 375px) | — |
| Logs | `report.mjs`, `observability/logs/*.jsonl` | redação de segredos |

## Scripts

| Script | Uso |
|---|---|
| `validate.mjs` | `node .claude/tools/validate.mjs [--level quick\|standard\|full] [--app <nome>] [--base <ref>] [--json] [arquivos...]` — Quality Gate; grava `state/last-validation.json` (lido pelo Stop gate) |
| `scope.mjs` | `set "<tarefa>" <paths>` · `add <paths>` · `show` · `clear` — Scope Guardrail |
| `report.mjs` | `[--session <id>] [--since <ISO>] [--json]` — o que o Harness fez (tools, agents, validações, guardrails, commits) |
| `secret-scan.mjs` | `[--staged \| arquivos]` — imprime `arquivo:linha tipo`, nunca o valor |
| `detect.mjs` | `[--json]` — apps, stack, scripts e ferramentas instaladas |

`lib/`: `apps` (detecção), `checks` (runners), `gate` (Stop gate), `git`, `glob`, `guards` (avaliação de regras),
`hook-io`, `log` (JSONL + estado + redação), `paths`, `policy`, `secrets`.

No Windows, os runners chamam `node node_modules/<pkg>/bin` diretamente (sem `npx`/shell).
