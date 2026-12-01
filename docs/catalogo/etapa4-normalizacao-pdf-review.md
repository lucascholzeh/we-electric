# Etapa 4 — revisão funcional do host numérico PDF

2026-11-12T13:14:29Z. **PASS no escopo host delimitado; nenhum finding CRITICAL/IMPORTANT identificado.** Não representa aprovação da migration, segurança SQL, execução descartável final ou Harness full. O endurecimento SQL para membros de origem nulos/omitidos ainda estava em andamento nesta revisão.

Revisão independente conforme `pr-review` e `testing`, contra [contrato fechado](etapa4-normalizacao-pdf-contrato.md) e [baseline silver](etapa4-silver.md). Lidos diretamente: `candidates/{contract,review,persist,runtime}.js`, `silverReviewRepository.js`, `src/catalogo/runtime.js`, `scripts/catalogo-local.mjs`, `numeric.test.js` e testes baselines relevantes. Não houve alteração de implementação, execução SQL, parser, build, rede ou escrita em banco.

Verificados na leitura e nos testes focais: registro fechado de 10+19 campos/unidades/domínios; schema antigo com 32 campos e nova política com 33; despacho explícito de política/layout; staging preservando identidade e verificação do descritor; contexto desconhecido sem inferência; evidência G/D da própria linha; separação dos equivalentes comuns/FLEX e combustível null; zero lexical permitido nas emissões e positividade nas demais famílias; rejeição de marcadores/negativos/lexicais inválidos; comparação filtrando domínio e mantendo contextos incompletos separados. Correção usa a igualdade do contexto com qualificadores internos existentes; a validação transacional de supersedes/conflitos pertence ao gate SQL separado. A CLI preserva `policyVersion` informado e a inspeção explicita layout e políticas disponíveis.

Execução independente em `we-electric-data`, início 10:13:39 America/Sao_Paulo, duração 895 ms: **5 arquivos / 93 testes PASS**.

```text
node node_modules/vitest/vitest.mjs run src/catalogo/candidates/numeric.test.js src/catalogo/candidates/candidates.test.js src/catalogo/candidates/runtime.test.js scripts/catalogo-local.test.js scripts/catalogo-proposal.test.js
```

Snapshot revisado (SHA-256):

| Arquivo | SHA-256 |
|---|---|
| `candidates/contract.js` | `b97d1ce35b75bb35080ae7663724791abc82efa3fce41deb710941e928dde4a8` |
| `candidates/review.js` | `98828d53abca59b6027f5555ab7812e0e649160096d3d9f4c63dec285547e7f5` |
| `candidates/persist.js` | `313589adff0e407552e9dc9eae368b0deffaabe079f5b81f36ee5719918392fb` |
| `candidates/runtime.js` | `ee8b02cce034c8041ec022236fe5ef7870a38e4b4d2369bf2a1aaa3bde215313` |
| `silverReviewRepository.js` | `d03891ee846805fb9e066200c8de23edc52d1cdc33e0aeb65334b5940c63fd88` |
| `src/catalogo/runtime.js` | `0278c410921c0cff526b15e6cb889de9a1d74bd8329cc1a73919d43273a5e916` |
| `scripts/catalogo-local.mjs` | `d9b6043e2a561d18e372d2f09ff8aeefbba097420e5c7091ede12f21337f03be` |
| `candidates/numeric.test.js` | `f3c428913b79c7bc3d87ce9506ae57e21a472b832e8fd6c18109f4ca99b95432` |

Replays históricos SQL com mesmos IDs, 448/968 candidatos reais, instalação vazia/upgrade, atomicidade e permissões: **NOT VERIFIED por este revisor**; exigem as provas descartáveis finais do implementador e a revisão de segurança SQL. O principal e a promoção de dados reais não foram operados por este review.

## Rechecagem focal — guard de escrita da migration

2026-11-12T15:58:24Z. **PASS independente do delta LOW**, sem findings. Escopo exclusivo: import e escrita final de `scripts/build-catalogo-numeric-migration.mjs`, helper `scripts/catalogo-numeric-migration-file.mjs` e seus testes. Não houve nova revisão do host ou SQL, geração de migration, acesso a banco ou execução full.

O helper usa `open(file, 'r+')`, exigindo arquivo já existente; compara os bytes antes de escrever; preenche somente conteúdo vazio; conteúdo idêntico retorna sem escrita; conteúdo divergente não vazio lança `NUMERIC_MIGRATION_IMMUTABLE` antes da escrita. O handle fecha em `finally`, inclusive no retorno antecipado ou erro. Os testes exercitam I/O real e verificam os bytes UTF-8 e a preservação de bytes/mtime nos dois caminhos sem escrita.

Execução independente, início 12:58:13 America/Sao_Paulo, duração 220 ms: **1 arquivo / 3 testes PASS**.

```text
node node_modules/vitest/vitest.mjs run scripts/catalogo-numeric-migration-file.test.js
```

| Arquivo | SHA-256 |
|---|---|
| `scripts/build-catalogo-numeric-migration.mjs` | `6a50d4cde0333dc36b98faebe9d85df0247168b359e2009ebc387f7f03dea801` |
| `scripts/catalogo-numeric-migration-file.mjs` | `094b10523955eb074243979f49249bc5d76d2e0acb4c9f41c402aff4dba83374` |
| `scripts/catalogo-numeric-migration-file.test.js` | `26784fb9b87747db08012cff1166cdf5ac044c968534640e0dfa29b4f4180af6` |

Este PASS não substitui a prova descartável final nem o Harness full do coordenador.

## Rechecagem focal final — fixtures do verificador

2026-11-12T16:02:37Z. **PASS independente, sem findings**, restrito aos três ajustes de fixture em `scripts/verify-catalogo-numeric-pdf.mjs` e à leitura do relatório final. A aprovação anterior do host e do guard de arquivo permanece delimitada aos respectivos snapshots. Não houve execução SQL/full nem alteração de código nesta rechecagem.

A proposta G/D válida é preparada antes de adulterar o combustível; os `pendingEvidence` obtidos são fornecidos à aplicação SQL adulterada, que deve falhar por contexto incompatível. O teste compara antes/depois as cinco contagens de evidências, reviews, review-fields, observações e contextos. Os eventos sintéticos agora conservam `source.value=null` quando o estado não é `parsed`, e guardam `requestValue` antes de `alterSource`; assim, os casos de membros nulos/omitidos chegam ao SQL com request serializável e testam a rejeição pretendida.

Relatório lido diretamente: `.catalogo-local/numeric-pdf/verification.json`, **PASS em 2026-11-12T16:01:28.933Z, sete grupos**, 448/968 candidatos reais, 29 campos com identidade sintética, principal preservado e bancos temporários removidos. A emissão do relatório ocorre somente após os asserts de snapshot/hashes e o teardown concluírem. O hash da sexta migration no relatório coincide com o arquivo atual: `24ed3a48e2a21ff2a3f5c4ecd03a8e6c396ccf069df186872df97f071aeb4985`. SHA-256 do verificador revisado: `97a3b13b53ff9a1a11b85c782578064740e7bd888bbd20b3de13cff2fd96875b`.

Esta leitura valida a evidência apresentada pelo executor; não declara execução independente do verificador ou do Harness full por este revisor. Operação da sexta migration no principal continua sendo uma etapa separada do coordenador.
