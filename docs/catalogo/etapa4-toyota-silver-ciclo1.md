# Toyota Silver — correções locais do ciclo 1

`candidate-show` Toyota agora confere candidato, batch, hashes, layout, relatório e run de criação normalize antes de sugerir evidências.
`getCreationRuns` é compartilhado pelos repositórios ingest e reviewer, sem ampliar permissões.
SQL 14 valida tipos e UUIDs conforme `z.uuid()` antes dos casts; razões e reviewKey seguem `String.trim()` e limites UTF-16.
O dispatcher encaminha a política Toyota antes de converter candidateId; os ramos legados permanecem preservados.
O verificador testa separadamente a rejeição de taskId pelo CHECK existente e usa status HTTP 201 para exercitar rejeições reais de linhagem.
Propostas SQL diretas negativas verificam rejeição lexical e rollback; a execução será feita pela sessão principal.
Relatório anterior `verification.json` preservado; novas execuções usam `verification-cycle1-<timestamp>.json`.
Validação local: três arquivos Vitest, 90 testes PASS; 13 migrations instaladas com hashes preservados.
Sem execução de banco, aquisição, parser, rede ou serviços pagos nesta correção.
