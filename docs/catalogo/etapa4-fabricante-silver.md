# Etapa 4 — fabricante PDF: implementação e verificação local

Implementação do [contrato fechado](etapa4-fabricante-silver-contrato.md), verificada em 17/11/2026. A normativa `fixtures/chevrolet-trailblazer-2013-layout.json` não foi alterada; SHA canônico `ededb7313f999916ee77f8347c991f7bd7230e5cb4a64457df7c63206160c7e6`.

## Resultado implementado

- Adaptador puro `manufacturer-pdf-candidates@1`: reproduz as duas ocorrências completas, 60/59 campos e 22/23 numéricos promovíveis; reconcilia os 532 itens das seis páginas. Reutiliza o envelope preservado; não executa parser, download ou pesquisa.
- Seleção pelo host após validar original/filho, bytes, envelope, extrator, fonte e descritor aprovados. Os caminhos INMETRO e XLSX mantêm seus contratos e fingerprints anteriores.
- Revisão privada pela CLI existente, com a política `manufacturer-technical-pdf-v1`, contagens, pendências e sugestões exatas de evidência. Deferência não cria identidade, veículo, contexto ou observação.
- Contextos numéricos mantêm fuel/scenario/cycle/mode nulos, unidades cv/kgfm e qualifiers documentais. Bateria 12 V tem domínio/componente próprio; os dois torques diesel permanecem `defer_only` com diagnóstico e evidência da transmissão.
- Ano-modelo e mercado exigem complemento externo com o valor ligado ao próprio rótulo e à mesma variante, motor e transmissão. Capturas de marca/modelo/versão são verificadas pelo descritor. Correção exige evidência externa do valor/campo/unidade e contexto técnico, predecessor e motivo.
- Itens reutilizados entre cabeçalho/valor/contexto conservam os arrays normativos. Apenas os caminhos físicos de uma evidência fabricante são deduplicados, mantendo a primeira ocorrência; isso cobre o item fundido de refrigeração V6 em p6/i24 sem relaxar o resolver legado.

## Migration e autoria

`20261117184719_catalogo_manufacturer_pdf.sql` foi criada pela CLI local fixada, via `scripts/create-local-migration.mjs catalogo_manufacturer_pdf`. Seu SHA-256 é `2662cfc5fe96ae31d96b33c9b86d3f51b0497aec2316d0208564ac79fe51cc82`.

O gerador offline `scripts/build-catalogo-manufacturer-migration.mjs` deriva o mapa fechado do descritor e da reprodução aprovada, usa a proteção de escrita única existente e preserva um arquivo idêntico. Não conecta ao banco. A migration contém fingerprints e mapa semântico, nenhum UUID literal de fonte/artefato e nenhuma inserção de dados reais. As dez migrations anteriores não foram editadas.

Os dispatchers atuais `persist_candidate_batch` e `apply_silver_review` receberam ramos explícitos fabricante. Não há nova cadeia de renomes/wrappers. Seis helpers fabricante são privados, sem EXECUTE dos papéis operacionais, públicos ou de API. Apenas os pontos de entrada anteriores mantêm seus grants ingest/reviewer. Não foram criadas tabelas ou colunas técnicas.

## Evidência executada

`node scripts/verify-catalogo-manufacturer-pdf.mjs` **PASS** em `2026-11-17T19:06:08.095Z`. Relatório privado: `.catalogo-local/manufacturer-silver/verification.json`.

Os 12 gates executados cobrem:

1. Banco vazio: instalação das onze migrations sem linhas de evidência; helpers privados sem EXECUTE e SQL sem UUIDs literais.
2. Upgrade: instalação das dez migrations, cópia fiel dos 5.215 candidatos históricos e seus vínculos INMETRO/XLSX, quatro requests/replays de políticas legadas, instalação da onze e igualdade de hashes, IDs, payloads, histórico e grants dos pontos de entrada.
3. Falha na segunda linha de staging: rollback integral do lote e das duas linhas.
4. Leitura real offline do Storage, duas tasks concorrentes, um lote com dois candidatos, retomada após commit e reuso dos mesmos IDs; inspeção pela runtime.
5. SQL direto: alteração de valor, unidade, campo, descritor, hash, artefato, página e bytes não canônicos rejeitada sem escrita parcial.
6. Lease expirada durante espera pelo lock do lote, cancelamento e statement timeout: rollback e invariância das contagens.
7. Deferência real dos dois blocos: check read-only, aplicação explícita no descartável, request idempotente, reviewKey alterada e stale-head rejeitados; zero veículos e observações.
8. Negativos host/SQL: valor arbitrário/zero/negativo/expoente, kW/Nm/kWh, combustível/ciclo/protocolo inventados, campo de outra variante, ambos torques diesel, policy/field injection, ano editorial como ano-modelo, localização como mercado e fonte com termos/retenção alterados.
9. Falha após a primeira observação: rollback também de identidades, evidências, contextos, review e campos.
10. Promoção **sintética somente no descartável** dos 45 campos numéricos, com identidade externa explícita, evidências/contextos exatos e actor `catalogo_reviewer_local`.
11. Aprovação duplicada rejeitada, replay concorrente com o mesmo review ID e uma correção numérica com contexto/predecessor exatos.
12. Grants efetivos de API/publisher/anon/authenticated/service_role, proibição de DML direto pelo reviewer e review pelo ingest, RESET ROLE sem elevação e RLS mesmo com grants temporários transacionais a anon.

O teste de RLS usa anon; API/publisher foram inspecionados por `has_table_privilege`. Não foram criados logins nem alteradas memberships do cluster para simular um login API inexistente. O banco descartável usa tabelas Storage mínimas para instalar DDL; os bytes reais foram lidos do Storage local privado existente, sem escrita nele.

`node node_modules/vitest/vitest.mjs run src/catalogo/extraction/manufacturerPdf.test.js src/catalogo/candidates/candidates.test.js src/catalogo/candidates/numeric.test.js src/catalogo/candidates/runtime.test.js`: **117 testes PASS**. Inclui regressões do vínculo entre valor/rótulo de ano-modelo/mercado, da associação conjunta à variante e das políticas antigas. ESLint dos arquivos alterados: **PASS**. Gerador executado novamente: conteúdo **idêntico**.

## Estado preservado e limites

Snapshot próprio antes/depois do verificador: principal com dez migrations, 22 artefatos, 22 objetos Storage, seis lotes, 5.215 candidatos, seis reviews pré-existentes e zero review_fields/subjects/vehicles/contexts/observations/gold. As contagens e hashes das tabelas verificadas permaneceram iguais. Os dois bancos descartáveis foram removidos. Download/parser/chamadas pagas deste incremento: **zero**.

As propostas em `.catalogo-local/manufacturer-silver/disposable-defer-proposals.json` referenciam candidatos do banco descartável já removido; são evidência do fluxo e não requests aplicáveis ao principal. Propostas com IDs duráveis do principal devem ser preparadas somente após seu staging coordenado.

A migration onze e o staging fabricante **não foram aplicados ao principal por esta implementação**. A revisão independente e o Harness full são gates do coordenador. A identidade real segue pendente: nenhuma observação ou veículo real foi criado, e nenhum complemento sintético foi inserido no principal. Não há pendência de nova confirmação jurídica ou de licença do usuário.

## Fechamento coordenado e operação principal,18/11

Full PASS17/11T19:07:48.122Z (1004/8skip,81,56,243) e revisões finais funcional,
segurança e qualidade dos dados PASS. A conferência independente dos119campos
e45trios domínio/unidade/valor está em `etapa4-fabricante-silver-qualidade.md`.
Não houve nova aquisição nem parser durante esse fechamento.

Somente após os gates, o wrapper local aplicou11 e o operador executou a CLI
de staging/check/defer/replay. Resultado real PASS em
`.catalogo-local/manufacturer-silver-principal/verification.json`: lote
`26772e77-932d-4526-8a5c-c6eafa17a133`,2candidatos deferred,60/59campos,
2reviews e119review_fields. Check read-only e replay idempotente comprovados;
segundo run reutiliza lote/IDs. Principal passa5215→5217candidatos,6→7lotes,
6→8reviews; preservados22artefatos/objetos,11migrations,0veículos/observações/gold,
estado pago1/999 e fingerprints de todos os dados anteriores. Nenhuma promoção
numérica ou identidade sintética entrou no principal. A etapa4 integral continua aberta.
