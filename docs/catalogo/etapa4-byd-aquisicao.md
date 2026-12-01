# Aquisição limitada das fichas BYD

Preparação em 19/11/2026. A descoberta de 18/11 está em [etapa4-byd-fontes.md](etapa4-byd-fontes.md); a autorização declarada pelo usuário em 17/11 está em [autorizacao-fichas-usuario-20261117.md](autorizacao-fichas-usuario-20261117.md). Os dois seeds exatos foram cadastrados em `we-electric-data/src/catalogo/sources.json`, com `technical_sheet_pdf`, página de origem e `documentEditionLabel: review2026-07-09`. Essa data identifica revisão editorial; não determina ano-modelo nem confirma GS como versão do Dolphin.

O operador privado `.catalogo-local/byd-technical-sheets.mjs` reaproveita o padrão Toyota e os módulos aprovados. O download usa a aquisição HTTP nativa com validação de host/IP e conexão fixada. A extração usa o descritor PDF aprovado e o container isolado já existente. Os bytes originais entram primeiro no bronze/Storage privado, com hash, data e metadados HTTP; o parser só recebe um original adquirido com sucesso. Não há Firecrawl, descoberta adicional, instalação, migration ou promoção para silver/gold neste bloco.

## Pré-condição do baseline

Executar somente depois que a operação Toyota terminar e estiver reconciliada. O helper exige 11 migrations, 5.217 candidatos, zero veículos/observações/gold/revisões/usuários, teto de 1.000 créditos e duas reservas reconciliadas cobradas em um crédito cada. O total real de artefatos/objetos é capturado no momento do baseline, com igualdade entre ambos e mínimo de 23; não se reutiliza o baseline antigo da Toyota.

As etapas posteriores comparam o baseline real: hashes das migrations no banco e dos arquivos, hashes completos de silver e decisões de revisão, gold, estado pago e evidência anterior. Consultas de owner usam `default_transaction_read_only=on` e transação explícita read-only. Autorização escreve somente como reviewer; filas e processamento usam ingest. O ambiente do processo filho remove credenciais/URLs herdadas e qualquer chave de API; apenas arquivos locais dedicados são lidos, sem carregar `.env` legado.

## Comandos preparados

Na raiz do workspace, após a revisão externa e a integração do coordenador, executar sequencialmente e conferir cada resultado:

```powershell
node .catalogo-local/byd-technical-sheets.mjs baseline
node .catalogo-local/byd-technical-sheets.mjs authorize
node .catalogo-local/byd-technical-sheets.mjs enqueue
node .catalogo-local/byd-technical-sheets.mjs acquire
node .catalogo-local/byd-technical-sheets.mjs extract
node .catalogo-local/byd-technical-sheets.mjs inspect
```

São exatamente duas tasks de aquisição, uma por URL, e no máximo uma task de extração por original. Ambas as operações são enfileiradas com `maxAttempts: 1`. Falhas não geram retry nem transporte alternativo; tasks interrompidas em `running` não são retomadas automaticamente. O outro documento pode concluir independentemente. Repetir uma etapa com prova já gravada reutiliza a prova local. O resultado `complete: false` deve ser relatado como operação parcial, mesmo se as verificações de preservação passarem.

Provas são JSON locais privados em `.catalogo-local/byd-technical-sheets/`, ignorado pelo Git. O operador não cria cópias PDF avulsas. `inspect` confere os bytes pelo hash no Storage, metadados HTTP, vínculo original–extração e envelope do extrator aprovado. Os valores GL/GS do King ainda exigem conferência de cabeçalhos na futura interpretação; este bloco não associa valores a versões.

## Verificação da preparação

- `node --check .catalogo-local/byd-technical-sheets.mjs` — PASS, saída zero, exit 0.
- No diretório `we-electric-data`: `node node_modules/vitest/vitest.mjs run src/catalogo/sources.test.js src/catalogo/runtime.test.js` — PASS, 2 arquivos e 104 testes, Vitest 5.0.5.
- Autorrevisão do helper: papéis dedicados, owner somente leitura, limite de duas URLs, uma tentativa para aquisição/extração, reaproveitamento do pipeline e preservação do baseline conferidos por leitura.

Operação real **NOT VERIFIED** nesta preparação: nenhum comando do helper foi executado, nenhum baseline foi capturado, nenhum acesso ao banco, download ou parser foi iniciado. Revisão externa e quality gate completo ficam com o coordenador antes de executar o bloco; os resultados reais deverão ser acrescentados após a execução.

## Execução e diagnóstico em19/11

A revisão independente pré-operação passou em
`etapa4-byd-aquisicao-review.md`. O Harness full passou: coletor1005/8skip,
backend81,frontend56+build,Harness243; nenhum aviso novo no coletor.
Os avisos de dependências legadas backend/frontend permanecem registrados.

Baseline real capturado após a reconciliação Toyota:11migrations,
23artefatos/objetosStorage,5217candidatos,2créditos reconciliados/998restantes.
Fonte BYD cadastrada pelo reviewer; duas tasks nativas com uma tentativa cada
falharam com `DOWNLOAD_NETWORK`, sem novos artefatos. Extração foi corretamente
dispensada. Prova `.catalogo-local/byd-technical-sheets/verification.json`:
`passed:true` para preservação, **`complete:false`** para os documentos.

O diagnóstico posterior, sem baixar corpos, obteve HTTP200 com HEAD HTTPS
pinado no host e na URL exata Dolphin, MIMEapplication/pdf e Content-Length1491049.
Isso demonstra acesso aos cabeçalhos, sem provar que GET terá sucesso nem
atribuir conclusivamente a falha ao fabricante ou ao sandbox.

O coordenador prepara uma **rechecagem manual explícita** fora da restrição de
rede, selecionada por `--network-recheck`. Trata-se de outro run e pasta de prova,
sem reabrir/resetar as tasks anteriores. Exige a prova anterior de duas falhas
de rede sem artefatos e mantém uma tentativa por documento no novo run.
Não existe seleção automática desse modo pelo worker nem chamadas Firecrawl.
O snapshot de migrations compara apenas os arquivos das versões instaladas;
a migration12 ainda não aplicada é trabalho independente e não muda o banco.
Execução dessa rechecagem permanece pendente até revisão do delta.

### Resultado da rechecagem manual

Delta aprovado por revisão independente. A execução explícita com permissão de
rede concluiu os dois downloads e as duas extrações, uma tentativa por task,
sem alterar as falhas anteriores. `inspect` PASS e **complete:true**, prova em
`.catalogo-local/byd-technical-sheets-network-recheck/verification.json`.
Ambos os PDFs têm6páginas; quatro artefatos/objetos novos, principal27,
11migrations instaladas,5217candidatos e zero veículos/observações/gold/usuários.
Reservas, cobranças, dados anteriores e hashes preservados; zero Firecrawl.
Interpretação de valores/identidade será outro incremento, usando os envelopes
já verificados, sem nova aquisição ou extração.
