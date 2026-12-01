# Operação preparada da ponte PDF

Preparação em 19/11/2026 conforme [contrato fechado](etapa4-firecrawl-pdf-contrato.md). O helper privado `.catalogo-local/firecrawl-pdf-operation.mjs` oferece somente `baseline` e `run`. Não instala migrations nem invoca aquisição, comandos pagos ou fornecedor externo.

O alvo é a resposta Toyota `db012e77-0b76-4eda-b473-e0233750b0b1`, SHA-256 `84a185684e973931c72b1d12a7c20ae88970aed3cf5c609ac8922e06ec93d70e`. O baseline exige 11 migrations instaladas, 27 artefatos/objetos privados, 5.217 candidatos, zero veículos/observações/gold/revisões/usuários e duas reservas reconciliadas de um crédito, com teto 1.000 e consumo 2. Não foi capturado nesta preparação.

Após os gates e reviews aprovarem o arquivo final da migration `20261119132343_catalogo_firecrawl_pdf.sql`, executar na raiz:

```powershell
node .catalogo-local/firecrawl-pdf-operation.mjs baseline
```

Esse comando somente consulta o banco com owner em read-only e grava prova JSON privada. Registra hashes das onze migrations instaladas, hash final do arquivo da décima segunda, hashes completos de silver/decisões/gold/estado pago e fingerprints de cada artefato/objeto anterior. O hash da migration nova é medido no momento do baseline; nenhum hash provisório foi fixado no helper.

O coordenador aplica a migration aditiva pelo wrapper local, separadamente. Depois:

```powershell
node .catalogo-local/firecrawl-pdf-operation.mjs run
```

O helper exige exatamente doze migrations, a nova versão esperada e preservação das onze anteriores e dos arquivos registrados. Enfileira pela CLI `firecrawl-pdf-enqueue`, processa com `extract <runId> 1`, verifica `response → derived → extraction` e repete a mesma receita em outro run. Exige `reused: true`, IDs e runs de criação idênticos, exatamente dois artefatos/objetos novos e nenhuma alteração posterior dos objetos, de silver ou do estado pago. Os subprocessos usam ambiente limpo sem chaves Firecrawl/OpenAI ou URLs herdadas; ingest dedicado executa o pipeline. O owner só faz consultas explícitas em read-only. Nenhum `.env` legado é carregado.

A inspeção verifica a resposta privada pelo SHA, atribuição dos filhos à Toyota e à URL alvo, termos, aquisição e proveniência `incomplete`, campos de data/edição nulos, manifesto e envelope canônico com o extrator aprovado. Mede hash/tamanho do PDF e da extração, páginas, itens e hash do resultado. O envelope completo canônico fica em `.catalogo-local/firecrawl-pdf-operation/result-envelope.json`, com as outras provas locais ignoradas pelo Git, para análise posterior com localizadores. Os controles prévios são campo base64 de 2.222.152 caracteres e PDF previsto de 1.666.612 bytes; páginas, itens e SHA binário permanecem não medidos até a execução.

`node --check .catalogo-local/firecrawl-pdf-operation.mjs` — PASS (exit 0). Autorrevisão por leitura concluída: somente os dois comandos previstos, sem aplicação de migration, transporte externo ou comando pago, baseline validado antes de gravar e reuso conferido contra IDs/bytes existentes.

**Pendente:** revisão externa, testes/gate completo da implementação e SQL, aprovação do hash final da migration, baseline real, instalação pelo coordenador e operação real. Nenhum DB, rede, container ou teste completo foi executado nesta preparação. Resultados operacionais são **NOT VERIFIED** até registro posterior.

## Execução concluída em19/11

O adendo supera as pendências da preparação acima. Integração descartável
PASS31gates,13:38:32.720UTC; fullPASS13:39:27.451UTC (1098testes coletor,
8skip,81backend,56frontend+build,243Harness). Revisões independentes funcional
e segurança PASS após correção dos dois achados. O root conferiu os hashes
das12migrations contra o verificador antes de capturar o baseline; a SQL12 tem
SHA256 `152829e13901b07605331fe55b55f43f25b77f2d1f8ede3774060884d2334275`.
Foi aplicada pelo wrapper somente no principal local.

Operação real PASS em
`.catalogo-local/firecrawl-pdf-operation/verification.json`:
derivado `b97ec0f6-347a-49dc-b5d3-c7892162d759`,extração
`a127a02e-fe3f-47db-aacb-bf50a8e6726c`. PDF1.666.612bytes,
SHA256 `4c41fbfaf9e85cd055ec551ecb2a9d137211d32faf9e4de8b5787592eba2a4b9`,
12páginas e4.121itens. Segundo run `reused:true`, mesmos IDs/bytes, sem novo
parser ou objeto. Principal29artefatos/objetos,12migrations,5217candidatos;
silver/revisões/paid e objetos anteriores preservados. Zero novas chamadas
externas/pagas. Identidade e valores do veículo ainda exigem interpretação.
