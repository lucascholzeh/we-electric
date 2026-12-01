# Medição do Harness e retomada econômica

Medição inicial dos logs até a validação de 23/11/2026 às16:53:36UTC, anterior ao fechamento VW nativo. As somas abaixo são dessa consulta; execuções posteriores acrescentam registros. Não houve alteração de políticas, hooks ou ferramentas.

| Período | Validações registradas | Duração somada dos comandos |
|---|---:|---:|
| Outubro | 31 | 17,56 minutos |
| Novembro até a consulta | 32 | 29,02 minutos |
| Dia 23/11 | 3 | 2min37s |

Fonte: `.claude/observability/logs/validations-2026-{10,11}.jsonl`, campos `level`, `durationMs` e `checks[].ms`. Execuções interrompidas sem registro não entram nessa soma. Em novembro, 26 foram `full` e seis `quick`. Os testes do próprio Harness somaram 115,25 segundos em novembro; no último `full`, 2,92 segundos.

O validador usa processos locais de lint, testes, build, auditoria npm e varredura de segredos. Não chama modelos. A skill Orchestrator orienta trabalho de agentes: essa coordenação consome contexto/modelo, mas os logs consultados não contêm contagem de tokens. Não é possível atribuir um percentual da cota nem converter tempo de testes em créditos do modelo.

Há desperdício comprovável na seleção de arquivos: sem argumentos explícitos, o `quick` considera todas as mudanças acumuladas. O último selecionou 330 arquivos dos três aplicativos e executou 1.315 testes do coletor. Isso repete verificações encerradas quando o incremento é pequeno.

O runner já aceita arquivos explícitos. Usar essa opção nas verificações pontuais, por exemplo:

```text
node .claude/tools/validate.mjs --level quick we-electric-data/src/catalogo/extraction/vwPdf.js we-electric-data/src/catalogo/extraction/vwPdf.test.js
```

O exemplo só deve ser executado quando esses arquivos existirem e forem o incremento em análise. `full` continua obrigatório no fechamento dos incrementos de risco alto e na entrega; uma verificação focal não o substitui.

Rotina de execução: reaproveitar contratos, fontes e gates fechados; passar aos agentes apenas o delta e caminhos necessários; inspecionar mapas grandes por scripts e divergências; evitar reimprimir relatórios; executar tarefas dependentes em sequência e testes completos depois da integração. Registrar sempre o ponto real de retomada. Não repetir uma suíte sem mudança, falha ou preocupação concreta que justifique.

Para retomadas, `.catalogo-local/validation-delta.mjs` compara hashes com o
checkpoint do último full e lista apenas arquivos alterados, ausentes e novos
no escopo do catálogo. É uma ajuda de leitura, não aprovação de testes; sinaliza
também arquivos que já haviam mudado após o gate. Não altera o Harness.

No fechamento Gold, o verificador imprimia também a matriz integral de32provas:
o executor estimou22.098tokens de saída original, que foi truncada. A saída foi
reduzida a resultado, contagens e caminho da evidência; detalhes continuam no
JSON privado. Essa medida reduz contexto desnecessário sem retirar testes.
O número é o tamanho estimado da saída, não uma medição de tokens faturados.

Etapa6: a leitura HTTP repetia a conferência das mesmas evidências por campo.
JIT ligado/desligado manteve três leituras Gold perto de9s, sem justificar
alteração global. A migration19 passou a materializar autorizações distintas
somente dentro do statement, sem cache entre requisições. O ensaio equivalente
de39requisições caiu de324.145ms para12.966ms; máximo13.853ms→677ms. Valores,
revogação e permissões foram conferidos novamente. Provas privadas em
`api-access/verification-2026-11-25T12-33-02-597Z-becde790.json` e
`api-access/verification-2026-11-25T17-34-34-853Z-c6e17084.json`.

Com os dados disponíveis, a recomendação é manter o validador e reduzir a repetição de leitura, planejamento e delegação. O peso exato dessas atividades em tokens permanece sem telemetria.

Falha de coordenação identificada nesta retomada: uma correção foi enviada por `send_message` a um agente com estado `completed`. Essa ferramenta entrega a mensagem, mas não inicia novo trabalho. Houve espera sem implementação ativa. Para corrigir trabalho de um agente concluído, usar `followup_task`; conferir estado antes de aguardar e não repetir consultas de espera quando todos os responsáveis estiverem inativos. Isso foi observado no ajuste de cancelamento legado da busca documental, não em uma execução do Harness.

O fechamento da consulta também expôs um teste redundante: duas variantes Fiat repetiam1.050 vezes a mesma rejeição global por hash, ultrapassando5s sob concorrência. O teste agora exercita48 mutações das seis coordenadas nos extremos de cada página; os175brancos e a validação positiva integral continuam conferidos. Não foi aumentado timeout nem reduzida proteção de produção. A revisão independente aprovou a alteração; o full posterior passou1.430 testes do coletor. Também foram removidos12 casos novos duplicados, preservando os32 casos mais completos de ciclo de vida. Esses são ganhos concretos de processo/testes, não uma estimativa de tokens faturados.
