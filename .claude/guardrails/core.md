# Core Guardrail

Regras que valem para todo agente, em toda tarefa. As marcadas com ⚙️ são aplicadas mecanicamente por hook
(`policy.json` → `.claude/hooks/`); as demais dependem das instruções e são checadas no review.

| Regra | Aplicação |
|---|---|
| Não declarar teste/validação/revisão que não foi executado — sem evidência = `NOT VERIFIED` | instrução + Stop gate ⚙️ |
| Não encerrar com código alterado sem validação posterior à última edição | ⚙️ `stop-gate.mjs` |
| Não silenciar o Quality Gate: novo `eslint-disable`, `.only`/`.skip`, mudança no baseline de lint | ⚙️ `lint-disable-added`, `test-focus-skip-added`, `lint-baseline-*` (ask) |
| Não alterar os próprios guardrails (`settings.json`, `settings.local.json`, `guardrails/`, `hooks/`, `tools/`) sem o usuário confirmar | ⚙️ `guardrail-tamper-file`, `guardrail-tamper-cmd` (ask) |
| Não confiar no auto-relato de um agent: verificar com ferramenta (diff, validate, leitura) | instrução (orchestrator) |
| Máximo de 3 ciclos REVIEW→FIX; depois parar e reportar | instrução + contador do `validate.mjs` |
| Commit/push só quando o usuário pedir | instrução (CLAUDE.md) |

**Quando um hook bloquear (`deny`)**: não tente contornar (outro comando equivalente, desligar hook, editar policy).
Explique ao usuário o que foi bloqueado e por quê, e proponha a alternativa segura.

**Quando um hook pedir confirmação (`ask`)**: antes do prompt, diga ao usuário em uma frase o que o comando faz e
por que é necessário — o usuário decide com informação, não por reflexo.
