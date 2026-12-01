# Primeira ficha Chevrolet — aquisição delimitada

Preparação em17/11/2026. Este registro acompanha somente aquisição e extração
da ficha Trailblazer2013 já identificada no inventário. Não entrega normalização,
identidade de ano-modelo, publicação, gold ou piloto50.

## Autorização e escopo

Base: `autorizacao-fichas-usuario-20261117.md`, declaração do usuário de confirmação
presencial para uso das fichas. Não é licença pública publicada pela marca nem
verificação independente. Inventário das cinco marcas registra essa origem,
preservação privada e escopo `technical_sheet_pdf`/`technical_sheet_html`, sem
redistribuição pública dos originais.

O runtime filtra discovery pelo escopo declarado e confere-o novamente antes da
aquisição. Seeds de manuais/índices permanecem descritivos; autorização da fonte
no banco não libera esses tipos. Fontes legadas sem declaração seguem seu
contrato existente. Allowlists e validação de cada redirect/IP/TLS preservadas.

Alvo único: seed `technical_sheet_pdf`, rótulo editorial `Trailblazer 2013`, host
`media.gm.com`, arquivo `FT_Chevrolet_Trailblazer%202013.pdf`, previamente observado
com6páginas. Bytes/hash e páginas serão confirmados pela operação real; rótulo
editorial não é evidência automática de ano-modelo.

## Operador local preparado

Helper ignorado: `.catalogo-local/manufacturer-first-sheet.mjs`, comandos separados
`baseline`, `authorize`, `enqueue`, `acquire`, `extract`, `inspect`.

- Owner somente snapshots `BEGIN READ ONLY`; reviewer cadastra Chevrolet como
  `manufacturer`, `retention_allowed=true` e termos estáveis ligados à declaração.
- Ingest enfileira somente o seed exato, por `createRun`/`enqueue` existentes e
  contexto exato do runtime; `maxAttempts=1`. Não usa `discover` para aquisição
  deste primeiro documento.
- Executa `catalogo-local acquire <runId> 1`; somente após sucesso enfileira
  `extract-enqueue` e executa `extract <runId> 1` com o parser isolado aprovado.
- Child process usa `execFile`/args, `WE_ENV=local`, ambiente limpo sem credenciais
  externas; apenas `.env.catalogo.local` e credenciais locais dedicadas.
- `inspect` relê bytes privados por hash, valida envelope/descritor, parentesco,
  quantidade de páginas e preservação do estado. Evidência ignorada fica em
  `.catalogo-local/manufacturer-first-sheet/`.

Baseline exigido:10migrations,20artefatos/objetos,5.215candidatos,
zero veículos/observações/gold/usuários; estado pago1crédito reconciliado,
teto1.000/restante999. Sem migration, produção, novo downloader ou chamada paga.
Falha legítima de rede/TLS fica registrada na tentativa, sem retry automático,
bypass de IP, TLS ou redirect. Qualquer alternativa depende da coordenação root.

## Verificação da preparação

Focais runtime+inventário:103PASS em17/11/2026,11:02:55 local. Lint dos três
arquivos JS alterados e sintaxe do helper PASS. Cobertura inclui descoberta
somente de fichas, bloqueio de manual/índice antes de escrever/enviar, payload
forjado, declaração inválida, PDF permitido e continuidade das fontes legadas.

Gate root pendente antes dos comandos operacionais. Nenhum cadastro de fonte,
aquisição ou extração foi executado durante essa preparação.

## Operação posterior à preparação — concluída

Full root PASS `2026-11-17T14:03:31.653Z`: coletor970/8skip,backend81,
frontend56,Harness243; revisões funcional e segurança pré-op PASS103focais.
Só depois desses gates, cadastro reviewer, fila ingest e CLI existentes executados.

Operação real **PASS `2026-11-17T14:06:12.070Z`**:

- Fonte Chevrolet `aa09de08-90c7-4607-ae52-800e50f085c8`, confirmação do usuário.
- Original `16916664-27a9-4229-83f5-f1c7e59caa46`,66522bytes,
  SHA `45128932473ebf1f4d8c232426fd0eae01727f3ce4c33ab9b144c3b2522d3a17`.
- Extração `e8c15022-b764-4644-b792-ee7f67f15d8e`,86908bytes,
  SHA `99a4a84196f413be1274702c9eb11f5e67970dcbd4f92c14917ea40926f32f00`,
  seis páginas e532itens no parser aprovado.
- Artefatos/objetos20→22; candidatos5215,veículos/observações/gold/usuários0.
  Dez migrations e estado pago preservados:1reconciliado/999restantes,consumo0.

Evidência `.catalogo-local/manufacturer-first-sheet/verification.json` e bytes
locais privados adjacentes. O resultado é original+extração bruta, não fichas
normalizadas, identidades promovidas ou aprovação integral da etapa4.
