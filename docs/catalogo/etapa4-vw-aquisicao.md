# VW Fox — preparação nativa, 23/11/2026

Uma ficha: [Fox 1.6l Total Flex](https://vw-digital-cdn-br.itd.vw.com.br/assets/newsroom-cdn-br-ps/Fox%201.6l.PDF), manual de cinco marchas; evidência já consultada em [etapa4-vw-fontes.md](etapa4-vw-fontes.md), MIME PDF. Não houve nova pesquisa.
Revisão técnica localizada: acrescentado somente o host exato `vw-digital-cdn-br.itd.vw.com.br`, subdomínio de `vw.com.br`, e esse seed PDF ao inventário Volkswagen; nenhum wildcard.
O núcleo existente exige HTTPS, DNS público, conexão vinculada ao IP validado e revalidação a cada redirect. Não foram alterados HTTP, DNS, transporte ou parsers; a inclusão não comprova download nem concede direitos.
A base de retenção continua a declaração presencial relatada pelo usuário em 17/11, sem verificação independente: somente fichas técnicas PDF/HTML privadas, sem ampliar para índices ou redistribuição.
Edição documental `dados fev2013`; acabamento, ano-modelo canônico e vínculo a página de imprensa permanecem pendentes. Nenhuma normalização/classificação do piloto.
Helper privado `.catalogo-local/vw-technical-sheets.mjs`: uma tentativa nativa (`maxAttempts: 1`), sem Firecrawl, proxy, fallback ou nova consulta de saldo/chaves. Falha é preservada e `complete:false`.
Baseline dinâmico com hashes das linhas e dos arquivos instalados: checkpoint de 15 migrations imutáveis,35 artefatos/objetos,5228 candidatos,4 veículos/32 observações,zero gold e4 cobranças reconciliadas; fontes anteriores, silver/gold, auth, permissões e estado pago preservados.
Owner somente leitura; autorização por reviewer e fila/CLI por ingest dedicados, ambiente filho limpo e loopback estrito. Fonte existente não é reescrita; se ausente, inserir só Volkswagen com o mesmo escopo declarado.
Provas privadas `wx`+`sync`; retomada idempotente de tarefas concluídas, interrupção em `running` exige diagnóstico e não repete chamada. Sucesso exige exatamente um original e uma extração com linhagem/Storage validados pelo parser PDF e digest já aprovados, sem rebuild.
Preparação ainda não executa banco, download, parser ou helper. Após revisão pré-operação do coordenador, executar na raiz, sequencialmente:

`node .catalogo-local/vw-technical-sheets.mjs baseline`
`node .catalogo-local/vw-technical-sheets.mjs authorize`
`node .catalogo-local/vw-technical-sheets.mjs enqueue`
`node .catalogo-local/vw-technical-sheets.mjs acquire`
`node .catalogo-local/vw-technical-sheets.mjs extract`
`node .catalogo-local/vw-technical-sheets.mjs inspect`

Validação da preparação: `node --check .catalogo-local/vw-technical-sheets.mjs` PASS; `sources.test.js` + `runtime.test.js`: 2 arquivos/105 testes PASS. Nenhum comando operacional do helper foi executado.
