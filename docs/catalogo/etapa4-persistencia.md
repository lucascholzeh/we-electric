# Etapa 4 — persistência da extração PDF

Implementação local validada em 2026-11-05, após o gate do PDF textual isolado. Esta entrega materializa o [contrato de persistência](etapa4-persistencia-contrato.md): envelope JSON determinístico no Storage privado e artefato `extraction` append-only, filho direto do original. A revisão independente e o Harness full são registrados separadamente pelo coordenador. Não representa conclusão de toda a etapa 4: interpretação de tabelas, normalização e revisão semântica permanecem posteriores.

## Comportamento implementado

`extraction/persist.js` calcula identidade e chave por JSON canônico (chaves UTF-16 ordenadas recursivamente, arrays preservados, somente valores JSON finitos), valida o descritor aprovado no host e a saída não confiável do runner, e serializa os bytes finais sem valores voláteis. A identidade contém original, SHA-256 de entrada, versões do extrator/contrato/validador, imagem imutável, hash dos insumos do builder, opções e limites. A task não seleciona imagem, comando ou arquivo livre. O caminho é `extractions/<originalArtifactId>/<extractionKey>.json` e não depende de execução, tentativa ou hash da saída.

`extractionRepository.js` usa conexão direta com login `catalogo_ingest_local` e role `catalogo_ingest` em `127.0.0.1:15422`. Um advisory lock por chave abrange consulta, parser, upload e registro, com transações curtas antes/depois do parser. As guardas verificam task/tentativa/run/token/prazo/payload e bloqueiam a autorização da fonte com a função existente; revalidam após esperas e imediatamente antes do commit. O original não recebe lock de atualização. `lock_timeout=10s` limita esperas de advisory, task, tentativa, run e fonte; o timeout de sessão é removido ao devolver a conexão. Falha na limpeza descarta a conexão para fechar os locks de sessão.

O upload usa `putImmutable` existente, com bytes/hash/caminho fixos. Upload sem filho SQL pode ser retomado; divergência para a mesma identidade falha. Filho existente só é reutilizado após conferir metadados e os bytes privados, validar resultado/envelope e reconstruir os mesmos bytes canônicos. Falta, corrupção, negativa de acesso ou indisponibilidade não acionam reparo, parser ou download. O `run_id` produtor e os metadados documentais/procedência permanecem os do registro original/primeiro filho.

Há uma extensão pontual além dos arquivos previstos: `operations.finishTask` aceita `requiredRunOperation: 'extract'`. Na mesma transação/conexão já usada para finalizar task/tentativa, verifica operação e bloqueia o run com `FOR SHARE`, rejeitando cancelamento, com `SET LOCAL lock_timeout='10s'`. Isso evita o esgotamento do pool de quatro conexões causado por uma transação externa segurando uma conexão enquanto `finishTask` aguardava outra. A aquisição usa o caminho padrão existente. O registro do artefato e a conclusão da task continuam em transações separadas, permitindo recuperação após commit do filho sem conclusão da tarefa.

As quatro migrations e suas permissões instaladas permanecem inalteradas. Não foram criados ledger, fila, heartbeat, aquisições artificiais, cópia JSON no SQL ou caminhos alternativos de configuração. Firecrawl continua desativado.

## Validação

No diretório `we-electric-data`:

```powershell
node node_modules/vitest/vitest.mjs run src/catalogo/extraction/persist.test.js src/catalogo/extractionRepository.test.js src/catalogo/runtime.test.js src/catalogo/operations.test.js scripts/catalogo-local.test.js
node node_modules/eslint/bin/eslint.js src/catalogo/extraction/persist.js src/catalogo/extraction/persist.test.js src/catalogo/extractionRepository.js src/catalogo/extractionRepository.test.js src/catalogo/operations.js src/catalogo/operations.test.js src/catalogo/runtime.js src/catalogo/runtime.test.js scripts/catalogo-local.mjs scripts/catalogo-local.test.js scripts/verify-catalogo-extraction.mjs
node scripts/verify-catalogo-extraction.mjs
```

Unitários: **126 PASS, 8 SKIP opt-in**, cinco arquivos. Lint dos onze arquivos: **PASS**. Oito testes antigos de banco do arquivo `operations.test.js` permanecem opt-in; o verificador novo executou SQL e Storage reais separadamente.

O verificador concluiu **15 cenários PASS**, com evidência em `.catalogo-local/evidence/etapa4-persistencia.json` (`2026-11-05T12:24:47.230Z`). Usa banco descartável em 15422, logins dedicados reais e Storage privado em 15421. Apenas o SQL de fixture omite a criação inicial de roles, reutilizando as roles instaladas; os arquivos de migrations não são modificados. O administrador local serve para criar/apagar o banco descartável e injetar falhas/locks; a persistência e as autorizações de fontes usam os logins ingest/reviewer. Snapshots de roles, memberships e histórico das quatro migrations foram comparados ao final sem diferenças. Banco de fixture e todos os objetos de Storage rastreados foram removidos; nenhum documento real foi apagado.

Os cenários cobrem:

- Duas runs concorrentes para a mesma identidade, um runner/filho, e reuso offline em outra run preservando o produtor; quatro finalizações simultâneas com pool máximo quatro.
- Upload sem filho SQL, recuperação imutável e recusa de saída divergente para a mesma chave; filho existente com objeto ausente/corrompido e respostas 403/503 injetadas na fronteira HTTP do Storage.
- Revogação e alteração de termos durante o parser, sem upload; revogação durante o upload observada esperando no lock SQL da fonte, concluindo depois do commit autorizado e bloqueando novos efeitos.
- Expiração durante espera real do advisory lock, durante upload, retomada sob nova lease e rejeição do token antigo; cancelamento e associações/payload/operação incorretos antes de acessar Storage.
- Cancelamento do run entre commit do filho e conclusão da task, seguido de reuso em outra run; esperas reais de advisory/task/fonte/run limitadas a aproximadamente dez segundos, sem conexões presas.

O cache aprovado do PDF 2013 foi revalidado por SHA-256/tamanho de entrada, SHA-256/tamanho de saída, schema e imagem/build do gate. Onze chamadas ao runner de fixture usaram essa saída aprovada. Nenhum PDF foi reprocessado por Docker durante essa suíte; nenhuma chamada externa/paga foi feita.

## Prova pelo CLI real

Antes do ensaio, consulta somente leitura confirmou **zero filhos e zero runs de extração** para o original 2013. Foram usados os comandos reais, com descritor padrão do host:

```powershell
node scripts/catalogo-local.mjs extract-enqueue 7c14530c-a8e0-459e-8b0f-6a0769c6423f etapa4-persistencia-2013-primeiro
node scripts/catalogo-local.mjs extract 7c53c10b-59c0-4619-bae6-7ca903e0cbe7 1
node scripts/catalogo-local.mjs extract-enqueue 7c14530c-a8e0-459e-8b0f-6a0769c6423f etapa4-persistencia-2013-reuso
node scripts/catalogo-local.mjs extract ea5379db-0704-41cb-8f69-dbc0bea192d1 1
```

A primeira tentativa falhou dentro do sandbox com `PARSER_PROCESS_FAILED`, antes de produzir filho; o histórico foi preservado. A execução autorizada fora do sandbox retomou a mesma task após a espera de 60 s da fila e terminou na tentativa 2. Uma consulta antecipada durante essa espera retornou `processed: 0`. Houve **um parse isolado padrão efetivo**; o segundo run terminou com `reused: true`, sem novo parse ou artefato. Evidência SQL/Storage: `.catalogo-local/evidence/etapa4-persistencia-cli.json`.

| Campo | Resultado |
|---|---|
| Original | `7c14530c-a8e0-459e-8b0f-6a0769c6423f` |
| SHA-256 / tamanho do original | `40e6bae5e3ef1b26b67e9c5d8c26afad526104602739769a78aa1bec15411620` / 805.329 bytes |
| Extraction key | `52567bf3da1a1ec67f6ab72700f9d3aaa8bd2ee19acd389ef53ffa103b0192c2` |
| Filho único | `0e1a609c-6443-420a-9e67-f9845a3c4247` |
| SHA-256 / tamanho do envelope | `9635b6626ef1112352c2719bf59554354e34584ef9b80251cfa4321e48336833` / 4.025.186 bytes |
| Run produtor | `7c53c10b-59c0-4619-bae6-7ca903e0cbe7` |
| Run consumidor/reuso | `ea5379db-0704-41cb-8f69-dbc0bea192d1` |

O envelope privado foi lido novamente, conferido por hash/tamanho/schema e reconstruído canonicamente. Seu `result` é canonicamente igual ao resultado bruto aprovado do gate PDF; a ordenação de chaves do envelope é própria do contrato determinístico. O original mantém hash/tamanho e o filho mantém sua procedência `documented`, herdada do pai, sem promoção. Ambas as tasks estão `succeeded`. O status agregado das runs permanece `pending`, conforme o comportamento existente da fila; esta entrega não acrescenta um redutor de status de runs.

Atualização posterior, em 2026-11-05: o [status operacional por leitura](etapa4-status-execucoes.md) passou a derivar `run.status` das tasks no mesmo snapshot SQL e a expor a coluna persistida como `run.administrativeStatus`. Ambas as runs deste ensaio agora retornam `status: succeeded` e `administrativeStatus: pending`. O `pending` descrito no parágrafo anterior registra a resposta histórica do CLI no ensaio original; nenhum registro de run/task/attempt, `finished_at` ou artefato foi alterado por essa correção de leitura.

Não houve novo download, aquisição paga, acesso remoto ou alteração de produção. O ensaio usa somente o original 2013 já preservado; o PDF 2026 não foi reparsado.

Harness full do coordenador **PASS** `2026-11-05T12:30:28.186Z`: coletor586
PASS/8 SKIPPED, backend81/frontend56/Harness243; lint/build/scanner136 arquivos
PASS e audit produção coletor zero. Os avisos preexistentes backend7/frontend8
continuam. A integração local/CLI acima complementa os NOT VERIFIED genéricos
do Harness, sem afirmar validação de produção ou da etapa 4 inteira.
