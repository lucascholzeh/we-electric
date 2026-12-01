# Etapa 3 — implementação do bloco B

Evidência de implementação de 16/11/2026 para o contrato fechado em
[etapa3-respostas.md](./etapa3-respostas.md). Este registro cobre preservação e
replay de capturas sintéticas. A migration nova foi aplicada somente a bancos
descartáveis; o banco principal continua com suas sete migrations instaladas.

## Mudança entregue

- `acquisition/persist.js` concentra preparação durável, comparação integral do
  intent, verificação dos bytes, upload imutável e conclusão sob autorização.
  `acquire.js` preserva a identidade e o fallback HTTP dos originais diretos.
- `acquisition/response.js` constrói o contexto fechado e a identidade por
  reserva, copia bytes antes do primeiro await, recusa eco literal da credencial
  com diagnóstico constante e oferece persistência, recuperação e replay locais.
  Corpos vazios, inválidos e envelopes completos de erro são preserváveis.
- `responseCodec.js` verifica versão/hash/comprimento/limite antes de UTF-8
  estrito e JSON com objeto na raiz. Campos desconhecidos e base64 permanecem
  dados, sem normalização, extração ou busca externa.
- `ArtifactRepository` exige autorização conjunta na transação e comparação de
  contexto/intent/aquisição/artefato para respostas. A recuperação preliminar lê
  somente metadados e repete a validação antes de acessar Storage.
- `20261116131915_catalogo_firecrawl_responses.sql`, criada pelo helper aprovado
  após conferir `supabase migration new --help`, adiciona a autorização exclusiva
  do reviewer, revogação monotônica, FKs dos intents, unicidade da reserva e
  guards de autorização e conclusão por kind. Fontes são bloqueadas por UUID
  crescente. Não há cadastro de fonte ou autorização operacional nesta migration.
- `scripts/verify-catalogo-responses.mjs` valida banco vazio e upgrade das sete
  migrations, roles sem superuser/bypassRLS e Storage privado real local. O reset
  de orçamento da fixture antiga de aquisição passou de TRUNCATE para DELETE:
  a nova FK impede TRUNCATE mesmo sem respostas, e DELETE preserva os intents.

## Evidências PASS

Comandos executados em `we-electric-data/`:

| Comando | Resultado observado |
| --- | --- |
| `node node_modules/vitest/vitest.mjs run src/catalogo/acquisition/response.test.js src/catalogo/acquisition/responseCodec.test.js src/catalogo/acquisition/acquire.test.js src/catalogo/acquisition/http.test.js src/catalogo/acquisition/firecrawl.test.js src/catalogo/runtime.test.js` | 6 arquivos; **318/318 testes PASS** após o ajuste de status. |
| `node scripts/verify-catalogo-responses.mjs` | **38 checks PASS**, banco vazio + upgrade7; Storage real em 15421 e DB em 15422. |
| `node scripts/verify-catalogo-acquisition.mjs` | **27 checks PASS**, regressão real de originais, locks, runtime e operações anteriores. |
| `node --check scripts/verify-catalogo-acquisition.mjs` | PASS, exit 0. |
| `node node_modules/eslint/bin/eslint.js scripts/verify-catalogo-acquisition.mjs scripts/verify-catalogo-responses.mjs src/catalogo/acquisition/persist.js src/catalogo/acquisition/response.js src/catalogo/acquisition/responseCodec.js src/catalogo/acquisition/response.test.js src/catalogo/acquisition/responseCodec.test.js src/catalogo/acquisition/acquire.js src/catalogo/artifactRepository.js` | PASS, exit 0; sem findings. |
| `node .claude/tools/validate.mjs --level full` (raiz, sessão principal) | **PASS**, `2026-11-16T13:34:03.896Z`: coletor 867 PASS / 8 SQL skips, backend 81, frontend 56 e Harness 243; secrets 214, sintaxe 122, lint e build PASS. Audit coletor 0; advisories backend 7 e frontend 8 preexistentes. Os verificadores SQL reais acima fornecem evidência separada dos skips. |

A sessão principal consolidou os pareceres finais independentes funcional e de
segurança como **PASS**, incluindo a rechecagem do status HTTP e do pequeno
ajuste DELETE na fixture antiga. Não há finding pendente nesse delta.

O verificador B gravou a evidência local ignorada pelo Git em
`.catalogo-local/firecrawl-responses/verification.json`, com `status=PASS`,
`verifiedAt=2026-11-16T13:32:25.728Z`, checks, hashes, contagens e cleanup.
Ele substitui qualquer evidência antiga por `RUNNING` antes da execução e só
grava PASS depois das asserções e da limpeza.

Hash SHA-256 da migration validada:
`260a51790b7a603d39bb9628132b367c82d5aaf23fc109d9ddfdabead964eb07`.
Hashes do host revisado: `response.js`
`2b140f95a78908091a07b6d4d47bf6cf2229a160727217b9b9a413905ea9ec2b`;
`persist.js` `afd287810bf3a172144619023fae427208c19f4a0e4755ca966a91a12329b45d`.

| AC | Evidência executada neste incremento |
| --- | --- |
| B01 | Suítes acquire/HTTP/Firecrawl/runtime e verificador real anterior passaram; fallback direto e reuso de original preservados. |
| B02 | Insert de intent response recusado antes do upgrade7; depois, persistência/replay passaram. Original, intent completed e snapshot anteriores preservados. Instalação vazia também passou. |
| B03 | Reviewer cadastra; ingest não insere/edita/revoga. RLS testada com grants temporários amplos; aprovação imutável e revogação irreversível testadas no SQL real. |
| B04 | SQL real recusa contexto/versão/endpoint/status/FKs divergentes, tentativa/reserva/task/run incorretos, provider diferente e released. Guard recusa conclusão com artefato original. |
| B05 | Capturas concorrentes da mesma reserva resultam em um intent/artefato. Fontes alvo com UUID menor/maior que o fornecedor persistem simultaneamente. Mudanças de termos/retenção de ambas as fontes e revogação do grant esperam os locks de finalização; depois bloqueiam recuperação/replay. |
| B06 | Corpos sintéticos válidos, inválidos, vazios, 429/500, cópia do Buffer e rejeição de captura divergente cobertos por testes focais; bytes 429 e hash também conferidos no Storage real. |
| B07 | Eco literal em bytes, URL, termos de ambas as fontes, sourceKey, headers e metadados extras recusado antes do lock/intent/upload; erro sem cause, conteúdo bruto ou chave. Inclui credencial com aspas/barra invertida. |
| B08 | Falhas de preparação/upload/finalização, objeto ausente/corrompido, restart com objeto existente e repetição com os mesmos bytes em memória cobertos. Recuperação real com lease expirado e reserva/task uncertain preserva estados e uma única tentativa. |
| B09 | Versão, hash, comprimento, limite, UTF-8, JSON inválido e raízes escalares/arrays testados antes da interpretação. Envelope de erro e campos desconhecidos preservados. |
| B10 | Módulos executados com repository/Storage injetados, sem transporte; captura sintética apenas. Código não carrega env nem executa claim/reconciliação/liberação/término de tarefa. Verificadores registram zero chamadas ao fornecedor e zero chamadas pagas. Runtime e CLI pagos não foram modificados. |

Após a limpeza, asserções confirmaram bancos e roles descartáveis removidos e
29 caminhos sintéticos removidos pela API real de Storage. Histórico principal,
fontes e contagens de evidência principal permaneceram iguais: 7 migrations,
17 artefatos, 3 intents e 0 legacy snapshots. Os hashes das sete migrations
existentes permaneceram iguais. Nenhum arquivo de entrada real foi movido.

## Falhas explicadas e correções

1. O primeiro teste novo de segredo exigia propriedade própria `cause: undefined`
   no matcher. O erro corretamente não tem cause; a asserção passou a verificar
   ausência via `Object.hasOwn`. Reexecução focal passou.
2. A revisão funcional identificou status 1xx/3xx aceitos por B, embora A não
   produza essas capturas. Wrapper e guard SQL agora aceitam apenas 2xx, 4xx e
   5xx; oito limites HTTP e recusas SQL reais passaram. Primeiro ciclo de fix
   de revisão, sem mudar o transporte A.
3. A regressão real antiga falhou com SQLSTATE `0A000`: TRUNCATE da fixture de
   reservas passou a ter uma tabela referenciadora. Corrigido somente o reset
   descartável para DELETE, sem CASCADE; a suíte real anterior passou.

A tentativa inicial do novo verificador dentro do sandbox não alcançou o DB:
o Docker não conseguiu ler sua configuração local. A reexecução com aprovação
de acesso local ampliado passou; isso não foi falha do produto nem motivou
alteração de guard.

## NOT VERIFIED e limites

- Não se executou esta migration no banco principal nem em produção. Não se
  cadastrou autorização operacional de processamento externo.
- Nenhuma captura veio de uma requisição real ao fornecedor. Cobrança real,
  termos comerciais e ativação do coordenador C permanecem fora deste bloco.
- Detecção literal não promete reconhecer a credencial em toda codificação.
  O envelope preservado mantém `provenanceStatus='incomplete'` e não comprova
  documento final nem recibo/reconciliação de créditos.

As referências oficiais consultadas pela sessão principal em 16/11/2026 foram
[Supabase migrations](https://supabase.com/docs/guides/local-development/database-migrations)
e [PostgreSQL CREATE FUNCTION](https://www.postgresql.org/docs/17/sql-createfunction.html).
Elas sustentam o método de migration/SECURITY DEFINER; a prova de funcionamento
é a execução local descrita acima.
