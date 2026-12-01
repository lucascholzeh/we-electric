# Revisão de segurança das aprovações documentais versionadas

**Parecer estático aprovado após a correção de concorrência.** A revisão comparou a migração 17 e os caminhos do host com o [contrato aprovado](etapa4-aprovacoes-versionadas-contrato.md).

## Bloqueio encontrado

Em `REPEATABLE READ`, uma transação pode manter uma visão da ponta anterior mesmo depois de adquirir o bloqueio consultivo por extração. Se a correção já confirmou e a transação ainda vê o predecessor como ativo, a persistência de um novo lote ou a gravação de uma nova revisão pode aceitar a interpretação substituída. As gravações ocorrem em tabelas diferentes da inserção do sucessor. A unicidade por predecessor protege a disputa entre dois sucessores, mas não resolve essa disputa entre operações. Ver `documentary_batch_manifest` e `apply_documentary_silver_review` na [migração 17](../../we-electric-data/supabase/migrations/20261124011051_catalogo_documentary_approval_history.sql).

A correção exige `READ COMMITTED` em `write_documentary_approval` e `documentary_batch_manifest`, antes da validação da origem e da ponta. Dessa forma, cadastro, sucessão, persistência e revisão recusam a transação com snapshot fixo. O teste de regressão prepara snapshots anteriores em conexões de ingestão e revisão, confirma a sucessão em outra conexão e exige a rejeição pelo código de isolamento. Também confere a espera de uma persistência concorrente via `pg_blocking_pids` e exige que ela rejeite o lote obsoleto após o commit. [Ensaio de integração](../../we-electric-data/scripts/verify-catalogo-documentary.mjs)

## Controles examinados

- A migração preserva manifesto, SHA, referência, autor e data ao copiar as raízes. O vínculo de lote exige a mesma extração e chave nas duas referências. O backfill confere identidade, relatório, saída e hashes dos candidatos em ordem.
- As tabelas de histórico habilitam RLS, rejeitam atualização e exclusão e concedem leitura à ingestão e à revisão. As visões usam `security_invoker`. Os RPCs privilegiados fixam `search_path` vazio. Apenas o reviewer recebe execução do novo RPC de sucessão.
- Cadastro, persistência e revisão resolvem o pai a partir da extração Bronze e revalidam a autoridade antes do bloqueio por extração. A persistência exige lease e confere as saídas. O replay de revisão exige a requisição original e o vínculo histórico. [Migração 17](../../we-electric-data/supabase/migrations/20261124011051_catalogo_documentary_approval_history.sql)
- O host resolve o descritor pelo catálogo do projeto, extração, nome, versão e hash do mapa. A busca consulta lotes ativos. A inspeção e o replay usam o vínculo do lote e reproduzem o manifesto. [Descritores](../../we-electric-data/src/catalogo/candidates/contract.js) · [Persistência](../../we-electric-data/src/catalogo/candidates/persist.js) · [Busca](../../we-electric-data/src/catalogo/candidateRepository.js) · [Revisão](../../we-electric-data/src/catalogo/candidates/review.js)

**Evidência de execução — NOT VERIFIED nesta revisão.** Não executei migração, consultas ou testes. A confirmação da correção em duas conexões, as impressões digitais do upgrade e os testes com papéis reais dependem dos ensaios de integração.
