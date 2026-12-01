# Etapa 4 — status operacional das execuções

Implementado e verificado localmente em 2026-11-05, conforme o [contrato fechado](etapa4-status-execucoes-contrato.md). O CLI mantém `{ run, tasks }`: `run.status` deriva das tasks atuais; `run.administrativeStatus` conserva exatamente `catalogo_ops.runs.status`. Uma única SELECT parametrizada lê a run e as contagens ordenadas no mesmo snapshot, incluindo `tasks: []` quando não há tarefas. UUID inválido ou run inexistente mantém `INVALID_RUN`.

A precedência é: cancelamento administrativo; task uncertain; running; pending; zero tasks como pending; todas succeeded; todas cancelled; sucesso misturado com failed/cancelled como partial; restante terminal como failed. Tentativas históricas não participam; retry futuro continua pending. Running descreve task aberta, sem comprovar worker vivo ou lease válida. Uncertain indica reconciliação, sem autorizar retry. O snapshot não impede enqueue posterior.

O ajuste está restrito à leitura em `runtime.status`. A coluna persistida, `finished_at`, fila, permissões, migrations e barreiras de cancelamento da extração permanecem com o comportamento existente. A revisão independente e o Harness full combinado são gates do coordenador.

## Verificação executada

No diretório `we-electric-data`:

```powershell
node node_modules/vitest/vitest.mjs run src/catalogo/runtime.test.js
node node_modules/eslint/bin/eslint.js src/catalogo/runtime.js src/catalogo/runtime.test.js scripts/verify-catalogo-status.mjs
node scripts/verify-catalogo-status.mjs
```

Resultado: **76 testes PASS**, lint dos três arquivos **PASS** e **27 cenários SQL/CLI PASS**. A suíte cobre toda a precedência, contagens, um único SELECT parametrizado sem writes/locks, erro de UUID/run e preservação do estado administrativo. O verificador usa PostgreSQL real em 15422, login dedicado `catalogo_ingest_local` com role `catalogo_ingest` e sessões de leitura protegidas por `default_transaction_read_only=on`. Fixtures são inseridas somente em banco descartável com as quatro migrations existentes e roles reutilizadas. Inclui zero tasks, misturas, retry futuro, histórico failed seguido de succeeded e leitura enquanto outra conexão segura locks de linha sobre run/tasks. O banco foi removido; roles, memberships e histórico principal de migrations ficaram iguais.

Os dois comandos reais `node scripts/catalogo-local.mjs status <runId>` retornaram:

| Run | status | administrativeStatus | tasks |
|---|---|---|---|
| `7c53c10b-59c0-4619-bae6-7ca903e0cbe7` | succeeded | pending | succeeded: 1 |
| `ea5379db-0704-41cb-8f69-dbc0bea192d1` | succeeded | pending | succeeded: 1 |

Evidência: `.catalogo-local/evidence/etapa4-status-execucoes.json`, `2026-11-05T12:40:40.252Z`. Comparação integral dos registros antes/depois, também registrada por contagem e SHA-256: **3 runs, 5 tasks, 6 attempts e o filho `0e1a609c-6443-420a-9e67-f9845a3c4247` intactos**. A primeira run conserva failed/succeeded e a segunda succeeded. Houve zero writes nos dados principais, acessos ao Storage, parses, downloads externos ou chamadas pagas. A evidência histórica da [persistência](etapa4-persistencia.md) permanece preservada.

Gate combinado: Harness full PASS em 2026-11-05T12:45:05.643Z, coletor 664 PASS/8 SKIPPED; revisão independente APPROVE em etapa4-status-execucoes-review.md. Recorte aprovado; etapa 4 integral permanece aberta.
