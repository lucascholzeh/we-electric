# Security review — expansão numérica PDF

**Veredito final: PASS do delta de segurança, sem findings pendentes.** Revisão independente em 2026-11-12; único LOW corrigido e aprovado por outro revisor. Evidência final SQL conferida abaixo. Este parecer integra o gate HIGH do coordenador.

Superfície: contrato fechado `inmetro-numeric-pdf-v1`, staging dos dois layouts, preparação/check/apply no host, consultas do repositório, CLI, nova migration `20261112124853_catalogo_numeric_pdf.sql`, gerador e verificador descartável. Base: contrato de normalização e skills `security`, `orchestrator`, `supabase` e `supabase-postgres-best-practices`. A revisão original não alterou código; o follow-up autorizado do helper está discriminado abaixo. Sem execução de exploit, rede, leitura de `.env` ou escrita em banco por este revisor.

## Finding

| Severidade | Classe | Arquivo:linha | Vetor e efeito | Recomendação |
|---|---|---|---|---|
| LOW — resolvido | Integridade operacional / CWE-693 | `we-electric-data/scripts/build-catalogo-numeric-migration.mjs:232` (versão revisada originalmente) | A gravação incondicional no nome fixo da sexta migration permitia sobrescrever uma migration não vazia divergente em execução futura. | Corrigido pelo helper que aceita vazio, preserva idêntico e recusa divergência. Revisão independente **PASS** em `2026-11-12T15:58:24Z`, com 3/3 testes reais, documentada em [review funcional](etapa4-normalizacao-pdf-review.md#rechecagem-focal--guard-de-escrita-da-migration). |

## Checado e limpo

- Mapa explícito de 10+19 campos, política/layout/campo desconhecidos fechados, domínio calculado internamente e unidades distintas. V1 conserva quatro campos e limite32; V2 limita33. A inserção, comparação, correção e resolução usam o domínio calculado.
- SQL exige descritor aprovado completo, hash do layout, original e hash da fonte, identidade da extração e hash canônico esperado. Comparações de metadados/atributos conhecidos usam falha fechada, inclusive chaves obrigatórias e JSON null. O helper de canonicalização é aplicado ao descritor aprovado; não se afirma equivalência geral JS/JSONB para qualquer JSON arbitrário.
- Contexto de origem conhecido não pode ser apagado/trocado; evidência do contexto conhecido exige caminhos exatos, cabeçalho por página, edição e nota de protocolo. G/D exige código e localizador da mesma linha. Fuel e modo dos equivalentes/autonomia e referência dos equivalentes permanecem fixos. Evidência extra para dimensão null é rejeitada. Complementos de dimensões desconhecidas continuam exigindo linhagem técnica externa autorizada.
- Confirmed exige fonte parsed, decimal lexical e um item de valor; emissões admitem zero lexical, demais famílias exigem positivo. Missing/invalid preservam o original e não aceitam marcadores como fatos. Correção/resolução passam pelos mesmos limites, contexto e evidência de valor; approve exige valor exato e diagnóstico vazio.
- Novos helpers privados têm `search_path=''`, sem SECURITY DEFINER e sem EXECUTE para papéis operacionais/públicos. Os dois entrypoints substituídos preservam seus grants restritos, autorização por `session_user`, SECURITY DEFINER com caminho vazio, timeout de statement obrigatório e lock de10s. Nenhuma concessão nova de DML, política RLS ou exposição gold/API foi adicionada. RLS, append-only e negação de INSERT direto em observações da quinta migration permanecem.
- Replay por chave/hash continua anterior ao stale-head; locks transacionais de review, candidato e sujeitos permanecem. SQL parametrizado no repositório; evidências automáticas e decisão ficam na mesma transação. Falha reverte o conjunto, sem captura interna que confirme resultado parcial.
- Verificador aponta ao principal local fixo somente para leitura e cria bancos descartáveis com identificadores aleatórios validados. Reuso dos papéis não altera roles do cluster. Eventos sintéticos inseridos por admin são declarados separados dos bytes reais e não enfraquecem o runtime/migration para fazer testes passarem.
- Scanner executado: `node .claude/tools/secret-scan.mjs` nos dez arquivos de implementação/SQL/scripts do delta: **OK, sem credenciais**. Não há dependência nova neste escopo.

## Evidência e limites

SQL revisado e executado: SHA-256 `24ed3a48e2a21ff2a3f5c4ecd03a8e6c396ccf069df186872df97f071aeb4985`. O relatório final `.catalogo-local/numeric-pdf/verification.json`, de `2026-11-12T16:01:28.933Z`, registra **PASS nos sete grupos** e exatamente esse hash. As cinco migrations anteriores permanecem com os hashes já conferidos (`82b6d5…`, `db5f94…`, `126a3b…`, `07dbe0…`, `ef6e1f…`).

O relatório final substitui a evidência intermediária de `13:12:28.470Z`. Confirma instalação vazia/upgrade, replay antigo, staging real de 448/968 candidatos (total declarado2026=976), promoção dos29 campos com identidade sintética, permissões/append-only, adulterações e rollback, matriz numérica e comparação/correção/conflito/resolução. O coordenador confirmou os casos de membros de origem null/omitidos, G/D e evidências pendentes/rollback. Principal preservado e os dois bancos descartáveis removidos; zero parser/download/chamadas pagas. O coordenador também confirmou Harness full **PASS**, scanner189 e sintaxe111. Este revisor leu o relatório final; não repetiu testes, scans ou operações em banco nesta atualização documental.

A confiança preexistente permanece: o host reconstrói o adaptador a partir dos bytes bronze, valida hashes e resolve os localizadores. SQL valida a estrutura/linhagem e os vínculos persistidos, mas não lê Storage nem comprova sozinho o texto/bytes de todos os complementos técnicos. Revisão não estende esse limite para uma promessa de prova física integral por chamada SQL direta.

Não aplicável ao delta: XSS, CSRF, SSRF, novas rotas públicas e shell com entrada externa. Sem CRITICAL/HIGH novo identificado; não foi reauditado o pipeline inteiro de aquisição/parser ou o V1 já aprovado. Promoção real por identidade/ano-modelo continua fora deste incremento.

## Follow-up autorizado — guarda do helper

Em novo ciclo autorizado em 2026-11-12, o autor desta revisão implementou somente a correção do LOW acima. Outro revisor aprovou esse pequeno delta de forma independente em `2026-11-12T15:58:24Z`, com **3/3 testes PASS** (220ms), conforme [adendo funcional](etapa4-normalizacao-pdf-review.md#rechecagem-focal--guard-de-escrita-da-migration). O autor do guard não aprovou a própria alteração; preserva-se a independência do parecer original sobre SQL/host.

- `scripts/build-catalogo-numeric-migration.mjs` chama `scripts/catalogo-numeric-migration-file.mjs`: abre somente arquivo já criado pela CLI, preenche quando vazio, faz no-op quando os bytes são idênticos e recusa conteúdo não vazio divergente com `NUMERIC_MIGRATION_IMMUTABLE`, antes de escrever. Não executado o gerador sobre a migration real.
- `scripts/catalogo-numeric-migration-file.test.js`: três testes com arquivos temporários reais, cobrindo vazio→preenchido, idêntico→preservado e divergente→recusado. Casos preservados verificam bytes e `mtime`. Comando `node node_modules/vitest/vitest.mjs run scripts/catalogo-numeric-migration-file.test.js`: **3/3 PASS**, 1 arquivo, 236ms, início local12:56:37.
- `node --check` e ESLint nos três arquivos: **PASS**. Secret scan nos três: **OK, sem credenciais**. Sem full, verificador SQL, banco, rede ou start/stop neste follow-up.
- Hashes das seis migrations novamente conferidos e idênticos aos registrados: `82b6d5d54991cf27873a73e84090418a4c2fab15fc4484089dad62def7795269`, `db5f94a8765d9a95c4b044bc11bd30495613ea3df7d43f4ef810f62ed4f8bb68`, `126a3b5bcf9c8a614c0675065c0f5fcd3591c773c808b572a10835c281fe4254`, `07dbe05fa1ac1e80d73d0e6050eb9998c53102cf3914aed9029708d5cc953547`, `ef6e1f6c907d37a9d30fbafba4822df43568e6152a5b78138d8e7e79e204d255`, `24ed3a48e2a21ff2a3f5c4ecd03a8e6c396ccf069df186872df97f071aeb4985`.
