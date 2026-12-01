# Revisão funcional independente — fabricante silver

Data: 17/11/2026; fechamento funcional em 18/11/2026. **PASS final da revisão
funcional delimitada, com Harness full e proof específico conferidos.** Nenhum finding
CRITICAL/IMPORTANT identificado. Esta revisão não autoriza isoladamente aplicar
a migration nem propostas no principal.

## Escopo e limites

Revisados contrato fechado, descritor aprovado, adaptador
`extraction/manufacturerPdf.js`, `candidates/{contract,persist,review,runtime}.js`,
testes focais, fixture offline, gerador da migration,
`20261117184719_catalogo_manufacturer_pdf.sql` e verificador específico. Referência
normativa: `etapa4-fabricante-silver-contrato.md`. A autorização relatada pelo
usuário foi tratada como operacional, sem reabrir confirmação ou licenciamento.

Não repetidos aquisição, parser, pesquisa de valores ou revisão integral de
rotas antigas. Sem conexão DB, alteração de código, aquisição ou escrita
operacional pelo reviewer. A revisão de segurança e a análise especializada de
qualidade dos dados são entregas paralelas distintas.

## Conclusão funcional

O adaptador executa as regras lexicais sobre o texto e só então compara o
resultado ao esperado. Aprovação do descritor, hashes de resultado/páginas e
transforms das âncoras precedem a construção dos dois blocos. Campos ausentes ou
alterados rejeitam o layout inteiro. São preservados 60/59 campos, 532 itens de
cobertura, 22/23 campos numéricos promovíveis e os demais campos defer/reject.
Os torques AT/MT diesel continuam presentes e não promovíveis. Não há inferência
de ano-modelo/mercado, conversão cv/kgfm ou uso da bateria de 12 V como tração.

A seleção do adaptador ocorre após validação de original/filho/bytes/envelope,
com vínculo aos IDs e hashes do descritor. O request não escolhe módulo nem
fornece mapa de promoção. Payloads preservam as identidades antigas, e a
política fabricante não é oferecida ao INMETRO/XLSX nem o inverso. A migration
altera os dispatchers existentes sem cadeia adicional de renomes/wrappers.

O caminho de revisão distingue check read-only de apply explícito, mantém
contextos/qualificadores exatos, exige evidências para atributos não nulos e
separa identidade externa do contexto técnico imutável. Rejeita estados não
confirmed, valores zero/negativos/expoentes, unidades trocadas, torque diesel e
ações não habilitadas. Correção exige predecessor e contexto exatos, evidência
externa e motivo; aprovação duplicada exige correção explícita.

No SQL, retorno idempotente por reviewKey/request ocorre antes da verificação de
stale-head. Novas decisões bloqueiam candidato, identidades e fontes; persistência
revalida lease após espera de lock e antes do retorno. Mesma chave de lote exige
igualdade integral dos bytes canônicos, relatório e candidatos. O fluxo é
transacional e não cria veículo/observação quando a decisão é defer/reject.

Proposta defer com `fields=[]` continua sendo uma decisão de candidato sem
decisões de campo, compatível com o contrato existente. Aprovações vazias são
rejeitadas. O máximo novo é 64 decisões; chaves duplicadas, extras e campos de
outra variante não passam validação. As propostas reais previstas cobrem todos
os 60/59 campos.

## Evidências executadas pelo reviewer

Dentro de `we-electric-data`:

```text
node node_modules/vitest/vitest.mjs run src/catalogo/extraction/manufacturerPdf.test.js src/catalogo/candidates/candidates.test.js src/catalogo/candidates/numeric.test.js src/catalogo/candidates/runtime.test.js
Test Files  4 passed (4)
Tests       117 passed (117)
Start at    16:07:01
```

Também executei assertions independentes com injeção de repository/Storage
inteiramente locais: defer vazio, check sem chamada de escrita, apply explícito,
stale-head, replay idêntico antes de stale-head, replay com conteúdo alterado,
approve/correct vazios, ação `resolve_conflict` e 65 decisões. Resultado:
`PASS independent DI`. A escrita desse cenário foi somente um contador mock em
memória; nenhum banco foi usado.

## Proof do verificador conferido

Li `.catalogo-local/manufacturer-silver/verification.json`, PASS registrado em
`2026-11-17T19:06:08.095Z`, com 12 gates. Não executei novamente o verificador.
Conferi por cálculo local os 11 hashes de migrations contra o relatório e o
SHA canônico do descritor:

- Descritor: `ededb7313f999916ee77f8347c991f7bd7230e5cb4a64457df7c63206160c7e6`.
- Migration 11: `2662cfc5fe96ae31d96b33c9b86d3f51b0497aec2316d0208564ac79fe51cc82`.

O proof registra instalação vazia de 11 migrations, upgrade das dez anteriores,
preservação/replay INMETRO/XLSX, concorrência/idempotência, rollback de lote e
promoção, lease/cancelamento/timeout, negativos host+SQL, defer read-only/apply,
45 promoções sintéticas, correção e permissões efetivas/RLS. O baseline principal
tem dez migrations, 22 artefatos, 5.215 candidatos, zero veículos/observações/gold.
O relatório atesta principal preservado e limpeza dos bancos descartáveis.

Esta conferência valida a coerência do proof e dos arquivos presentes, não é
uma repetição independente das transações SQL. Os veículos/observações sintéticos
do verificador não são dados reais nem evidência externa para promover os dois
candidatos reais.

## Observação não bloqueante

**NICE_TO_HAVE — `we-electric-data/src/catalogo/runtime.js:14` e
`scripts/catalogo-local.mjs:209`: códigos novos fora da whitelist de diagnóstico.**
Uma aprovação duplicada reconhecida pelo host como `SILVER_DUPLICATE_APPROVAL`
chega ao catch da CLI como `ACQUISITION_FAILED`; erros específicos
`MANUFACTURER_*` no worker viram `CANDIDATE_FAILED`. O bloqueio permanece correto
e nenhuma mensagem sensível é exposta, mas o operador perde a causa específica.
Sugestão opcional: incluir somente os novos códigos estáticos aprovados em
`SAFE_CODES`, com teste do diagnóstico da CLI. Isso não bloqueia o incremento.

## Adendo de fechamento funcional — 18/11/2026

**PASS final funcional, sem finding CRITICAL/IMPORTANT.** A pendência funcional
do Harness full está encerrada pela leitura de
`.claude/observability/state/last-validation.json`: nível `full`, status `pass`,
registrado em `2026-11-17T19:07:48.122Z`. O resultado contém 1.004 testes passados
e oito skipped no coletor, 81 no backend, 56 no frontend e 243 no Harness;
lint e build aplicáveis passaram. Os warnings de audit do backend e frontend
permanecem registrados nesse resultado; este parecer funcional não os reclassifica
nem substitui o parecer de segurança.

Neste fechamento, recalculei localmente os hashes dos arquivos atuais das 11
migrations: todos coincidem, na mesma ordem, com `migrationHashes` do proof
`2026-11-17T19:06:08.095Z`. A migration
`20261117184719_catalogo_manufacturer_pdf.sql` continua com SHA-256
`2662cfc5fe96ae31d96b33c9b86d3f51b0497aec2316d0208564ac79fe51cc82`.
O SHA canônico do descritor atual permanece
`ededb7313f999916ee77f8347c991f7bd7230e5cb4a64457df7c63206160c7e6`, igual à
constante do contrato. O proof permanece PASS com 12 gates,
`principalPreserved=true` e `disposableDatabasesRemoved=true`.

Esta etapa foi documental e de conferência local de hashes: não repeti os 117
testes focais, o Harness full nem as transações SQL do verificador; não conectei
ao banco nem alterei schema, staging, produto, descritor ou autorização de fonte.
O baseline de dez migrations, 22 artefatos, 5.215 candidatos e zero
veículos/observações/gold é a última evidência registrada no proof, não uma nova
leitura do principal em 18/11.

O NICE_TO_HAVE de whitelist de diagnóstico acima permanece aberto e não
bloqueante, sem correção solicitada. Não há pendência adicional deste reviewer
funcional. O gate integrado do root reúne este PASS com os pareceres distintos
de segurança e qualidade dos dados. Qualquer aplicação posterior no principal
exige esse gate e conferência de baseline/resultado próprios; este documento
não declara novos candidatos ou reviews no principal antes dessa operação.
