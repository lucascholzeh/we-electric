# Engineering Harness — WE Electric

Arquitetura que faz o Claude Code trabalhar como engenheiro sênior responsável pela entrega completa:
**IMPLEMENTAR + TESTAR + REVISAR + CORRIGIR + VALIDAR**, com evidência. Entrada para o modelo: `CLAUDE.md` da raiz.

```
TASK ─► ORCHESTRATOR (sessão principal · skills/orchestrator) ◄─► MEMORY (memory/)
            │
            ├─► task-analyzer ─► planner ─► implementer ─► tester ─► reviewer ∥ security-reviewer
            │                                                 ▲                  │
            │                                                 └── fixer ◄─ FAIL ─┤ QUALITY GATE (validate.mjs)
            │                                                                    ▼ PASS
            └──────────────────────────────────────────────────────────────► delivery
  Guardrails (guardrails/policy.json) aplicados por Hooks (hooks/) — independentes das instruções
```

| Pasta | Papel |
|---|---|
| `agents/` | 8 especialistas: task-analyzer, planner, implementer, tester, reviewer, security-reviewer, fixer, delivery |
| `skills/` | orchestrator, task-analysis, implementation, testing, pr-review, security, delivery (+ skills de terceiros locais) |
| `hooks/` | pre-tool-use, post-tool-use, pre-commit, post-commit, stop-gate |
| `guardrails/` | `policy.json` (regras mecânicas) + core, security, scope, production, git, dependencies |
| `tools/` | validate, scope, report, secret-scan, detect + `lib/` |
| `quality-gates/` | requirement, implementation, tests, regression, review, security, architecture, final |
| `memory/` | project, patterns, decisions, issues, lessons |
| `observability/` | logs/estado/runs (locais) |
| `templates/` | brief de subagent, análise, plano, review, security, run report, resposta final, ADR, KI, lesson |
| `tests/` | testes do próprio Harness (`node --test ".claude/tests/*.test.mjs"`) |

**Por que o Orchestrator é skill, não agent:** o ciclo precisa da conversa e das aprovações do usuário, e os agents não delegam (ADR-001).
**Por que nem toda tarefa usa todos os agents:** delegação proporcional ao risco (ADR-002).

## Em outro computador

1. `git pull` · `npm install` em `FrontEnd-WEElectric/`, `BackEnd-WEElectric/`, `we-electric-data/`.
2. Criar os `.env` (não versionados).
3. Opcional: reinstalar skills de terceiros (fontes na KI-008; o `skills-lock.json` é local).
4. Node `^22.12 || ^24` para os testes do backend e do pipeline (Vitest 5).
5. Conferir: `node .claude/tools/detect.mjs` e `node --test ".claude/tests/*.test.mjs"`.
