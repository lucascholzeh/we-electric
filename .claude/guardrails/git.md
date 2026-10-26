# Git Guardrail

Hooks valem para commits **feitos pelo Claude** (ADR-005). Commits manuais podem usar
`node .claude/hooks/pre-commit.mjs` voluntariamente.

**Pre-commit automático** (quando o Claude roda `git commit`, inclusive `git add … && git commit`, `commit -a`,
`git commit <arquivos>` e opções globais como `--no-pager`; caminhos com aspas, absolutos ou após `cd` são resolvidos —
glob ou caminho que não resolve faz checar todos os arquivos alterados):
1. arquivos proibidos → deny (`git.forbiddenCommitPaths`: `.env*` exceto `.example`, chaves/certificados,
   `settings.local.json`, logs/estado do Harness, `node_modules/`, `dist/`, planilhas INMETRO, dumps);
2. secret scan do conteúdo de cada arquivo → deny;
3. ESLint dos arquivos JS/Vue por app → deny se houver erro novo;
4. `vitest related` dos arquivos por app → deny se falhar;
5. testes do Harness se `.claude/{hooks,tools,tests,guardrails}` ou `.claude/settings.json` mudou.

**Post-commit:** registra hash, assunto, arquivos, checks do pre-commit e status da última validação em
`.claude/observability/logs/commits-*.jsonl`.

| Comando | Regra | Decisão |
|---|---|---|
| `git push --force` / `-f` / `+ref` / `--force-with-lease` / `--mirror` | `git-force-push` | ask (nunca sem autorização explícita) |
| `reset --hard`, `clean -f`/`--force` (flags em qualquer ordem), `checkout -f`, `switch -f`/`--discard-changes`, `checkout -- .`, `restore .`, `branch -D`, `stash drop/clear`, `rebase`, `filter-*` | `git-history-rewrite` | ask |
| `git add -f` | `git-add-force` | ask |
| `--no-verify`, `git config core.hooksPath` | `git-hooks-bypass` | ask |
| Mensagem com `Co-Authored-By: Claude` | `git-coauthor-claude` | deny (preferência do usuário) |

**Convenções do repositório:** mensagens `tipo: descrição` em português (`feature:`, `feat:`, `chore:`, `docs:`, `fix:`);
commit/push apenas quando o usuário pedir; nunca commitar direto algo que o pre-commit bloqueou "com outro comando".
