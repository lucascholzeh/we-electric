# Quality Gates

Uma tarefa passa quando **todos os gates relevantes** estão PASS com **evidência** (comando executado + resultado,
arquivo lido, finding resolvido). Sem evidência, o status é `NOT VERIFIED`, nunca PASS.

| # | Gate | Evidência mínima | Mecanismo automático |
|---|---|---|---|
| 1 | [Requirement](requirement.md) | critérios de aceite escritos antes de codar | — |
| 2 | [Implementation](implementation.md) | diff revisado, escopo respeitado | Scope Guardrail (post-tool-use) |
| 3 | [Tests](tests.md) | testes relevantes executados e passando | `validate.mjs` + pre-commit |
| 4 | [Regression](regression.md) | suíte dos apps afetados verde | `validate.mjs --level standard\|full` |
| 5 | [Review](review.md) | sem CRITICAL; IMPORTANT resolvido ou justificado | agent `reviewer` |
| 6 | [Security](security.md) | sem CRITICAL/HIGH relacionados | agent `security-reviewer` + secret scan |
| 7 | [Architecture](architecture.md) | padrões de `memory/patterns.md` respeitados | `reviewer` |
| 8 | [Final](final.md) | gates 1–7 PASS/SKIPPED justificado | Stop gate (`hooks/stop-gate.mjs`) |

**Relevância por risco**

| Gate | LOW | MEDIUM | HIGH |
|---|---|---|---|
| Requirement, Implementation, Tests, Architecture, Final | ✔ | ✔ | ✔ |
| Regression | SKIPPED permitido (`--level quick`) | ✔ | ✔ (`--level full`) |
| Review | auto-revisão com checklist | `reviewer` | `reviewer` |
| Security | SKIPPED com motivo | se tocar entrada/SQL/auth/segredos/chamada externa | ✔ sempre |

Status possíveis por gate: `PASS` · `FAIL` · `SKIPPED — <motivo>` · `NOT VERIFIED — <o que faltou>`.
