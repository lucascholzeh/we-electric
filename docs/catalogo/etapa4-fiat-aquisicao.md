# Fiat: preparação da aquisição limitada — 20/11/2026

Resultado operacional:2tentativas nativas falharam DOWNLOAD_STATUS,sem artefatos.
Verificação22/11 em `.catalogo-local/fiat-technical-sheets/verification.json`:
passed:true para preservação e complete:false para as fichas. Extração dispensada;
13migrations/29objetos/5220candidatos/paid2 preservados. Não repetir downloads.
A redação das fontes foi corrigida para4combinações documentais propostas,
sem ano-modelo canônico confirmado. Alternativa futura: Firecrawl hospedado
no perfil aprovado, com controle/reconciliação de créditos, sem recarga ou retry incerto.
Dois seeds `technical_sheet_pdf` exatos Pulse/Fastback, com referência e evidência de [etapa4-fiat-fontes.md](etapa4-fiat-fontes.md), cadastrados em `we-electric-data/src/catalogo/sources.json`; MY26 identifica edição, sem atribuir ano-modelo canônico.
O helper privado `.catalogo-local/fiat-technical-sheets.mjs` reutiliza o padrão BYD: HTTP nativo validado/pinado, original bronze/Storage privado antes do parser PDF aprovado no container isolado existente, sem Firecrawl.
Uma tentativa por documento e por extração (`maxAttempts: 1`), sem alternativa de host, transporte ou rechecagem; tarefas interrompidas em `running` exigem diagnóstico, sem retomada automática.
Baseline capturado dinamicamente do principal, exigindo 13 migrations instaladas, 29 artefatos/objetos atuais, 5220 candidatos, 11 revisões/429 campos e duas cobranças reconciliadas; teto 1000, restante 998. Somente arquivos das versões instaladas entram no hash; migration14 pendente fica fora.
Owner somente leitura, reviewer/ingest dedicados e CLI com ambiente limpo, exclusivamente local; preservação de migrations, fontes alheias, silver/gold, estado pago, auth e evidências bronze/Storage anteriores.
Provas privadas em `.catalogo-local/fiat-technical-sheets/`: criação `wx`, escrita e `sync` antes de fechar; prova corrompida nunca é apagada automaticamente.
Após revisão pré-operação e liberação sequencial do coordenador, na raiz do workspace:
`node .catalogo-local/fiat-technical-sheets.mjs baseline`
`node .catalogo-local/fiat-technical-sheets.mjs authorize`
`node .catalogo-local/fiat-technical-sheets.mjs enqueue`
`node .catalogo-local/fiat-technical-sheets.mjs acquire`
`node .catalogo-local/fiat-technical-sheets.mjs extract`
`node .catalogo-local/fiat-technical-sheets.mjs inspect`
Preparação PASS: `node --check .catalogo-local/fiat-technical-sheets.mjs` (exit 0); em `we-electric-data`, `node node_modules/vitest/vitest.mjs run src/catalogo/sources.test.js src/catalogo/runtime.test.js` (2 arquivos/104 testes). Operação real PENDENTE: nenhum comando do helper, banco, download, parser ou Harness full executado nesta preparação.

Revisão independente pré-operação (20/11/2026): leitura estática do helper Fiat e do registro atual de fontes, sem banco, rede, download, parser ou testes.
PASS no escopo operacional: duas URLs exatas e referências oficiais, papéis dedicados/owner somente leitura, ambiente filho limpo, linhagem e preservação anterior; hashes limitados às migrations instaladas preservam as 13 apesar do arquivo 14 pendente.
Ressalva documental: `etapa4-fiat-fontes.md` afirma quatro combinações de modelo/versão/ano; corrigir para edição MY26 e ano-modelo canônico ainda não confirmado, conforme helper e inventário.
Esta revisão não comprova aquisição ou extração real.
