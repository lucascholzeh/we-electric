# Revisão funcional da migração 17

**Aprovada no escopo limitado da etapa 17, sem achado funcional bloqueante.** Revisão independente do [contrato](etapa4-aprovacoes-versionadas-contrato.md), da [implementação](etapa4-aprovacoes-versionadas-implementacao.md), dos caminhos Node alterados e do verificador SQL. A revisão de segurança permanece no [parecer próprio](etapa4-aprovacoes-versionadas-seguranca.md).

Executei `node node_modules/vitest/vitest.mjs run src/catalogo/candidates/documentaryVersions.test.js src/catalogo/candidates/search.test.js scripts/catalogo-local.test.js`: **3 arquivos, 68 testes aprovados**. O autor também informou 184 testes aprovados em oito arquivos; essa execução ampliada não foi repetida nesta revisão.

| Critério | Evidência examinada |
| --- | --- |
| Duas interpretações conhecidas da mesma extração | A fixture isolada conserva origem, extração, hashes e resultado canônico; os descritores 1/2 produzem `ALPHA`/`BETA` e chaves de lote distintas. O catálogo da fixture não entra no catálogo operacional. |
| Ponta ativa e tarefa histórica | Trabalho novo usa a ponta; replay resolve primeiro a chave do payload e depois a aprovação vinculada ao lote. Sem lote persistido, a tarefa antiga falha antes de persistir. |
| Inspeção e revisão históricas | Inspeção reproduz o lote antigo e informa SHA e `superseded: true`. Nova revisão histórica falha; replay exato passa e volta a verificar a autoridade atual. |
| Busca durante correção pendente | A consulta SQL exige vínculo ativo para as duas políticas documentais. O ensaio SQL confirma zero lotes ativos antes de normalizar a correção. O teste Node também exclui resultado histórico retornado pelo repositório. O `LEFT JOIN` preserva as políticas legadas. |
| Seletores e CLI | Seleção depende de extração, nome, versão e hash conhecidos; descritor desconhecido falha inclusive na inspeção histórica. Testes exercitam preparação com token, registro, sucessão com reviewer, busca/cursor e rejeição de argumentos abertos. |

Conferi os três mapas canônicos contra as constantes aprovadas: Pulse `e4b8fdbc…52ec1aa9`, Fastback `9d0dbd94…8eebfc43` e Fox `32e8f1e8…2f304ec4`, todos iguais. As constantes Fiat também coincidem com as reservas das migrações 15/16.

Inspecionei, sem executar novamente o banco, [o verificador](../../we-electric-data/scripts/verify-catalogo-documentary.mjs) e a [evidência persistida](../../.catalogo-local/vw-silver/verification-1795483231850.json): **9 gates aprovados**, instalação vazia e upgrade da 16, três raízes preservadas com metadados, impressões digitais das tabelas originais, disputa de predecessor, revisão/normalização concorrentes, rejeição de snapshot `REPEATABLE READ`, replay histórico, compensação e rollback tardio. O SHA atual da migração 17 coincide com o registrado: `567560cf547b446ef4b2e68fc043b06be051c547c1f2d2ab9c0b46abf3471ea8`.

O verificador usa a principal como entrada somente de leitura e compara seu snapshot ao final; a evidência registra 16 migrações na principal, `forbiddenCalls: 0`, dois candidatos e uma revisão novos apenas na cópia, zero veículos e zero observações novos. Esta revisão não executou SQL, aquisição paga ou fluxo completo.

Limite da prova: o teste Node de duas versões isola a autoridade Bronze e o adaptador com mocks; o ensaio com papéis reais cobre o protocolo SQL em bancos descartáveis. As revisões SQL da cópia não são novos mapas operacionais aprovados.
