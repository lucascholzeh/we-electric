# Etapa 4 — contrato mínimo de status das execuções

Decisão técnica: **agregado calculado na leitura**, sem atualização de runs,
migration, reparo global ou mudança da fila. Escopo: resposta de `status` do CLI.
Este documento fecha o desenho; implementação e testes ainda são necessários.

## Problema e alternativas

`createRun` grava `pending`; enqueue/claim/finish alteram tasks/attempts, sem
manter um agregado em `runs.status`. O CLI atualmente faz duas consultas e expõe
esse `pending` ao lado de tasks concluídas. O plano exige controle operacional e
rastreabilidade, mas não exige materialização desse agregado no banco.

1. **Escolhida: leitura agregada.** Uma instrução SELECT lê run e contagens de
   tasks no mesmo snapshot; o runtime deriva o resultado. Corrige a informação
   operacional inclusive para runs existentes sem modificar histórico ou locks.
2. **Alternativa: agregado persistido.** Exigiria manter toda transição, inclusive
   esgotamento no claim, uncertain/reconciliação e cancelamento. Uma atualização
   ingênua após `FOR SHARE` pode fazer duas conclusões da mesma run disputarem
   upgrade do lock; ordenar run antes de task também conflita com caminhos atuais
   task → attempt → run. É viável com protocolo único e testes concorrentes,
   porém desnecessária para esta lacuna e amplia o gate já aprovado.

## Contrato da resposta

Manter `{ run, tasks }`, com `run = { id, operation, status, administrativeStatus }`.
`run.status` passa a ser o **resultado derivado das tasks atuais**, observadas no
snapshot da consulta; `run.administrativeStatus` reproduz exatamente a coluna
`catalogo_ops.runs.status`. `tasks` mantém a lista `{ status, count }`, ordenada
por status, apenas com contagens positivas; run sem tasks retorna `[]`.

O campo persistido é o estado administrativo registrado, **não** o agregado
atualizado automaticamente. Seu `cancelled` é autoridade explícita e continua
usado pelas barreiras de extração. Os demais valores persistidos permanecem
visíveis, mas não substituem a leitura das tasks. Não renomear coluna nem alterar
`finished_at`; não afirmar que a run foi finalizada fisicamente no banco.

Aplicar a primeira regra correspondente, nesta ordem:

| Condição no snapshot | `run.status` |
|---|---|
| `administrativeStatus = cancelled`, quaisquer tasks ou nenhuma | `cancelled` |
| Alguma task `uncertain` | `uncertain` |
| Alguma task `running` | `running` |
| Alguma task `pending` | `pending` |
| Zero tasks | `pending` |
| Todas as tasks `succeeded` | `succeeded` |
| Todas as tasks `cancelled` | `cancelled` |
| Alguma `succeeded` e alguma `failed`/`cancelled`, todas terminais | `partial` |
| Restante terminal: todas `failed` ou mistura `failed`/`cancelled` | `failed` |

`uncertain` é um valor **da resposta**, sem ampliar o CHECK da coluna de runs.
Indica atenção/reconciliação; não autoriza retry. Contagens preservam os outros
estados quando houver mistura. `partial` exige trabalho encerrado e algum sucesso;
sucesso junto de pending/running ainda representa trabalho pendente/em andamento.
Retry agendado continua `pending`, inclusive após uma tentativa falha. Tentativas
históricas não entram no redutor: falha anterior não rebaixa task hoje succeeded.
Running significa task ainda não encerrada, não comprova worker vivo ou lease
válida; pending não garante elegibilidade imediata. Esta leitura não recupera
leases, não reconcilia reservas e não libera execução paga.

Uma SELECT parametrizada por UUID deve retornar run e contagens, inclusive zero
tasks, sem `FOR UPDATE`/`FOR SHARE`. Derivar em JS apenas desse resultado, sem uma
segunda leitura. UUID inválido ou run inexistente mantém `INVALID_RUN`. Snapshot
é consistente no instante da leitura, não promessa contra enqueue posterior.

## Implementação e aceitação delimitadas

- Alterar `we-electric-data/src/catalogo/runtime.js` e `runtime.test.js`; helper
  puro pequeno é opcional. Não alterar operations, ExtractionRepository ou DDL.
- Testar todas as linhas da tabela, prioridade cancelled/uncertain/running/pending,
  mistura success+cancelled, failed+cancelled, retry futuro e zero tasks.
- Testar stored pending + tasks succeeded → succeeded + administrativeStatus
  pending; stored succeeded + task pending → pending + administrativeStatus
  succeeded; histórico failed + task succeeded não altera sucesso.
- Exigir uma consulta parametrizada, ausência de writes/locks, contagens exatas,
  run inexistente e UUID inválido. Verificar SQL com PostgreSQL local, incluindo
  run sem tasks; um mock isolado não comprova a agregação SQL.
- Rodar CLI `status` somente leitura para `7c53c10b-59c0-4619-bae6-7ca903e0cbe7`
  e `ea5379db-0704-41cb-8f69-dbc0bea192d1`: cada uma deve retornar succeeded,
  administrativeStatus pending e uma task succeeded. A primeira conserva as
  tentativas failed/succeeded; a segunda conserva uma tentativa succeeded.
- Registrar resposta e comparação read-only antes/depois: runs/tasks/attempts e
  filho `0e1a609c-6443-420a-9e67-f9845a3c4247` intactos; nenhum parse/download.
- Fixtures adicionais apenas no mecanismo descartável de testes existente;
  não criar/editar runs reais para fabricar estados. Atualizar a explicação de
  status em `etapa4-persistencia.md`, preservando a evidência histórica original.
- Gate: testes focados, integração local do SELECT, revisão independente e
  Harness full HIGH pelo coordenador; sem repetir ensaio completo de Storage/PDF
  se a revisão confirmar que nenhum caminho de escrita foi alterado.

Base examinada: operations/runtime/ExtractionRepository, migrations foundation,
acquisition_ops/recovery, plano oficial e evidência
`.catalogo-local/evidence/etapa4-persistencia-cli.json` (2026-11-05T12:27:15.999Z).
