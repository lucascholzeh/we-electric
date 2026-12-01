# Fabricante PDF → silver — revisão de segurança

Revisão independente de17/11/2026 conforme `.claude/skills/security/SKILL.md`,
skills Supabase e Supabase Postgres Best Practices. **PASS** no escopo de
segurança, fechado em18/11/2026 após conferir o verificador SQL descartável,
o gate completo root e o último delta. Sem achado CRITICAL/HIGH aberto neste
incremento. O status não autoriza aplicar a migration ou propostas no principal;
o gate operacional root também depende das demais revisões.

Escopo: contrato `etapa4-fabricante-silver-contrato.md`, descritor Chevrolet,
`extraction/manufacturerPdf.js`, `candidates/{contract,persist,review,runtime}.js`,
repositórios usados, gerador, migration11
`20261117184719_catalogo_manufacturer_pdf.sql` e verificador correspondente.
Não foram alterados arquivos de produto, executados comandos de banco/Storage,
coleta, parser, migration ou o verificador compartilhado por esta revisão.
Autorização presencial relatada pelo usuário foi aceita conforme registro
existente, sem reabertura de prova ou pesquisa jurídica.

## Controles inspecionados

| Fronteira / vetor | Controle conferido | Resultado estático |
|---|---|---|
| Cliente troca adapter/layout/fonte para chamar handler menos restritivo | Host escolhe fabricante após cadeia/hash; SQL despacha por dados reais, adapter e policy, valida `manufacturer/chevrolet`, IDs pelas linhas e SHA aprovado | Falha fechada; não depende apenas da policy enviada |
| Saída/candidato/descritor adulterado | SHA canônico do descritor, páginas/itens/transforms, result, envelope e bytes; SQL fixa hashes de descriptor/report/output/candidatos e exige payloads canônicos | Apenas dois candidatos exatos, 60/59campos, identidade pendente |
| Localizador fabricado ou duplicado fisicamente | Host resolve índices exatos e deduplica paths na ordem inicial para fabricante; helper SQL `silver_manufacturer_proof` faz o mesmo e exige locator JSON exato no filho | Sem prova de página inteira, URL ou caminho arbitrário |
| SECURITY DEFINER expõe escrita ou depende de search_path | Entradas exigem membership de `session_user`, limites e timeout; helpers/entradas usam `search_path=''`, objetos qualificados, sem SQL dinâmico de request | Nenhuma superfície nova pública |
| Ingest/reviewer chama helper ou grava observação/identidade diretamente | Helpers novos têm EXECUTE revogado de PUBLIC, anon, authenticated, service_role, API, publisher, ingest e reviewer; dispatch atual é substituído explicitamente | Sem cadeia nova de wrappers ou grants de DML |
| Fonte/termos revogados entre check e apply | Fonte original e lineage de evidências são rechecados e bloqueados por autorização; termos devem coincidir; XLSX local em quarentena é excluído | Host preflight não substitui a validação transacional |
| Lease expira/cancela durante espera ou lote parcial | Guard de lease antes/depois do advisory lock e ao final; fonte bloqueada; uma transação pelo repositório; lock10s e statement1ms–60s | Rollback integral e recovery por chave preparados |
| Revisão concorrente, head stale ou identidade remapeada | Chave de review antes do head, lock do candidato, subjects ordenados, snapshots, identidade resolvida imutável, predecessor/contexto exatos | Idempotência e correção explícita; duplicata de aprovação rejeitada |
| Promoção de torque condicional/texto ou unidade inventada | Mapa fechado `promotion=numeric`, campo/variante exatos, parsed sem diagnóstico, confirmed decimal positivo, contexto/qualifiers iguais ao descritor | AT/MT e textos ficam defer/reject; cv/kgfm não viram kW/Nm |
| Ano do título ou fabricação vira identidade canônica | Capturas do candidato verificadas; modelYear/market exigem complemento externo autorizado e associação à variante/motor/transmissão no host | Dado real permanece sem veículo/observação enquanto faltarem provas |
| Correção numérica usa valor citado sem contexto técnico | Host exige campo, unidade, motor/transmissão e qualifiers aplicáveis no trecho externo; SQL exige evidência externa válida, predecessor, mesmo domínio/contexto | Correção não muda unidade nem libera campo proibido |
| Instalação depende de UUID do principal ou muda histórico | SQL sem UUID literal, mapa normativo/hash aprovado; gerador escreve somente target11 vazio ou idêntico e rejeita conteúdo divergente | Dez migrations antigas apenas lidas; sem dados instalados |

Nenhuma tabela ou política RLS pública nova é criada. A migration estende CHECKs
privados e funções existentes; o verificador deve confirmar grants efetivos,
RLS com grants temporários e RESET ROLE. SQL valida shape, cadeia e referências;
a leitura técnica dos bytes fica no host e a decisão semântica continua com o
reviewer. Não se atribui ao SQL verificação autônoma de significado de PDF.

## Evidência independente e último delta

- Focais offline: `manufacturerPdf.test.js`, `candidates.test.js`,
  `numeric.test.js`, `runtime.test.js`: **115PASS/4arquivos** em17/11/2026,
  15:59:57 local. Não acessam o banco compartilhado.
- Probe de mapa SQL: JSON embutido igual ao descritor normativo completo mais
  hashes dos candidatos; hashes de report/output presentes; **23domínios**,
  60/59campos, sem UUID literal nem rename de wrappers: **PASS**. SHA canônico
  do descritor `ededb7313f999916ee77f8347c991f7bd7230e5cb4a64457df7c63206160c7e6`.
- Durante a revisão foi observado um risco no vínculo entre rótulo de identidade
  e valor. O delta recebido passou a vincular o valor ao rótulo correspondente.
  Probe DI do host atual: controle coerente aceito; valor solicitado citado em
  outro atributo enquanto ano-modelo/mercado rotulados divergem foi rejeitado com
  `IDENTITY_EVIDENCE_REQUIRED`. Sem escrita ou acesso externo. Não permanece
  achado HIGH aberto desse cenário.
- Último delta inspecionado inclui deduplicação física de referências no host e
  helper SQL privado, e exigência de contexto técnico externo para correção.
  A evidência anterior ao delta não substitui o verificador final.

## Fechamento delimitado de18/11/2026

Conferência somente de arquivos e evidências locais, sem executar novamente full,
verificador SQL, banco, Storage, rede, parser ou aquisição; nenhum arquivo de
produto foi alterado. A revisão independente anterior e seus probes permanecem
como evidência, com a pendência de execução encerrada pelos relatórios abaixo.

- `.catalogo-local/manufacturer-silver/verification.json`: `passed=true`,
  `verifiedAt=2026-11-17T19:06:08.095Z`, **12gates PASS**. Os SHA-256 atuais das
  **11migrations** coincidem, na ordem dos arquivos, com `migrationHashes`.
  As dez anteriores permanecem idênticas à prova; SQL11
  `20261117184719_catalogo_manufacturer_pdf.sql` tem SHA-256
  `2662cfc5fe96ae31d96b33c9b86d3f51b0497aec2316d0208564ac79fe51cc82`.
- O verificador inspecionado testa negação efetiva de EXECUTE dos seis helpers
  para anon/authenticated/service_role/API/publisher/ingest/reviewer; DML direto,
  RESET ROLE e RLS mesmo após grants temporários. Testa rejeição de fonte revogada
  e termos alterados após o preflight, com contagens preservadas; rollback após
  falha na segunda observação; concorrência/idempotência; correção com predecessor
  e o mesmo `context_id`. A migration revalida e bloqueia as fontes da lineage na
  transação, e o repositório inclui evidências e apply na mesma transação.
  A execução SQL foi feita pelo root, não repetida por este parecer.
- A prova registra `principalPreserved=true`,
  `disposableDatabasesRemoved=true`, dois candidatos60/59campos,
  45campos numéricos e uma correção exclusivamente sintéticos, zero observações
  reais e zero paidCalls/downloads/parserCalls. O relatório só é escrito após o
  `finally` remover os bancos descartáveis e conferir novamente o snapshot.
- `.claude/observability/state/last-validation.json`: full `status=pass` em
  `2026-11-17T19:07:48.122Z`: coletor1004PASS/8skip, backend81PASS,
  frontend56PASS/build e Harness243PASS; syntax/lint/secrets aprovados e auditoria
  do coletor sem vulnerabilidades. Os avisos de auditoria legados de backend e
  frontend continuam fora deste incremento; não se declara ausência global de
  vulnerabilidades.
- Delta final conferido no conteúdo atual: host e helper SQL deduplicam caminhos
  físicos preservando a primeira ocorrência; ano-modelo e mercado externos são
  vinculados a seus rótulos e à identidade técnica; correção externa no host exige
  campo/unidade/motor/transmissão e qualifiers aplicáveis. SQL exige evidência
  externa autorizada e predecessor do mesmo sujeito, domínio e contexto exato.
  Sem ampliação de grants, tabelas públicas, downloader ou chamada paga.

Checkpoint SHA-256 dos arquivos atuais relevantes ao delta:

| Arquivo | SHA-256 |
|---|---|
| `candidates/persist.js` | `2b273db645de6dfcd6d506acaacf1cc72fd1d26ee1e2bb4e88e613e1186f5e6c` |
| `candidates/review.js` | `d711124246ee7fd0a51e1f28f889c06a9512df4f42b2138db8f2016e03eb51f5` |
| `scripts/build-catalogo-manufacturer-migration.mjs` | `93922ef318be0586ed1385a27397cdf092910ecd2b8be3bdb9043e24cac1d3d8` |
| `scripts/verify-catalogo-manufacturer-pdf.mjs` | `6bb14c92845e35bf3da60ef95589b1e1879a7ce07892b48a1ce3a273e38d79b8` |
| `.catalogo-local/manufacturer-silver/verification.json` | `bfaf5fe36cc71c182202be83d24966853e69eb9b4f9784e3fef6a3110824f005` |
| `.claude/observability/state/last-validation.json` | `2b4c199f67f7175d733ec67ef34a35a5b878cecd7f0cc9c25acec11b3f51d053` |

Os caminhos de código da tabela são relativos a `we-electric-data/`. Os dois
relatórios não contêm hashes históricos do JavaScript: estes hashes são um
checkpoint desta conferência, não prova criptográfica retroativa do host usado
em17/11. Os arquivos do escopo têm mtime anterior às duas execuções e o conteúdo
do delta foi inspecionado diretamente; mtime isoladamente não comprova identidade
de bytes. O descritor mantém o SHA canônico aprovado registrado acima.

## Limites preservados

O verificador usa nomes descartáveis validados e acesso local fixo15422/15421.
Não há novo downloader, chamada paga ou carga de `.env` legado neste incremento.

Baseline a preservar:10migrations instaladas,22artefatos/objetos,
5.215candidatos, zero veículos/observações/gold; Firecrawl1reconciliado/999restantes.
O verificador não promove dados reais:45campos numéricos e correção somente em
fixture sintética descartável. Staging/defer no principal depende do gate root.
Qualidade semântica integral, física dos valores e evidência nova de identidade
não são cobertas por este parecer de segurança.
