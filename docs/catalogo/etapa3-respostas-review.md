# Etapa 3 — bloco B: revisão funcional independente

Revisão local em 2026-11-16, delimitada ao contrato
[etapa3-respostas.md](./etapa3-respostas.md). Não aprova o bloco B inteiro.

## Finding corrigido e revalidado

- **P2 — paridade do status com o bloco A (fechado).** O wrapper admitia
  `100..199` e `300..399`, embora A rejeite ambas as faixas. A correção em
  `we-electric-data/src/catalogo/acquisition/response.js:75–76` limita a entrada
  a `200..299` ou `400..599`; os oito testes de limite abaixo passaram e
  comprovam recusa antes do lock. O achado tratava de captura impossível na
  interface contratada, sem chamada externa ou gasto pago.

## Evidência já obtida

- `node node_modules/vitest/vitest.mjs run src/catalogo/acquisition/response.test.js src/catalogo/acquisition/responseCodec.test.js`
  — **52/52 PASS**, 2 suítes (10:27 local).
- `node node_modules/vitest/vitest.mjs run src/catalogo/acquisition/acquire.test.js`
  — **27/27 PASS**, 1 suíte (10:29 local).
- Após a correção, `node node_modules/vitest/vitest.mjs run src/catalogo/acquisition/response.test.js -t 'rejects HTTP|complete capture HTTP boundary'`
  — **8/8 PASS**, demais 38 casos deliberadamente ignorados (10:32 local).
  Recusa `100/199/300/399`; aceita `200/299/400/599`.
- O delta adjacente em `persist.js` antecipa a integridade dos bytes fornecidos
  à preparação. Probe local independente chamou o helper com Buffer de hash
  divergente e confirmou `INVALID_RESPONSE` com **zero acessos ao repository**.
- Inspeção de `response.js`, `responseCodec.js`, `persist.js`, `acquire.js` e
  `artifactRepository.js`: cópia dos bytes/metadados antes do primeiro await;
  intent durável antes de upload; revalidação na segunda transação; fallback
  HTTP restrito ao original; recovery sem objeto preserva o intent; replay
  exige completed e paridade do artefato/aquisição no repository; integridade
  precede UTF-8 estrito/JSON; detecção literal de segredo precede lock/escrita,
  com diagnósticos constantes. Nenhum outro finding funcional no limite lido.

Hashes SHA-256 após o recheck do delta:

| Arquivo | SHA-256 |
| --- | --- |
| `acquisition/response.js` | `2b140f95a78908091a07b6d4d47bf6cf2229a160727217b9b9a413905ea9ec2b` |
| `acquisition/persist.js` | `afd287810bf3a172144619023fae427208c19f4a0e4755ca966a91a12329b45d` |
| `artifactRepository.js` | `90ee7714d42054ada683d9c74f43b8e267fca9018e3ba0341db84d308b058a91` |

## Adendo: leitura da evidência integrada do autor

Sem reexecutar SQL/Storage, esta revisão leu
`.catalogo-local/firecrawl-responses/verification.json` e o respectivo
`we-electric-data/scripts/verify-catalogo-responses.mjs`. O report registra
**PASS, 38 checks**, em `2026-11-16T13:32:25.728Z`, para banco descartável vazio
e upgrade de sete migrations, com Storage privado local real. A migration B
registrada é `20261116131915_catalogo_firecrawl_responses.sql`, SHA-256
`260a51790b7a603d39bb9628132b367c82d5aaf23fc109d9ddfdabead964eb07`.

A leitura do verifier confirma o alcance dos checks reportados:

- papéis restritos reais, grants e RLS da autorização sob grants temporários
  amplos de INSERT/UPDATE/DELETE ao ingest; imutabilidade e revogação monotônica;
- inserções SQL diretas inválidas de contexto, versão, endpoint, status e
  colunas/FKs; tentativa de concluir response com artefato original;
- duas persistências concorrentes da mesma reserva reutilizam um único intent;
  aquisições concorrentes com alvos em ambos os lados do UUID do fornecedor;
- UPDATE de termos/retenção das duas fontes e revogação do grant sofrem
  `lock_timeout` durante upload/finalização; após o commit, a mudança é aplicada
  e recovery/replay recusam acesso. Isso prova esses interleavings observados,
  sem representar uma exploração exaustiva de escalonamentos concorrentes;
- recovery após falha SQL com lease expirado/reserva uncertain sem novo attempt,
  objeto ausente mantido prepared, objeto corrompido recusado e tarefa cancelada;
- cleanup de bancos, papéis e 29 caminhos sintéticos de Storage. O script compara
  histórico principal, linhas das fontes, contagens de artifacts/intents/snapshots
  e hashes das sete migrations anteriores; o report registra
  `principalUnchanged=true`, cleanup completo e zero chamadas pagas/provider.

Essas são evidências executadas pelo autor e inspecionadas aqui por leitura,
sem uma segunda execução independente desta revisão. O Harness full e a
conclusão SQL/security continuam sob coordenação do root.

Revisão documental do último delta de fixture: em
`scripts/verify-catalogo-acquisition.mjs:64–69`, `resetBudget` usa agora
`DELETE FROM catalogo_ops.credit_reservations`, em lugar de TRUNCATE. A leitura
confirma que `fixture` conecta ao banco descartável criado pelo script; não há
CASCADE nem remoção de intents para contornar a nova FK. A mudança respeita a
FK e restaura o reset dos cenários que não possuem intents response. **Aceito,
sem finding.** O autor informou 27 checks reais PASS com cleanup; esta revisão
não repetiu essa execução. Nenhum arquivo de produto B foi alterado nesse delta.

## Limite da conclusão

Os testes acima usam doubles locais e não provam grants/RLS, triggers,
upgrade, concorrência real, locks de revogação, estados/lease/reserva reais ou
Storage real por execução independente. Não foram executados rede, provider,
leitura de credenciais, DB ou Harness full nesta revisão. A integração
SQL/Storage foi inspecionada documentalmente no adendo; revisão SQL/security e
Harness final são gates separados coordenados pelo root. A revisão funcional
do host está fechada sem findings pendentes neste limite verificado; isso não
substitui os demais gates.
