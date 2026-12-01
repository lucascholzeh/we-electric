# Aprovações documentais versionadas

A migração 17 mantém a aprovação original de cada extração em `catalogo_ops.documentary_manifests`. A tabela `documentary_approvals` registra a raiz e as correções, com SHA do manifesto, predecessor, sequência, referência, login e data. A tabela `documentary_batch_approvals` associa cada lote à interpretação que produziu seus candidatos. Na instalação, o banco confere a identidade, o relatório, a saída e os candidatos em ordem antes de vincular os lotes existentes. [Migração 17](../../we-electric-data/supabase/migrations/20261124011051_catalogo_documentary_approval_history.sql)

O reviewer registra a raiz com `register_documentary_manifest` e corrige com `supersede_documentary_manifest`, informando o SHA esperado da ponta. As operações documentais de escrita exigem transações `READ COMMITTED`. Após validar a autoridade Bronze, elas serializam as decisões por extração e consultam novamente a ponta. Uma tarefa pode repetir um lote histórico com lease vigente. A revisão histórica pode repetir uma decisão já registrada com a mesma requisição. Uma reversão requer nova aprovação compensatória, com identidade própria. [Contrato](etapa4-aprovacoes-versionadas-contrato.md)

A ingestão e a revisão consultam a ponta em `documentary_active_manifests` e a aprovação vinculada ao lote em `documentary_batch_manifests`. O ensaio reproduz a instalação vazia e restaura o estado da 16 em um banco descartável. As correções SQL do ensaio usam descritores exclusivos da cópia. A verificação compara as impressões digitais das tabelas originais e testa concorrência, isolamento, permissões, lease, replays e rollback. [Verificador](../../we-electric-data/scripts/verify-catalogo-documentary.mjs)

## Evidência de integração

Ensaio executado pelo coordenador em 24/11/2026T01:20:56.310Z: **PASS, nove
gates**, banco vazio17 e cópia da16. Prova privada
`.catalogo-local/vw-silver/verification-1795483231850.json`; nenhuma chamada
externa, nenhum veículo ou observação novo. Dois candidatos e uma revisão novos
existiram somente nos bancos descartáveis, removidos ao final. Impressões
digitais do principal e dos arquivos de migrations preservadas.

Revisões [funcional](etapa4-aprovacoes-versionadas-review.md) e
[segurança](etapa4-aprovacoes-versionadas-seguranca.md) aprovadas. O primeiro
full aprovou1.442 testes do coletor, mas falhou por importação não utilizada no
verificador; removida sem mudança de comportamento. O novo full passou em
24/11/2026T01:25:24.350Z:1.442/8skip coletor,81 backend,56 frontend+build,
243 Harness. Os avisos genéricos do full não substituem o ensaio SQL acima;
os incrementos anteriores de parser/container não foram repetidos.

Migration17 aplicada somente no principal local. Conferência somente leitura
`.catalogo-local/approval17-principal-verification.json`:17migrations,
três raízes com metadados idênticos/três vínculos/três ativas; hashes de44tabelas
anteriores preservados, assim como os papéis. Nenhum registro técnico novo ou
crédito gasto. SHA SQL `567560cf547b446ef4b2e68fc043b06be051c547c1f2d2ab9c0b46abf3471ea8`.
