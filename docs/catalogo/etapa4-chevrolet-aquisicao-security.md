# Primeira ficha Chevrolet — revisão de segurança

Parecer de17/11/2026: **PASS pré-operacional** para o incremento delimitado à
aquisição direta e extração local da ficha Trailblazer2013 já inventariada.
Nenhum achado CRITICAL/HIGH relacionado à mudança. O adendo abaixo fecha a
conferência da evidência preservada da operação real com **PASS pós-operacional**.

Revisão independente conforme `.claude/skills/security/SKILL.md`, limitada a
`sources.json`, guard de `runtime.js`, seus testes e helper ignorado
`.catalogo-local/manufacturer-first-sheet.mjs`; dependências existentes foram
inspecionadas somente nos pontos usados pelo incremento. Nenhum comando de
banco, Storage, coleta, parser real ou API paga foi executado nesta revisão.

## Cenários e controles conferidos

| Cenário | Evidência no código | Resultado |
|---|---|---|
| Fonte no banco autorizada, mas seed é manual ou índice | `runtime.js`: `retentionScopeAllows` filtra antes de `createRun`/`enqueue`; `runNext` reaplica antes de `acquire` | Bloqueado sem aquisição/rede |
| Tarefa inserida manualmente ou contexto relabelado como ficha | `runNext` exige payload exato, seed por URL exata, `sameContext`, escopo e autorização atual por source ID | Contexto forjado rejeitado antes de adquirir |
| Declaração ausente ou malformada em fonte com `retentionAuthorization` | Basis, verificação independente falsa, escopo privado, referência e lista restrita de tipos são exigidos | Falha fechada |
| Regressão no contrato legado | Fonte sem o novo campo conserva o contrato anterior; testes INMETRO continuam | Preservado, sem estender declaração à FIPE |
| Origem da autorização confundida com licença pública | Cinco fabricantes registram `user_reported_in_person_permission`, `independentlyVerified=false`, referência local, tipos PDF/HTML e `redistributeOriginals=false`; `TERMS` do helper repete essa origem | Sem falsa atribuição de licença ou verificação |
| Uso indevido de owner/reviewer/ingest | Owner fixo em DB15422 aparece somente em snapshots com `BEGIN READ ONLY`; reviewer cadastra fonte `manufacturer`; ingest usa fila existente; URLs de papéis validadas em `localRoles.js` | Separação preservada |
| Ambiente ou configuração remota herdada | Helper fixa `WE_ENV=local`; `localChildEnvironment` remove credenciais e conexões Supabase/PG/Firecrawl/OpenAI; CLI exige DB15422/Storage15421, lê papéis e Storage dos arquivos locais e seleciona modo local antes do dotenv | Sem carga do `.env` legado nesse fluxo |
| URL, redirect ou DNS conduz a destino indevido | Alvo fixo, URL validada; downloader existente valida HTTPS/host em todo redirect, todos os IPs públicos, pin do lookup/socket, SNI e `rejectUnauthorized=true` | Nenhum relaxamento ou downloader alternativo |
| Sobrescrita de original/filho, path traversal ou bytes divergentes | `PrivateLocalStorage`: bucket privado, segmentos seguros, `x-upsert=false`, hash e limite; caminhos derivados de chaves/hash/UUID; persistência revalida intenção e autorização | Imutabilidade e integridade preservadas |
| Documento tenta executar código ou alcançar rede durante extração | Descritor PDF aprovado; container existente por digest, sem rede, filesystem read-only, usuário65534, sem capabilities, limites; ambiente Docker por allowlist | Isolamento existente preservado |
| Falha incerta dispara nova cobrança ou outra aquisição automática | Helper enfileira aquisição exata com `maxAttempts=1`, executa limite1, registra falha e termina; não invoca comandos pagos nem outro transporte | Sem retry automático desta aquisição; sem chamada paga |
| Variação colateral no estado local | Helper compara migrations, estado pago completo, candidatos, veículos, observações, gold, revisões, usuários e demais fontes; `inspect` exige apenas+2artefatos/objetos e6páginas | Controle preparado; confirmação real pendente |

SQL do helper é fixo ou parametrizado. Subprocesso usa `execFile`, executável
Node atual e argumentos em array, sem shell. Nomes de arquivos de evidência são
constantes e escritos com `wx`. Erros externos não são devolvidos integralmente:
o helper emite somente código sanitizado. O parser recebe apenas o arquivo de
entrada e seu ambiente próprio por allowlist; a limpeza do ambiente da CLI é
voltada às credenciais/conexões do pipeline e não pretende sanitizar todo segredo
arbitrário de uma sessão de operador confiável.

## Validação e limites

- Execução independente: `node node_modules/vitest/vitest.mjs run
  src/catalogo/runtime.test.js src/catalogo/sources.test.js`: **103PASS**,
  2arquivos, em17/11/2026 às11:04:17 local. Inclui ausência de writes/network para
  tipos excluídos, fila manual, contexto forjado, grants inválidos, PDF permitido
  e continuidade do fluxo legado.
- Probe isolado, sem acesso externo: sentinelas de `DATABASE_URL`, `SUPABASE_*`,
  `PGHOST`/`PGPASSWORD`, `FIRECRAWL_API_KEY`, `OPENAI_API_KEY` removidas por
  `localChildEnvironment`; Docker substituído pelo endpoint local: **PASS**.
- Root informou gate amplo concluído: coletor970PASS/8skip, backend81PASS,
  frontend56PASS, Harness243PASS, segredos244 e sintaxe133. Trata-se de evidência
  recebida da coordenação, não de reexecução por esta revisão.
- A autorização relatada pelo usuário é a base operacional recebida. Não foi
  reaberta investigação jurídica, exigida prova adicional ou inferida licença
  pública. Ano no nome/URL continua rótulo editorial.
- Baseline esperado:10migrations,20artefatos/objetos,5.215candidatos,
  zero gold/veículos/observações/usuários; crédito1reconciliado,999restantes no
  teto1.000. A confirmação destes números pertence à operação root.

O gate cobre esta execução única pelo helper existente. Não libera novos hosts,
coleta em lote, produção, redistribuição de originais ou alterações no sistema
pago. Se houver falha de rede/TLS, registrar a tentativa e coordenar o próximo
passo sem contornar os controles. A conferência pós-operacional está abaixo.

## Adendo — evidência da operação real

**PASS pós-operacional** para a aquisição e extração delimitadas. Evidência do
helper em `.catalogo-local/manufacturer-first-sheet/verification.json`, com
`verifiedAt=2026-11-17T14:06:12.070Z` (11:06:12 local), conferida nesta revisão
por leitura dos arquivos preservados e assertions offline. Não foram repetidos
aquisição, testes pré-operacionais, acesso ao banco, Storage ou parser real.

- Fonte `aa09de08-90c7-4607-ae52-800e50f085c8`, `source_key=chevrolet`,
  `kind=manufacturer`, retenção autorizada. Os termos da fonte e do original
  coincidem e preservam a base `user_reported_in_person_permission`, o documento
  local da declaração e a limitação de preservação privada. Nenhuma licença
  pública ou verificação independente foi inferida.
- Original `16916664-27a9-4229-83f5-f1c7e59caa46`: **66.522bytes**, PDF com
  assinatura `%PDF-`, URL exata do seed autorizado e SHA256 recalculado igual a
  `45128932473ebf1f4d8c232426fd0eae01727f3ce4c33ab9b144c3b2522d3a17`.
- Filho `e8c15022-b764-4644-b792-ee7f67f15d8e`: **86.908bytes**, SHA256
  recalculado igual a
  `99a4a84196f413be1274702c9eb11f5e67970dcbd4f92c14917ea40926f32f00`.
  Parentesco, mesma fonte, termos e metadados herdados, caminho de extração,
  descritor aprovado e envelope canônico foram validados pelas funções existentes
  de persistência. O envelope contém **6páginas e532itens**; seu hash de entrada e
  tamanho correspondem ao original preservado.
- `enqueue.json` confirma um único trabalho `technical_sheet_pdf`, alvo exato e
  `maxAttempts=1`. `acquire.json` e `extract-result.json` registram um item
  processado, limite1 e sucesso em ambos. Não há repetição automática no fluxo
  executado documentado.
- Comparação independente dos snapshots preservados: artefatos/objetos
  **20→22**, migrations idênticas (**10**), candidatos **5.215**; veículos,
  observações, gold, revisões e usuários permanecem **zero**. Fontes anteriores
  iguais; única fonte adicional é Chevrolet.
- Estado pago completo antes/depois comparado por igualdade: reservas, orçamento,
  tentativas, requisições e grants permanecem iguais. Uma reserva reconciliada
  com cobrança1 no teto1.000, portanto999restantes; `paidCalls=0` para este
  incremento. Não se inferiu configuração adicional do provedor a partir desses
  números.

Resultado da conferência offline: `OFFLINE_OPERATION_EVIDENCE_PASS`. Ela confirma
a consistência dos arquivos locais, seus hashes/envelope e os snapshots
capturados pelo helper; não é uma nova leitura independente do banco ou uma
reconstituição da conexão TLS histórica. A operação root e seus controles
pré-operacionais fornecem essa parte da evidência. O parecer não atesta a
correção semântica dos532itens, identidade de ano-modelo, linha atual ou valores;
essa revisão segue em etapa própria. Nenhum achado CRITICAL/HIGH adicional.
