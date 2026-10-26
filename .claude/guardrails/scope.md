# Scope Guardrail

**Princípio:** a tarefa define o escopo. Problema encontrado durante o trabalho é classificado assim:

| Classe | Ação |
|---|---|
| **Relacionado** ao requisito | pode corrigir |
| **Necessário** para a solução funcionar | pode corrigir — registrar no escopo com justificativa |
| **Fora do escopo** | **não alterar**; registrar "Found but intentionally not changed" na resposta final e, se relevante, em `memory/issues.md` |

**Proibido sem pedido explícito:** refatoração não relacionada, renomeações, reformatação, mudança de arquitetura,
mudança de contrato (rota, payload, props/emits, schema), atualização de dependência.

**Aplicação mecânica:**
1. MEDIUM/HIGH: o Orchestrator registra o escopo do plano —
   `node .claude/tools/scope.mjs set "<tarefa>" FrontEnd-WEElectric/src/utils/custos.js FrontEnd-WEElectric/src/components/compare/`
2. Toda edição fora do escopo gera aviso imediato no contexto (hook `post-tool-use`).
   Resposta ao aviso: reverter **ou** `scope.mjs add <arquivo>` + justificativa no relatório.
3. O `reviewer` compara `git diff --stat` com o plano.
4. Ao entregar: `node .claude/tools/scope.mjs clear`.

É aviso, não bloqueio: mudanças necessárias não devem travar; mudanças desnecessárias não devem passar despercebidas.
