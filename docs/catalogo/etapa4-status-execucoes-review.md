# Etapa 4 — revisão independente do status de execuções

2026-11-05. **APPROVE no recorte de status por leitura**, incluindo verificação de segurança delimitada. Nenhum finding identificado. O Harness full combinado continua como gate separado do coordenador; este parecer não aprova a etapa 4 integral.

## Código e contrato

Conferidos [contrato fechado](etapa4-status-execucoes-contrato.md), `runtime.status`, casos de `runtime.test.js`, `scripts/verify-catalogo-status.mjs`, [relato da entrega](etapa4-status-execucoes.md) e atualização histórica de [persistência](etapa4-persistencia.md). Skill Supabase aplicada. Não foram repetidos testes, consultas ao banco, parser ou ensaios de persistência pelo revisor.

Uma única SELECT parametrizada por UUID consulta a run e agrega suas tasks no mesmo snapshot SQL. A subconsulta correlacionada retorna contagens positivas agrupadas e ordenadas por status; `COALESCE` preserva a run sem tasks com `[]`. Run inexistente e UUID inválido mantêm `INVALID_RUN`, este último antes da consulta. O redutor usa somente esse resultado e cumpre a precedência contratada: cancelamento administrativo, uncertain, running, pending/zero tasks, sucesso integral, cancelamento integral, parcial terminal com sucesso e restante terminal failed. O schema existente limita os estados possíveis. Tentativas históricas e elegibilidade temporal não entram no agregado.

`administrativeStatus` expõe exatamente o estado persistido, sem substituir as barreiras de cancelamento. Não há writes, row locks, alteração de `finished_at`, migrations, permissões ou mudanças na fila/conclusão. A resposta limita-se a identificadores, operação, estados e contagens; não acrescenta documento, payload, credencial, token ou diagnóstico bruto. O SQL estático usa parâmetro para a entrada; os guards locais existentes permanecem aplicáveis. Não há novo caminho de Storage, parser ou rede externa. Sem finding de segurança no delta.

## Evidência e limites

Evidência lida diretamente: `.catalogo-local/evidence/etapa4-status-execucoes.json`, `2026-11-05T12:40:40.252Z`, **27 checks PASS**. O verificador testa a consulta real em PostgreSQL 15422, incluindo zero tasks, toda a precedência, contagens, histórico/retry futuro, erros e leitura enquanto outra conexão segura row locks de run/tasks. Fixtures ficam em banco descartável, removido no finally, com roles/memberships e migrations principais preservados.

Os pools de leitura do verificador usam login dedicado ingest, sem superuser/bypassrls, com `default_transaction_read_only=on`. Os dois processos CLI reais usam o bootstrap ingest normal; seu comportamento somente leitura foi conferido pelo código e pela comparação integral antes/depois. Ambos retornaram `status: succeeded`, `administrativeStatus: pending` e uma task succeeded. Os hashes antes/depois são iguais para **3 runs, 5 tasks, 6 attempts e um filho**; o histórico failed/succeeded da primeira execução e succeeded da segunda permanece intacto. Registrados zero writes nos dados principais, acessos a Storage, parses, downloads e chamadas pagas.

O relato da implementação registra **76 testes focados PASS** e lint PASS; não executei novamente essa suíte. A documentação preserva o resultado histórico anterior e explica a nova leitura sem alegar encerramento físico da run. O snapshot não garante worker vivo, lease válida, retry imediato ou ausência de enqueue posterior; uncertain não autoriza retry. Estes limites constam no contrato e no relato da entrega.
