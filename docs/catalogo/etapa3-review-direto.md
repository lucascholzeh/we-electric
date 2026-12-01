# Etapa 3 — revisão independente do gate direto

Data: 2026-11-03. **Reviewer: APPROVE. Tester: PASS no escopo executado.**
Zero findings CRITICAL ou IMPORTANT no fluxo direto revisado.

O plano oficial permite suspender o conector pago quando saldo/recarga não são
verificáveis e continuar aquisição direta. Este parecer cobre R05/R07 no fluxo
direto e a suspensão segura prevista em R06. Não declara R06 integralmente
concluído, nem aprova a ativação paga ou os blocos B/C de persistência e
coordenação Firecrawl. Esses blocos permanecem pendentes separadamente.

## Escopo e controles conferidos

Leitura integral de `we-electric-data/src/catalogo/runtime.js`,
`acquisition/acquire.js`, `acquisition/http.js`, `artifactRepository.js`,
`operations.js`, `privateStorage.js`, `sources.json`,
`we-electric-data/scripts/catalogo-local.mjs`, `we-electric-data/src/config.js`
e `we-electric-data/src/localSafety.js`; testes integrais de runtime, acquire
e HTTP, mais testes unitários operacionais. O catálogo ainda está não rastreado
no Git; portanto, a revisão examinou esses arquivos atuais completos, além do
estado/diff do workspace, sem alegar revisão de todas as mudanças dos três apps.

| Critério | Evidência de código e comportamento |
|---|---|
| R05 — identidade e retomada | `acquisition/acquire.js:51`: identidade de run/tarefa/fonte/URL/contexto; trava em `:61`; intenção durável antes do upload em `:93`; original recuperado do Storage e SHA/tamanho conferidos antes de completar em `:95`. Casos cobrem SQL falhando após upload, origem offline/alterada, corrupção e falha antes do upload. |
| R05 — fila e falhas | `operations.js:51`: claim com lease/token e retomada de tentativa gratuita; `:85`: conclusão exige token e prazo vigentes, registra diagnóstico e limita tentativas. `runtime.js:91` confere payload/contexto contra o inventário; `:95` revalida destino e autorização. |
| Autorização de retenção | `runtime.js:55` consulta autorização persistida; descoberta não a cria. `artifactRepository.js:38` revalida tarefa/run e usa lock privado de fonte; HTTP ocorre fora da transação e upload/finalização sob autorização novamente verificada. A correção de fontes já aprovada não foi reaberta. |
| R07 — destino e limites | `acquisition/http.js:41` exige HTTPS/host/caminho permitidos; `:80` recusa DNS não público; socket usa IP validado e verifica conexão em `:160`; redirects revalidados em `:197`; limites máximos 50 MiB/120 s em `:5`. Testes cobrem rebinding, endereços privados, escapes, redirecionamentos, stream/DNS pendentes e limite exato/excedido. |
| R06 — suspensão | `runtime.js:136` declara `paidConnectorEnabled: false`; runtime/CLI não importam transporte Firecrawl. `config.js:89` bloqueia opções pagas em modo local; inventário registra saldo/recarga não verificados e zero orçamento efetivo. `operations.js:62` exclui tarefas com reserva e `:100` bloqueia conclusão incerta sem reconciliação. Não houve chamada paga. |
| Ambiente | `catalogo-local.mjs:42` escolhe local antes de config e rejeita modos/URLs remotos; `:52` fixa papel ingest. Chave de Storage vem somente do arquivo local ignorado. Storage privado, upload sem upsert e recuperação com hash; testes usam DI sem carregar `.env` legado. |

## Execução e limites das evidências

Execução própria deste reviewer/tester, no diretório `we-electric-data`:

```text
node node_modules/vitest/vitest.mjs run src/catalogo/runtime.test.js src/catalogo/operations.test.js src/catalogo/acquisition/acquire.test.js src/catalogo/acquisition/http.test.js
Test Files  4 passed (4)
Tests       179 passed | 8 skipped (187)
Start at    15:37:51
Duration    1000ms
```

Os oito skips são PostgreSQL opt-in; não equivalem a integração executada por
este reviewer. Nenhum teste novo foi necessário; nenhum código foi alterado.

Evidência complementar do coordenador, comunicada nesta revisão: integração
real `node scripts/verify-catalogo-acquisition.mjs` em 2026-11-03, exit 0,
**27/27 PASS**, Storage privado e papéis SQL restritos; cleanup completo,
histórico principal preservado apenas com foundation, zero aquisições externas
e zero chamadas pagas. A execução não foi duplicada pelo reviewer.

Full anterior preservado em `retomada.md`: **PASS**,
`2026-11-02T13:46:27.757Z`, backend 81, frontend 56, coletor 416 PASS/8 SKIPPED,
Harness 243, scanner/sintaxe/lint/build PASS. É evidência anterior consultada,
não nova execução independente; segundo o coordenador, não houve alteração de
código desde esse full. A auditoria mantém as ressalvas de dependências já
documentadas em `etapa3-dependencias.md`.

**Findings:** nenhum bloqueante no escopo. Checklist de corretude, arquitetura,
qualidade, compatibilidade, manutenção e cobertura relevante conferido. Sem
finding de desempenho concreto nas consultas/locks examinados.

**Fora deste parecer:** ativação/fluxo pago B/C, parsing de arquivos externos,
etapas 4–9, coleta do piloto, promoção de migrations e produção. UI e serviços
remotos não foram exercitados nesta revisão. O avanço pelo caminho direto exige
manter a suspensão paga e registrar essas pendências sem marcar R06 como
aprovação incondicional.
