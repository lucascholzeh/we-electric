# Etapa 4 — revisão funcional do depósito XLSX local

12/11/2026. **PASS delimitado do host, sem findings CRITICAL/IMPORTANT.**
Não é aprovação do gate integrado, da etapa4 integral ou do piloto.

Revisão independente conforme `pr-review` e `orchestrator`, contra o contrato
`etapa4-proximo-bloco.md` e a retomada vigente. Código lido diretamente: os
arquivos deste incremento não oferecem delta em `git diff`. Nenhum código de
produto foi alterado por esta revisão.

Escopo: `localWorkbookDeposit{,.test}.js`, `localWorkbookRepository.js`,
`candidates/{contract,persist,review,runtime}.js`, `candidateRepository.js`,
`silverReviewRepository.js`, `runtime.js`, `operations{,.test}.js`,
`scripts/catalogo-local.mjs`, seu teste e o descritor
`fixtures/inmetro-local-workbooks.json`. Leitura contextual dos contratos,
Storage e adaptador existente; nenhuma reauditoria dos seis incrementos SQL/PDF.

Evidência conferida:

- Descritor canônico pinado em `41691310f29c077821b7fab0000c429ca95223a36e086b3994086979523357ea`,
  layout existente e imagem histórica `sha256:607456dc091ea0757713821dedd57d8787a8067c3f4f502a279679a67bf1b9ce`.
  Os quatro hashes XLSX, manifests, hashes brutos e hashes de saída coincidem com
  `raw-review/manifest.json` e `inmetro-candidates-review.json` históricos;
  contagens pinadas 952/1193/893/761, total3.799.
- CLI aceita seletor SHA-256 e caminhos vêm do descritor host. Leitura local
  limitada, hash/tamanho exatos, recusa traversal/URL/junction e UTF-8 fatal no
  bruto. Validação do resultado existente reutiliza o adaptador lexical aprovado.
- Depósito recebido com manifesto derivado/incompleto e pai oficial null;
  XLSX, bytes JSON históricos e envelope canônico têm caminhos determinísticos
  distintos. Retomada usa objetos imutáveis quando já presentes. Extração,
  staging, inspeção e revisão reconstroem pelo Storage sem ler os inputs locais.
- Despacho XLSX seleciona descritor/layout/manifesto no host, confere os bytes
  e localizadores e conserva a saída pinada dos28 campos, ordem e diagnósticos.
  Não introduz inferência de ano-modelo, identidade ou deduplicação.
- Política XLSX aceita apenas defer/reject, identidade null, até28 campos
  distintos e request≤1MiB. Política incompatível falha no host; evidência com
  ancestral local/incompleto é recusada como complemento de PDF. Mapeamentos
  numéricos existentes permanecem reutilizados.
- `finishTask` admite `acquire` com os mesmos fences transacionais de
  task/attempt/lease/run/cancelamento. Depósito usa `acquire` e a importação do
  bruto usa `extract`; essa separação operacional é a decisão aceita pelo
  coordenador para atualização do texto original do contrato.

Executado em `we-electric-data`, 12/11/2026 às15:18:23 locais:

```text
node node_modules/vitest/vitest.mjs run src/catalogo/localWorkbookDeposit.test.js src/catalogo/operations.test.js scripts/catalogo-local.test.js
Test Files 3 passed; Tests 66 passed | 8 skipped; Duration 486ms
```

Os oito skips são os testes SQL opt-in. Esta revisão não executou escritas DB,
parser, build, rede externa, verificador integrado ou Harness full. Os testes
herméticos não comprovam instalação/upgrade, ACLs SQL, recuperação real do
Storage nem os quatro lotes reais; esses itens dependem da evidência integrada
final e da revisão SQL independente. Principal e migrations instaladas não
foram alterados.

## Recheck funcional C2 — metadados locais

12/11/2026. **PASS do delta host, sem novos findings.** Recheck restrito a
`localWorkbookDeposit.js:138` e `candidates/persist.js:21`, após a correção SQL
C2 revisada separadamente por segurança. A revisão funcional anterior não
comprovava a barreira SQL; seu PASS permanece limitado ao host.

O recebimento agora exige `source_url`, `document_date` e `published_at` null,
com `edition` exatamente igual ao rótulo do manifesto aprovado. O staging
exige as mesmas datas/URL null no filho e edição igual à do recebimento já
validado. Assim, metadados forjados não passam pela reconstrução host; os
campos seguem fora da identidade canônica do veículo.

O teste em memória aceita o registro honesto e recusa URL, edição e data
documental adulteradas. Executado às15:30:37 locais:

```text
node node_modules/vitest/vitest.mjs run src/catalogo/localWorkbookDeposit.test.js -t 'requires the approved local source, honest terms and manifest'
Test Files 1 passed; Tests 1 passed | 13 skipped; Duration 581ms
```

Os13 skips decorrem do filtro deste recheck. Nenhuma repetição de mapa amplo,
SQL, verificador integrado ou full; a conclusão integrada depende das provas
finais coordenadas para a migration corrigida.

## Evidência integrada final recebida

Conferido o arquivo `.catalogo-local/local-workbooks/verification.json`,
`verifiedAt=2026-11-12T18:35:58.497Z`: oito grupos PASS, quatro lotes
952/1193/893/761, total3.799, preservação dos28 campos por candidato em
reconstrução Storage-only. A prova inclui negação do INSERT operacional
forjado com pai local válido, replays das duas políticas PDF, recuperação,
isolamento de revisão e bloqueio de complemento. Registra12 uploads privados,
zero parser/rede externa/pago, `principalUnchanged=true` e `cleanup=true`.
O SHA-256 da migration fonte7 foi recalculado e coincide com a prova:
`47ea34dc56ff1f6699973906ec8374d7e19d3f8293948a6b96443d45e0055f65`.
O coordenador confirma o principal ainda com seis migrations.

Foi lido somente o delta final da fixture `expire` no verificador: ela envelhece
o `started_at` da tentativa em execução e expira a lease para representar uma
interrupção antiga. Não altera a constraint de produção
`finished_at>=started_at`, nem o host revisado. Esse ajuste não demonstrou uma
regressão de produto; também não estabelece a causa da falha temporal isolada
anterior, nem permite inferir offset de relógio. A prova final cobre a retomada
da tentativa antiga simulada; não diagnostica a origem daquele evento.

Nenhum SQL ou full foi executado novamente por este revisor. Mantém-se PASS
funcional delimitado, agora acompanhado da evidência integrada final conferida;
a aprovação global do incremento cabe à consolidação do coordenador com a
revisão SQL e o Harness full.
