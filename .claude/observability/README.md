# Observability

Responde: *o que o Harness fez? por quê? o que falhou? quantas vezes tentou? o que foi corrigido? por que
considerou concluído?* — `node .claude/tools/report.mjs`.

| Caminho | Escrito por | Conteúdo |
|---|---|---|
| `logs/activity-AAAA-MM.jsonl` | post-tool-use (inclui ferramentas que falharam: `failed: true`), stop-gate, scope | sessão, agent, tool, alvo (arquivo ou comando ≤300 chars, cortado depois da redação) |
| `logs/guardrails-AAAA-MM.jsonl` | pre-tool-use | decisões deny/ask, ids das regras, alvo |
| `logs/validations-AAAA-MM.jsonl` | validate.mjs | nível, arquivos, apps, checks (status/tempo), NOT VERIFIED, status |
| `logs/commits-AAAA-MM.jsonl` | post-commit | hash, assunto, arquivos, checks do pre-commit, status do gate |
| `state/last-validation.json` | validate.mjs | última validação (lida pelo Stop gate) |
| `state/session-<id>.json` | hooks | edições da sessão, resultado do pre-commit, acks do Stop gate |
| `state/scope.json` | scope.mjs | escopo ativo da tarefa |
| `runs/AAAA-MM-DD-<slug>.md` | skill/agent delivery | run report (tarefas MEDIUM/HIGH) |

**Nunca registrado:** conteúdo de arquivos, segredos, tokens, senhas. Todo registro passa por redação
(padrões de segredo + valores reais dos `.env` locais → `[REDACTED]`) em `tools/lib/log.mjs`.

`logs/`, `state/` e `runs/` são locais (fora do git): dados por máquina e por sessão.
