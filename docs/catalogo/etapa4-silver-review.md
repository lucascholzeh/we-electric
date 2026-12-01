# Etapa 4 — revisão funcional independente do host silver

2026-11-09. Parecer **aprovado no escopo funcional focal**, após recheck de RV-S1/RV-S2 e leitura da integração nova concluída às `2026-11-09T18:58:10.483Z`. Não há finding funcional aberto neste delta. Revisão por leitura dos arquivos locais, inclusive untracked, segundo `.claude/skills/pr-review/SKILL.md`, contrato `etapa4-silver-contrato.md` e interface `etapa4-silver-sql.md`. O reviewer não alterou implementação nem executou migrations, parser, build, download ou suíte integral. Os findings HOST-S1/S2/S3 são tratados separadamente em `etapa4-silver-host-security.md` e não foram duplicados aqui.

## Findings enviados ao implementador e encerrados

### RV-S2 — CRITICAL — conclusão de normalize é recusada

**Encerrado.** `finishTask` agora admite `normalize`, mantendo validação de task/attempt/token/lease, correspondência de operação da task e do run e fence de cancelamento na mesma conexão/transação. Testes focais cobrem conclusão e rollback por cancelamento/operação divergente/run ausente. A integração nova conclui normalize antes de qualquer revisão humana, inclusive no reuso do lote, e recusa staging/conclusão com mismatch, cancelamento ou lease vencido.

Registro original:

`we-electric-data/src/catalogo/operations.js:89` aceita `requiredRunOperation` somente `extract`, enquanto `src/catalogo/candidates/runtime.js:50` passa `normalize`.

Cenário: o staging persiste e commita o lote; o finalizador lança `Invalid completion operation` antes de acessar o banco; o runtime converte isso em `LEASE_COMPLETION_FAILED`. A task fica running e toda retomada falha da mesma forma, inclusive quando o lote é reutilizado. Isso impede concluir a execução técnica independentemente da revisão humana.

Reprodução focal original, sem banco: importar `finishTask` e executar `finishTask({}, {requiredRunOperation:'normalize'})` produzia `Invalid completion operation`. Executada em 2026-11-09 antes da correção.

### RV-S1 — IMPORTANT — inspeção e status omitem estado semântico

**Encerrado.** `status` preserva estado administrativo/agregado e acrescenta `semantic` somente em normalize. `CandidateRepository.runSummary` relaciona cada run às chaves `tasks.payload.batchKey`, sem depender de `originating_run_id`; o `EXISTS` evita contar a mesma ocorrência duas vezes. A listagem deriva `state/pendingFields` das últimas decisões por campo. Testes focais cobrem pending/deferred/rejected/partial/reviewed. A integração nova prova 448 pendentes também no segundo run que reutiliza o lote e percorre os 448 IDs sem perda/duplicação em páginas de 100.

Registro original:

`we-electric-data/src/catalogo/runtime.js:138` retorna apenas run/tasks; `src/catalogo/candidates/runtime.js:66` encaminha a lista sem derivar os estados. `CandidateRepository.listCandidates` entrega action/decisions, sem state ou pendingFields.

Cenário: após staging de 448 linhas, status técnico pode informar succeeded, mas não informa os 448 candidatos pendentes; a listagem inicial retorna action null sem o estado pending_review contratado. O contrato exige contagens pendentes separadas (linha 66) e estados resumidos na listagem (linha 152).

O requisito era manter status administrativo/agregado e acrescentar semântica separada somente para normalize; derivar estado e pendências da última decisão por campo na listagem, incluindo runs que reutilizam lote de outro run.

## Pontos conferidos por leitura

- CLI seleciona reviewer apenas em review-check/review-apply; staging e inspeção usam ingest dedicado. Construtores dos repositories conferem login e papel explícito, sem fallback administrativo.
- Paginação usa cursor ordinal exclusivo, ordenação estável e limite de 1 a 100. A CLI começa em -1, aceita próximos cursores de 0 a 99999 e valida UUID no repository. Página cheia final pode exigir consulta vazia adicional, sem perda ou duplicação de linhas.
- candidate-show inclui payload, lote, último review, histórico de campos e pendências derivadas; decisões posteriores por campo prevalecem porque o repository ordena por sequência.
- review-check não chama escrita. review-apply repete o preparo e validação antes da transação. A perda de resposta tem caminho explícito por reviewKey/hash: pula somente comparação de cabeça/snapshot/conjunto corrente já superados pelo próprio commit; continua verificando bytes e evidências. A integração nova prova replay com os mesmos IDs, tanto para decisões reais de defer quanto na promoção sintética.
- Staging prepara/adapta fora da transação e não cria identidade ou observação; persistência SQL recebe saída canônica integral e candidatos em ordem. O verificador novo reconstrói a saída integral dos 448 candidatos e compara seu hash canônico com o lote.

## Evidência do recheck e limites

Execução independente do reviewer: `node node_modules/vitest/vitest.mjs run src/catalogo/candidates/runtime.test.js src/catalogo/runtime.test.js src/catalogo/operations.test.js` em `we-electric-data`, às 15:55:47 locais: **3 arquivos, 115 testes aprovados, 8 ignorados**. Os ignorados são a integração PostgreSQL opt-in anterior; não foram usados como prova da integração nova.

Integração executada pelo implementador, com código e assertions inspecionados pelo reviewer: `scripts/verify-catalogo-silver.mjs`, relatório local `.catalogo-local/silver/verification.json`, **7 grupos aprovados** às `2026-11-09T18:58:10.483Z`:

- Leitura dos dois objetos reais preservados no Storage, staging durável dos 448 candidatos PDF2013, reconstrução canônica integral e conclusão técnica de normalize sem aguardar revisão.
- Novo run reutiliza o mesmo lote e informa 448 pendentes; listagem paginada percorre todos os IDs sem perda/duplicação. Quatro workers reutilizam um único lote e concluem usando pool de quatro conexões.
- Uno 2 portas, Uno 4 portas e outra ocorrência real são inspecionados. `reviewCheck` pelo runtime preserva contagens de 11 tabelas antes/depois; defer/retry conserva IDs e não cria identidade nem observação real.
- Propostas concorrentes deixam uma vencedora e recusam a cabeça obsoleta; mesma reviewKey com request alterado é recusada sem novas linhas. Mismatch/cancelamento/lease vencido recusam staging e conclusão sem lote parcial.
- Promoção exclusivamente sintética prova rollback, decimal exato `10.25`, observação `confirmed`, actor do login reviewer, vínculos de evidência e replay com os mesmos IDs. Gold permanece vazio.

O verificador aplicou as cinco migrations somente em banco descartável, reutilizando os papéis locais existentes sem criar logins temporários. O relatório é escrito depois de remover o banco e conferir novamente as quatro migrations e as contagens de artifacts/observations/Storage do principal, os atributos dos papéis e os hashes dos arquivos de migration. Nesse snapshot, o principal ainda estava sem a migration silver nova aplicada.

As fixtures `scripts/fixtures/silver.mjs` e seus descriptors injetados comprovam apenas o caminho sintético; os 448 candidatos e o read-only real têm prova separada acima. Nenhum candidato real foi promovido: a ausência de evidência suficiente de ano-modelo continua impedimento de dados. A aprovação cobre RV-S1/RV-S2 e o comportamento funcional observado, sem repetir revisão ampla, gates SQL/HTML/segurança, harness full, build, parser ou aquisição. O relatório declara zero chamadas de parser, downloads e chamadas pagas.
