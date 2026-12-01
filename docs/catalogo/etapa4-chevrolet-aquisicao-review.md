# Revisão funcional independente — aquisição Chevrolet

Data: 17/11/2026. Resultado pré-operacional: **PASS no escopo funcional delimitado**,
sem findings CRITICAL ou IMPORTANT. Este resultado integra o gate root; não
substitui o `validate --level full`, a revisão de segurança separada nem a
verificação da operação real.

## Escopo efetivamente revisado

- `we-electric-data/src/catalogo/sources.json`: declaração operacional das cinco
  marcas, restrita a `technical_sheet_pdf`/`technical_sheet_html`, preservando
  limites de hosts e a separação entre inventário e autorização no banco.
- `we-electric-data/src/catalogo/runtime.js` e respectivos testes: filtro por
  `retentionAuthorization`, validação de payload/contexto e compatibilidade das
  fontes sem essa declaração.
- `.catalogo-local/manufacturer-first-sheet.mjs`: leitura estática do operador
  para um seed exato, cadastro reviewer, fila ingest, execução pela CLI existente,
  evidências exclusivas e inspeção prevista. Nenhum comando do operador foi
  executado por esta revisão.
- `docs/catalogo/autorizacao-fichas-usuario-20261117.md` e
  `docs/catalogo/etapa4-chevrolet-aquisicao.md`: consistência entre autorização
  relatada pelo usuário, limites operacionais e resultado prometido.

Não foram reabertos licenciamento, confirmação do usuário, rotas antigas nem o
fluxo pago previamente aprovado. O incremento não modifica migrations, downloader,
parser, normalização, silver/gold ou publicação.

## Conclusões funcionais

`discoverSeeds` consulta a autorização existente, filtra os tipos permitidos e
valida todas as URLs restantes antes de criar run/tasks. Quando não sobra ficha
permitida, retorna bloqueio sem criar trabalho. `runNext` reconstrói o contexto a
partir do seed real e confere novamente o escopo antes de chamar aquisição;
um task manual ou contexto forjado não relabela manual/índice como ficha.

Declarações ausentes nas fontes legadas mantêm o contrato anterior. Declarações
presentes e inválidas bloqueiam descoberta/execução. A autorização DB continua
obrigatória e é relida na execução; o inventário não cadastra permissões sozinho.

Payload continua com quatro chaves exatas e contexto com as chaves canônicas.
Run/task e identidade da aquisição preservam as chaves anteriores, sem incorporar
identidade de tentativa. O incremento não altera o tratamento anterior de
cancelamento/replay. O helper usa chave estável, seed único, `maxAttempts=1` para
aquisição e execução CLI com limite 1; arquivos de evidência usam criação exclusiva,
impedindo sobrescrita silenciosa. Repetir uma etapa pode terminar com erro de arquivo
existente; isso é uma proteção do operador de uso único, não uma promessa de replay
com o mesmo retorno.

O owner do helper aparece somente em snapshots de transações `READ ONLY`.
Reviewer faz o cadastro; ingest cria run/task e a CLI executa as fases existentes.
O helper não contém comando pago, migration ou caminho de promoção de veículos.
Os snapshots previstos preservam migrations, estado pago, outras fontes e
candidates/vehicles/observations/gold/revisions/users. A inspeção final exige
parentesco original→extração, hashes, envelope compatível com o descritor aprovado,
seis páginas e incremento exato de dois artefatos/objetos.

`Trailblazer 2013` permanece `documentEditionLabel`; o incremento não gera
`modelYear`, identidade veicular, preços ou evidência de linha comercial atual.

## Verificação executada

Comando, dentro de `we-electric-data`:

```text
node node_modules/vitest/vitest.mjs run src/catalogo/runtime.test.js src/catalogo/sources.test.js
Test Files  2 passed (2)
Tests       103 passed (103)
Start at    11:03:17
```

Cobertura focal inclui fichas PDF/HTML no discovery, exclusão de manuais/índices,
bloqueio no worker, contexto forjado, declaração inválida usando seed permitido,
autorização DB ausente/revogada, chaves estáveis, identidade entre tentativas,
payload com chave extra, diagnósticos e fontes legadas.

**NOT VERIFIED nesta etapa:** estado vivo do banco/Storage, download externo,
bytes do PDF, número real de páginas e execução do parser. Nenhuma conexão DB,
aquisição ou mutação operacional foi feita por este reviewer. A conclusão
pós-operação depende das evidências encaminhadas pelo root.

## Adendo pós-operação — 17/11/2026

Resultado: **PASS da conferência independente das evidências locais**, sem novos
findings bloqueantes. Operação realizada pelo root e registrada em
`.catalogo-local/manufacturer-first-sheet/verification.json`, às
`2026-11-17T14:06:12.070Z`.

Conferi por leitura local e assertions executadas com Node os arquivos
`original.pdf`, `extract-envelope.json` e o proof, sem executar novamente a
aquisição, acessar o banco ou modificar estado operacional:

- Original `16916664-27a9-4229-83f5-f1c7e59caa46`: 66.522 bytes, SHA-256
  `45128932473ebf1f4d8c232426fd0eae01727f3ce4c33ab9b144c3b2522d3a17`.
- Extração `e8c15022-b764-4644-b792-ee7f67f15d8e`: 86.908 bytes, SHA-256
  `99a4a84196f413be1274702c9eb11f5e67970dcbd4f92c14917ea40926f32f00`.
  Parentesco com o original confirmado; envelope reconstruído byte a byte e
  descritor comparado ao aprovado atual. Resultado: seis páginas e 532 itens.
- Fonte Chevrolet `aa09de08-90c7-4607-ae52-800e50f085c8`, com URL exata,
  termos ligados à declaração do usuário e rótulo `Trailblazer 2013` preservados
  no proof dos artefatos.
- Snapshots do proof: artefatos/objetos 20→22; dez migrations idênticas;
  5.215 candidatos preservados; veículos, observações, gold, revisões e usuários
  em zero. Outras fontes e estado pago comparados integralmente e preservados.
  O único crédito anterior continua reconciliado, teto 1.000/restante 999;
  nenhuma chamada paga adicional registrada.

O comando de conferência terminou com `independentOfflineProof: PASS`. O root
também informou o gate full PASS anterior à operação; sua execução não foi
repetida nesta revisão.

Esta conclusão confirma a integridade dos arquivos locais e a consistência dos
snapshots fornecidos pela operação. Não é uma segunda aquisição independente
nem uma nova leitura ao vivo de DB/Storage. O limite funcional permanece
aquisição e extração: não valida valores técnicos, associação dos 532 itens a
campos canônicos, ano-modelo, identidade de versões ou promoção a silver/gold.
