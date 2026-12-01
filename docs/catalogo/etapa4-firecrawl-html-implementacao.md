# Ponte offline Firecrawl → HTML derivado → extração

Implementação do [contrato fechado](etapa4-firecrawl-html-contrato.md), 17/11/2026.
Este bloco usa a resposta B já adquirida. Não faz aquisição, reserva, reconciliação,
consulta de conta, chamada externa, download de recuperação nem rebuild/pull do parser.

## Operação local

Na pasta `we-electric-data`, com as configurações locais dedicadas já provisionadas:

```powershell
node scripts/catalogo-local.mjs firecrawl-html-enqueue 4c321c3c-0109-4fe1-9fa2-dff3929f5ffa <runKey>
node scripts/catalogo-local.mjs extract <runId> 1
```

O bootstrap escolhe `WE_ENV=local` antes de importar configuração, exige DB15422 e
Storage15421 e carrega a credencial privada somente de `.env.catalogo.local`.
O comando aceita exatamente o ID da resposta e a chave do run. O host deriva o
payload fechado, o descriptor HTML e as chaves; nenhuma opção livre chega ao parser.
Nenhum desses comandos foi executado contra o principal na validação descartável
descrita abaixo. A instalação da décima migration e a execução operacional local
dependem dos gates e das revisões da sessão principal.

## Fluxo e identidade

`extraction/firecrawlHtml.js` faz replay B autorizado no enqueue. A execução mantém
um advisory lock exclusivo por `extractionKey`. Em cada transação, inclusive reuso,
`record_firecrawl_html(...,'check',{})` obtém primeiro os locks originais B e depois
os da tarefa/run/attempt de extração. O corpo é lido somente após esse controle.
O host confere bytes/SHA/comprimento, decodifica o envelope e seleciona exclusivamente
`$.data.rawHtml`. A allowlist vem do inventário local e é conferida sem DNS.

O HTML conserva bytes UTF-8, whitespace e unidades UTF-16 originais; surrogates
isolados, corpo vazio, status/tipos/URLs inválidos e entrada acima de 50 MiB recusam.
O manifesto pequeno separa atribuição ao alvo da atribuição ao fornecedor, guarda
grant, contexto e hashes e mantém a procedência incompleta.

`bridgeKey` fixa resposta, SHA e receita1/JSONPath. `extractionKey` fixa bridge,
descriptor e opções vazias. Os dois independem do run. O primeiro run permanece
em cada artefato reutilizado. O derivado fica em
`firecrawl-html/<bridgeKey>/<htmlSHA>.html`; a extração, em
`extractions/<derivedId>/<extractionKey>.json`.

O parser aprovado roda fora da transação, com a imagem e build fixos do contrato,
validação do manifesto antes/depois e os limites do runner HTML existente
(120 s, 512 MiB, 1 CPU, rede none e limites DOM). `validateHtmlResult` confere o
resultado contra SHA/bytes/textLength do derivado. O limite de 16 MiB inclui o
envelope completo. Localizadores apontam ao HTML derivado, sem resolver links.

A finalização revalida cadeia B e lease e conserva os locks de fontes/grant durante
upload/SQL. O runner não mantém transação aberta. Revogação/cancelamento durante
o parsing bloqueia a gravação posterior. Runs anteriores dos artefatos reutilizados
também precisam permanecer disponíveis. `finishTask` exige a operação `extract`.

## SQL e recuperação

A migration `20261117124303_catalogo_firecrawl_html.sql` foi criada pelo helper
`create-local-migration.mjs`, que usa `supabase migration new`. As nove anteriores
permanecem imutáveis. `bronze.firecrawl_html_derivations` tem FKs, bridge PK,
derived UNIQUE, RLS e evidência append-only; ingest/reviewer têm somente SELECT.
O registrador privado `SECURITY DEFINER`, com `search_path=''`, aceita somente
check/derive/extract e EXECUTE de ingest. O registro de derivado+manifesto é atômico.
Triggers impedem o INSERT herdado de bronze de contornar o registrador para filhos
de resposta/derivação e caminhos reservados. SQL valida vínculos/metadata e não
afirma ler os objetos Storage; a correspondência de bytes é responsabilidade do host.

Depois de upload sem SQL, a retomada recomputa deterministicamente e chama
`putImmutable`; bytes conflitantes nunca são sobrescritos. Child íntegro retorna
`reused` sem runner. Ausência de derivado/child permite reconstrução local com os
mesmos IDs; ausência/corrupção da resposta bloqueia inclusive reuso. A resposta B
é sempre lida e autorizada novamente. Nenhuma recuperação chama o fornecedor.

## Evidência executada

`node node_modules/vitest/vitest.mjs run src/catalogo/runtime.test.js src/catalogo/extraction/firecrawlHtml.test.js`:
**125/125 PASS**, 17/11/2026 13:10 UTC. Inclui entrada/status/contentType/URL,
vazio/surrogates/limite UTF-8, rawHtml exclusivo, identidade, recuperação/corrupção
e preservação dos diagnósticos `HTML_ENCODING`, `HTML_LIMIT`, `HTML_INVALID`.

`node scripts/verify-catalogo-firecrawl-html.mjs`: **18/18 PASS**,
17/11/2026 13:10:31 UTC. Evidência privada:
`.catalogo-local/firecrawl-html/verification.json`. Usa dez migrations em banco
descartável, logins realmente restritos e Storage local real. Confere grants/RLS,
payload/manifesto/vínculos, concorrência de dois runs com um parser, crash/retry,
objetos ausentes/corrompidos, expiração antes/durante upload, revogação do alvo,
fornecedor e grant antes/durante parsing e locks durante ambos os uploads,
cancelamento de run B/run de extração/tarefa e finalização pelo runtime.

A resposta real foi lida por replay B autorizado no Storage, sem confiar no arquivo
donor como autorização. Envelope: 372383 bytes, SHA
`c0b1d4084d8a7006b029f5cd664830d1638ec9a48f613bcec5ab37e72bc33d33`.
HTML: 350684 bytes, 349525 unidades UTF-16, SHA
`2aea702eb7a9f19767b70b467e861f1c93242ce703de33715b92b4f88c8fb5e8`.
Duas execuções no container aprovado produziram resultado canônico idêntico:
10197 nós e 482 links. Foram conferidos textos e amostra de localizadores ao HTML.
O segundo uso íntegro não executou runner. O teste descartável limpou seu banco
e 49 caminhos Storage; preservou as nove migrations instaladas, os dois manifestos
de imagens, reservas/tentativas/orçamento e contagens principais 5215 candidatos,
zero veículos/observações/gold. Chamadas externas/pagas: **zero**.

As regressões B e C foram reexecutadas pela sessão principal em 17/11:
B **38 PASS**, C **44 PASS**. C corrigiu somente uma fixture que colocava UUID
hifenizado em referência textual e disparava o detector de credenciais; nenhum
SQL histórico foi alterado. Harness **full PASS** em 17/11/2026 13:12:19 UTC:
pipeline 946 PASS/8 skip, backend 81 PASS, frontend 56 PASS e Harness 243 PASS.
Revisões funcional e de segurança independentes: **PASS**, sem findings restantes.
O diagnóstico HTML reportado na revisão foi corrigido e coberto por três testes
de dispatch antes do gate final. A instalação e operação principal são posteriores
a esses gates; a evidência descartável acima permanece separada dessa operação.

O resultado é um índice HTML com procedência incompleta. Não produz candidatos,
silver semântico ou gold e não fecha R09–R12, fabricante semântico ou piloto50.

## Instalação e operação definitiva local

Após full/reviews aprovados, o wrapper `supabase-local.mjs migrate` instalou a
décima migration somente no Supabase local. O helper operacional ignorado executou
CLI `firecrawl-html-enqueue`/`extract`, inspecionou os objetos reais e repetiu em
outro run. **PASS em 2026-11-17T13:23:46.757Z**, com `reused:true` e mesmos IDs.

- Derivado: `924571cc-fc65-437f-85b4-28aa8ff47109`,350684bytes, SHA2aea702…fb5e8.
- Extração: `12828d33-f0ec-433b-8718-ba688eaa92f2`,2822981bytes,
  SHA `6fab715691a9fa37ba1097af51903f300951f23d3ae28b69cbea07674a0254d2`.
- Resultado:10197nós/482links, proveniência incomplete; artefatos e objetos18→20.
- Preservados:5215candidatos,0veículos/observações/gold/usuários; fontes, grants,
  orçamento e tentativas/reserva paga exatamente iguais ao baseline.
- Consumo deste bloco:0; piloto continua1reconciliado/999restantes no teto1000.

Evidência privada `.catalogo-local/firecrawl-html-operation/verification.json`;
operação não é validação de produção nem aprovação integral da etapa4.
