# Hooks do Harness

Registrados em `.claude/settings.json`. Protocolo do Claude Code: JSON no stdin, JSON no stdout, exit 0.
Lógica compartilhada em `../tools/lib/`; regras em `../guardrails/policy.json`.

| Arquivo | Evento | Faz |
|---|---|---|
| `pre-tool-use.mjs` | PreToolUse (Bash, PowerShell, Edit, Write, NotebookEdit) | aplica `commandRules`/`fileRules`/`contentRules`, secret scan, Dependency Guardrail; em `git commit` chama o pre-commit |
| `pre-commit.mjs` | (módulo) / manual | arquivos proibidos, secrets, ESLint e `vitest related` por app, testes do Harness — sobre staged ∪ `git add`/pathspecs do comando; todos os alterados quando não dá para resolver (glob, `bash -c`, `xargs git add`) |
| `post-tool-use.mjs` | PostToolUse (Bash, PowerShell, Edit, Write, NotebookEdit, Agent, Skill) e PostToolUseFailure (mesmas ferramentas: só activity log) | activity log, rastreio de edições da sessão, `node --check`, Scope Guardrail; registra commit |
| `post-commit.mjs` | (módulo) / manual | grava hash, arquivos, checks do pre-commit e status do gate em `commits-*.jsonl` |
| `stop-gate.mjs` | Stop | bloqueia (1× por situação) entrega com código sem validação posterior/parcial/falha — edições via Edit/Write e via shell (`git status` + mtime/ctime posterior ao 1º comando de shell da sessão; removido/movido conta pela data da pasta) |

Decisões do PreToolUse: `deny` bloqueia · `ask` força confirmação do usuário **mesmo que a permissão esteja liberada
em `settings.local.json`** · sem saída = fluxo normal de permissões (o hook nunca retorna `allow`, para não
contornar o sistema de permissões).

**Erro interno de hook** (ADR-006): vira `systemMessage` (aviso ao usuário) e, no PreToolUse, `ask` — sem as regras
avaliadas, o usuário confirma. Stack no stderr. Erro de sintaxe/import num arquivo do próprio Harness derruba o
processo antes disso (o Claude Code trata como erro não bloqueante); por isso toda edição aqui pede confirmação e
passa por `node --check`. Cobertura de regressão em `../tests/` (inclui testes e2e que executam os hooks como processos).

Manual:
```bash
node .claude/hooks/pre-commit.mjs     # checa o que está staged, como o Claude faria
node --test ".claude/tests/*.test.mjs"
```
Alterar arquivos desta pasta exige confirmação (guardrail `guardrail-tamper-file`). Toda regra nova precisa de caso de teste.
