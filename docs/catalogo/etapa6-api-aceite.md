# Etapa 6 — aceite local

**PASS em25/11/2026.** API v2 e adaptadores v1 implementados conforme
[contrato](etapa6-api-contrato.md), com revisão explícita, filtros Zod,
paginação50/máximo100, cursor autenticado e estados de dados incompletos.
As leituras usam login exclusivo `catalogo_api_local`, transação readonly e
funções Gold filtradas; nenhum fornecedor ou gravação é acionado nos GETs.

Migration19 aplicada somente local, SHA
`3963df2964771b8e60439219cd92c135b23ea7373a88c460fd4850e73ddea9ae`.
O login foi provisionado por `node scripts/provision-catalogo-local.mjs --api`.
Ingestão, reviewer, publisher e suas credenciais anteriores foram preservados.

## Provas

- SQL/HTTP descartável: cinco gates PASS em
  `.catalogo-local/api-access/verification-2026-11-25T17-34-34-853Z-c6e17084.json`.
  Clean19/upgrade18, quatro veículos/32fatos, namespaces/colisões, revogação,
  erros, publicação entre requisições e hashes iguais antes/depois dos GETs.
-39requisições HTTP, incluindo todos endpoints v2 e adaptadores v1;12.966ms no
  total e677ms no máximo. O conjunto equivalente anterior levou324.145ms.
  A otimização materializa provas por statement, sem cache entre requisições;
  a comparação de valores antes/depois e a revogação passaram.
-13testes novos do backend:2.201identidades paginadas com sequência exata,
  1.201fichas v1 sem truncamento, UUIDs maiúsculos, filtros, cursor e privilégios.
  Credenciais/provisão:44testes focais PASS. Os casos sintéticos não ampliam o
  piloto nem substituem as provas reais de banco.
- Revisões [funcional](etapa6-api-review.md) e
  [segurança](etapa6-api-seguranca.md) aprovadas após correções.
- Full `2026-11-25T17:38:34.259Z` PASS:1468/8skip coletor,94backend,
  56frontend+build,243Harness. Sem supressões do scanner: URLs fictícias dos
  testes foram construídas como fixtures em tempo de execução. Avisos antigos
  de dependências do backend/frontend continuam registrados.
- Aplicativo real, principal local: sete requisições HTTP PASS, inclusive
  UUID/revisão maiúsculos e erro400.75tabelas inalteradas por hashes;
  papéis/senhas/associações anteriores preservados. Prova privada
  `.catalogo-local/api-principal-verification.json`.

Estado:19migrations, mesma revisão Gold
`73c4e4d6-0228-4d99-a506-ff03c39b8871`, quatro veículos/32valores. Preço e
linha comercial atuais permanecem ausentes. Nenhuma coleta, gasto Firecrawl
ou acesso remoto. Próxima etapa: consumidores frontend, cálculos e navegador.
