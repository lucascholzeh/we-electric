# Gate 2 — Implementation

**PASS quando:**
- todos os passos do plano foram executados (ou desvios explicados);
- `git diff --stat` contém apenas arquivos do escopo ou adicionados com justificativa (`scope.mjs add`);
- nenhum contrato existente (rota, payload, props, emits, schema de banco) mudou sem necessidade declarada;
- nenhuma dependência nova sem justificativa (Dependency Guardrail);
- nenhum aviso de Scope Guardrail ficou sem resposta.

**FAIL quando:** há refatoração/limpeza fora do escopo, arquivo alterado sem relação com o requisito, ou TODO deixado no lugar de código.

**Evidência:** `git diff --stat` + lista de arquivos no relatório final.
