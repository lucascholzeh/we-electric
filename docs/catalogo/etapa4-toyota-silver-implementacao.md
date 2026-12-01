# Toyota Silver — implementação host (20/11/2026)

## Fechamento22/11

Integração12gatesPASS16:40:12.505Z;fullPASS16:42:37.955Z(1225/8skip,81,56,243),
reviews independentes PASS. SQL14 aplicada apenas local com SHA
2549dac5f6a764e60ff909140bb1b12cd7ddfba750002e5a2a4424f9792a2c58.
Operação real PASS `toyota-silver-principal/verification.json`:4candidatos,
4identidades/1família/32observações,516decisões(32approve/484defer),replay/reuse
sem duplicação e check sem escrita. Baseline/pago/artefatos/Storage/gold preservados.
Dados locais ainda não publicados. Pendências abaixo são históricas.

Implementado o contrato fechado, sem SQL novo, banco, parser, rede ou créditos.
`extraction/toyotaPdf.js` valida o descritor, resultado canônico, 12 páginas e 747 itens pinados.
Saída: quatro candidatos, 26 campos técnicos + 103 equipamentos por bloco, oito domínios numéricos por versão.
Identidade proposta em `proposedIdentity`; subject, identidade canônica, ano e propulsão canônicos continuam nulos no staging.
Notas PBEV 2023 ficam em `output.documentNotes`, fora dos campos e das observações.
`candidates/toyotaSource.js` reconcilia B → PDF derivado → envelope Firecrawl, grant, C v2, termos, retenção, cancelamentos, manifest, caminhos, hashes e bytes.
`getToyotaPdfLineage` chama o lock B existente antes da releitura; persistência e revisão SQL ainda devem repetir os gates sob seus locks.
Política exclusiva `toyota-technical-pdf-v1`: defer/reject/approve_fields, até 129 chaves únicas e 1 MiB; BYD/Chevrolet mantêm seus limites.
Aprovação exige valor positivo literal, contexto completo igual ao mapa e prova conjunta exata de MY26→2026/BR, versão, motor e transmissão.
Evidência Toyota aceita somente os IDs determinísticos e paths exatos do envelope; evidência já gravada exige a linhagem incompleta completa.
Fixture offline `scripts/fixtures/toyota.mjs`: bytes preservados e estado atual do banco explicitamente simulado; não atesta estado real.
Handoff SQL 14: usar `fixture.output`, `fixture.identity` e os helpers `toyotaBlock`/`fieldMapping`; revalidar a cadeia em SQL direto e manter locks B primeiro.
SHA dos payloads, ordinais 0–3:
`52a73215f301c33ef024c1301993e95a98e714df855fb33d7d8b901bce69ca4c`
`0d1426202c9f7797d50b70e78b2bf9999ba8a5c204b24da6fdbb83726735abb3`
`2feead0f38a9372503bef3f3ab7111ac5ff26fb6a7aea1ee5fac982c40da27d7`
`5cb94b71d99584c612960bb077b26475daa0c586a21b8a665905111ff951c553`
Output SHA `706128f48869c7d799079b564d7076154ff04b4751870484c2e801b5bd2d2f26`; batchKey `3f684a6e96f52b17bcbb05faaeb22d738398dedd77a225b7a02fdc2e01971411`.
Validação: nove arquivos Vitest, 300 testes PASS (62 Toyota); ESLint dos dez arquivos host PASS.
Testes cobrem adapter, cadeia adversarial, revisão, reuso de evidência, repository com mock e cinco comandos CLI; regressões BYD/Chevrolet/INMETRO PASS.
Não verificados nesta etapa: SQL direto, papéis/RLS reais, concorrência, instalação vazia, upgrade 13→14 ou operação principal; dependem da migration 14.
