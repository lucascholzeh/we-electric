# Etapa 4 — contrato mínimo de persistência da extração

Estado: implementação local e validação SQL/Storage concluídas em 2026-11-05; evidências e extensão pontual do finalizador em [etapa4-persistencia.md](etapa4-persistencia.md). Base: plano oficial, `operations.js`, `artifactRepository.js`, `privateStorage.js`, `runtime.js`, `localRoles.js` e as quatro migrations instaladas, preservadas. O gate técnico da extração PDF isolada foi aprovado antes da implementação. A revisão independente e o Harness full desta entrega são registrados separadamente pelo coordenador.

## Decisão e limite

Persistir JSON validado como `bronze.artifacts.kind='extraction'`, filho direto do original armazenado. **Nenhuma migration é necessária:** já existem `parent_id`, artefatos append-only, caminho de Storage único e fila com tentativas/leases. Não usar `bronze.acquisitions` nem `acquisition_intents`: descrevem aquisição, não transformação. Não editar migrations instaladas.

A garantia é reprocessar sem novo download/chamada paga e sem duplicar resultado. Reexecutar o parser após crash é permitido. Não criar ledger de intents, cópia de JSON no SQL, fila nova ou atomicidade distribuída. Firecrawl permanece desativado. Silver/gold e interpretação semântica ficam fora desta operação.

## Identidade, bytes e procedência

- Entrada: UUID de um artefato `original`, seu SHA-256 registrado e bytes obtidos exclusivamente do Storage privado, conferidos pelo hash. Não aceitar URL ou caminho livre como substituto da entrada.
- Descritor do extrator: identificador e versão explícitos, versão do contrato de saída/validador, imagem imutável e hash dos insumos do builder, além de todas as opções que afetam a saída. Imagem sozinha não identifica o comportamento. O host seleciona um descritor aprovado; a task não pode escolher imagem/comando arbitrários.
- `extractionKey = SHA256(serializaçãoCanônica({contractVersion, originalArtifactId, inputSha256, extractorDescriptor, options}))`. Serialização canônica: ordenar recursivamente chaves de objetos por ordem de unidades UTF-16, preservar arrays, aceitar somente valores JSON finitos, aplicar `JSON.stringify` sem indentação e codificar UTF-8 sem BOM/newline. Usar a mesma regra para o envelope. Chave independe de run, task, tentativa, relógio e hash da saída.
- Caminho único: `extractions/<originalArtifactId>/<extractionKey>.json`, bucket `catalogo-artifacts`. Não incluir hash da saída no caminho: uma divergência para a mesma identidade deve falhar, não criar outro resultado.
- O host valida a saída não confiável do container antes de persistir. Grava um envelope JSON determinístico com identidade da entrada, descritor/opções e resultado validado. Proibir timestamps/UUIDs aleatórios, caminhos locais e outros valores voláteis nesse envelope. Preservar a ordem significativa de arrays; definir ordenação estável onde ela não é significativa. Revalidar limite de bytes UTF-8 e hash após serialização; teto máximo 50 MiB, respeitando limite menor do runner.
- Artefato filho: `parent_id=original.id`, mesma `source_id`, `kind='extraction'`, `media_type='application/json'`, hash/tamanho dos bytes finais, caminho acima; `run_id` da execução que primeiro registrar o resultado. `acquired_at` representa o registro do derivado. URL, edição e datas documentais vêm do pai, sem transformá-las em data de extração. Termos preservados e procedência nunca promovida acima da do original; ser derivado não o torna publicação oficial.
- Run/operação `extract`, task com payload estrito contendo entrada, descritor, opções e `extractionKey`; chave da task igual à chave de extração. A unicidade global vem de `storage_path`, pois a unicidade de tasks é apenas por run. Reuso em outro run conserva o artefato e seu run produtor; o payload imutável da task consumidora permite resolver o mesmo resultado. Nova versão/opção gera nova chave e novo filho, preservando o anterior.

## Protocolo e retomada

1. Criar/enfileirar trabalho de extração com as operações existentes. Validar a operação do run antes de reivindicar tarefa; não executar nem consumir tasks de aquisição por engano. Validar run/tarefa não cancelados novamente após claim.
2. Obter lock consultivo por `extractionKey` em conexão PostgreSQL direta e dedicada, abrangendo consulta, leitura, parser, upload e registro. Revalidar lease depois da espera pelo lock. Não manter transação SQL aberta durante o parser.
3. Em transação de autorização, bloquear task, tentativa e run; exigir operação `extract`, associação correta, status `running`, tentativa corrente, token coincidente, prazo ainda válido e run não cancelado. Conferir payload contra a identidade calculada e o original imutável. Usar `catalogo_ops.lock_acquisition_source(source_id, usage_terms)` existente para conferir e bloquear autorização; seu nome não obriga criar uma aquisição. Não solicitar UPDATE em `bronze.sources` nem lock de linha no artefato append-only.
4. Se o filho já existir no caminho esperado, conferir pai/fonte/tipo/metadados imutáveis e ler bytes privados por hash. Validar envelope e identidade. Reusar sem parser somente após essa conferência. Não comparar o run produtor/timestamp existente ao novo consumidor, nem substituí-los. Caso contrário, obter original pelo Storage sob autorização; concluir a transação e executar parser isolado sem rede ou credenciais.
5. Validar saída no host. Abrir nova transação com as mesmas guardas de task/tentativa/run/fonte. Revalidar depois de qualquer espera. Manter o lock da fonte durante upload e registro: revogação/alteração de termos serializa com essa transação. Termos atuais devem coincidir com os preservados no original; divergência bloqueia para revisão, sem autoautorizar ou atualizar termos.
6. Chamar `putImmutable` com bytes/hash/caminho determinísticos. Em conflito, a implementação existente lê e compara bytes; hash diferente, acesso negado ou indisponibilidade são erro, nunca autorização para sobrescrever. Inserir filho somente após upload verificado. Se houver conflito SQL de caminho, reler e conferir identidade/metadados; não tratar qualquer conflito como sucesso. Revalidar prazo/token/status imediatamente antes do commit; expiração faz rollback SQL. Nenhuma atualização do original.
7. Concluir task com `finishTask` existente, em transação separada. Falha entre commit do artefato e conclusão deixa resultado recuperável; próxima tentativa valida/reusa o filho e conclui. Não finalizar tarefa com token antigo. Falhas usam códigos limitados e diagnóstico sem documento/credenciais.

| Ponto da interrupção | Retomada permitida |
|---|---|
| Antes de resultado/upload | Ler original armazenado e executar parser novamente. |
| Upload concluído, sem filho SQL | Reexecutar parser; `putImmutable` confere/reusa bytes, depois registrar filho. |
| Filho SQL concluído, task ainda running | Conferir Storage/envelope, reusar filho, concluir sob nova lease. |
| Filho existe, objeto ausente/corrompido/inacessível | Falhar explicitamente; não afirmar reuso, baixar original remoto ou reparar silenciosamente. |
| Mesmo key produz bytes diferentes | Falhar por não determinismo; não sobrescrever nem criar segundo caminho. |

Lease de até 300 s e limites atuais do runner são mantidos. Excesso de prazo deve falhar e ser retomável; não adicionar heartbeat nesta entrega. Retentativas continuam limitadas pela fila. Esgotamento fica visível; um novo run explícito pode reutilizar o resultado global. Cancelamento/revogação bloqueiam novos efeitos; objetos já gravados sem linha permanecem privados e imutáveis.

## Permissões e arquivos da próxima implementação

DB exclusivamente `15422` via login `catalogo_ingest_local`/role `catalogo_ingest`; reviewer mantém autorização de fontes. Storage exclusivamente loopback `15421`, privado, com credencial local restrita ao processo host existente; parser não recebe credenciais. Sem concessões novas, SQL como postgres no runtime ou fallback de configuração legado.

| Arquivo | Mudança delimitada |
|---|---|
| `we-electric-data/src/catalogo/extraction/persist.js` + `.test.js` (novos) | Envelope/chave determinísticos, validação, fluxo de leitura/extração/reuso/persistência; runner injetado com contrato aprovado no gate. |
| `we-electric-data/src/catalogo/extractionRepository.js` + `.test.js` (novos) | Lock por chave, guardas de lease/autorização, consulta e inserção do filho; sem reutilizar métodos exclusivos de aquisição. |
| `we-electric-data/src/catalogo/runtime.js` e `runtime.test.js` | Enfileirar e executar extrações por run/operação, descritor permitido e diagnósticos. Preservar aquisição. |
| `we-electric-data/scripts/catalogo-local.mjs` e teste dedicado `catalogo-local.test.js` (novo) | Comandos locais para enfileirar entrada explícita e consumir run de extração; mesmos guards de configuração e login. |
| `we-electric-data/scripts/verify-catalogo-extraction.mjs` (novo) | Integração real com roles dedicadas, Storage e falhas injetadas. |

Interface mínima proposta: `catalogo-local.mjs extract-enqueue <originalArtifactId> <runKey>` seleciona o descritor aprovado no host e enfileira; `catalogo-local.mjs extract <runId> [limit]` consome; `status <runId>` permanece válido. Não expor imagem, comando ou caminho de arquivo como argumentos livres.

`operations.js`, `artifactRepository.js`, `privateStorage.js`, `localRoles.js` e migrations podem permanecer inalterados. Se a integração revelar necessidade de mudança, justificar pontualmente antes de ampliar esse contrato. Não editar o parser em desenvolvimento como parte deste trabalho.

## Aceite verificável

1. Mesmos original/descritor/opções em duas execuções isoladas geram bytes/hash/chave idênticos; variar versão, opções ou original altera chave. Ordem de propriedades de entrada não altera chave. Valores voláteis são rejeitados ou excluídos da serialização aprovada.
2. Persistência real cria exatamente um filho com hash/bytes conferidos e pai correto. Repetição no mesmo run, em outro run e dois workers concorrentes mantém um artefato/objeto; reuso finalizado não chama parser nem HTTP externo.
3. Interromper antes do upload, após upload e após commit SQL: retomar até task concluída, sem download remoto, cobrança, duplicata ou modificação do original. Após upload sem linha, permitir reparse e comprovar comparação dos bytes.
4. Simular saída divergente para a mesma chave e objeto de hash incorreto: falhar sem overwrite/novo filho. Falta/permissão/indisponibilidade do Storage nunca vira fallback remoto nem falso sucesso.
5. Lease expirada, token substituído, tentativa alheia, task/run divergentes, operação errada e cancelamento são rejeitados; testar também expiração durante espera do lock/upload e antes de finalizar. Um worker antigo não registra filho nem conclui task.
6. Fonte sem retenção, termos vazios/alterados ou revogada entre leitura e persistência bloqueiam. Concorrência reviewer revogando durante upload respeita o lock; ingest não consegue autorizar fonte. Confirmar resultado com login dedicado, não superusuário.
7. JSON inválido, hash de entrada errado, descritor não aprovado e saída acima do limite não produzem filho. Usuários anon/authenticated/API não leem bronze/objetos privados; SQL/Storage remotos são rejeitados antes de conexão.
8. Depois dos testes unitários e da integração local, executar Harness full e revisão independente conforme plano oficial. Usar os originais reais já preservados de 2026 (`0d320780-3ac9-46ab-baef-617c6197b267`) e 2013 (`7c14530c-a8e0-459e-8b0f-6a0769c6423f`), do run de aquisição `9fad97e5-88ac-4c52-ba3c-10061d189704`, sem repetir aquisição.

Pendente somente do gate do parser: API exata de invocação/validação, contrato do resultado e evidência de determinismo com versões/imagem/insumos reais. Este documento não declara esses requisitos satisfeitos. Se a saída não for determinística, corrigir o contrato do extrator antes de implementar esta persistência; não adicionar armazenamento intermediário preventivamente.
