# Canário Toyota Corolla Cross MY26 — revisão individual

**Recomendação ao reviewer principal em 19/11/2026.** Atribuir **1 crédito** à reserva `856f4559-4aff-49fc-a91f-89cfca324689`. O fornecedor declarou esse inteiro no próprio corpo da resposta identificada abaixo. O resultado técnico pelo contrato C v2 é `succeeded`. A validação do documento PDF é uma etapa posterior.

## Evidência da operação de 18/11

O alvo escolhido pelo root foi a [ficha Corolla Cross MY26](https://media.toyota.com.br/ec6c63c4-38ae-4b47-a411-28386ed83cb9.pdf). O despacho começou às 12:59:30.631 UTC. O artefato registra aquisição às 12:59:36.464 UTC. Esta seleção consta no grant e no contexto da requisição e atualiza a seleção inicial do [estudo da rota](etapa4-firecrawl-pdf-rota.md).

| Registro | Valor conferido |
|---|---|
| Run / tarefa | `8de9a9ee-5f3c-4b6e-b525-5cea3415a567` / `13b796dd-75e6-476b-a90d-73320a0970f9` |
| Tentativa | `4af63566-d11b-4f34-b3e2-28f7843c995c`, 1 de 1 |
| Grant Toyota / Firecrawl | `8a3ae3fd-b8dc-4505-9add-15fd13e1da0f` |
| SHA-256 do contexto | `4d1337db1e217363b65c0b8931f60dfaea8da3c069b5e493c8e599ea788e4804` |
| Artefato B | `db012e77-0b76-4eda-b473-e0233750b0b1`, 2.222.525 bytes |
| SHA-256 do corpo da resposta | `84a185684e973931c72b1d12a7c20ae88970aed3cf5c609ac8922e06ec93d70e` |
| Identificador Firecrawl | `01a1eebd-c256-7587-a87c-e067b9a18364` |
| Situação da reserva no snapshot pós-despacho | `uncertain`, 1 reservado, `charged=null` |

A revisão leu os arquivos privados de `.catalogo-local/toyota-firecrawl-canary/`. O JSON compacto de `replay.json.payload` reproduziu o comprimento e o SHA-256 registrados para o corpo recebido. O SHA-256 do contexto foi recalculado sobre `JSON.stringify(responseState.context)` em UTF-8 e conferido com o modelo de aprovação. Os contextos do intent e da reserva coincidem, incluindo IDs das fontes, termos, grant, tentativa e pedido fechado. A base de autorização Toyota está registrada na [declaração de 17/11](autorizacao-fichas-usuario-20261117.md).

O contrato C v2 enviou `formats=["rawHtml"]`, `parsers=[]` e proxy `basic`. O endpoint respondeu HTTP 200 com JSON e `success=true`. Em `data.metadata`, ambas as URLs coincidem com o alvo autorizado, `statusCode=200`, `contentType="application/pdf"`, `proxyUsed="basic"` e `creditsUsed=1` acompanham o mesmo `scrapeId`. Essa declaração individual fundamenta a proposta `confirmed`, `actualCredits=1`. O documento registra a revisão independente para decisão do root. O snapshot usado contém 11 migrations, 23 artefatos, 23 objetos, 5.217 candidatos e zero veículos, observações e registros gold.

## Conteúdo efetivamente recebido

`$.data.rawHtml` é uma string ASCII de **2.222.152 caracteres** com SHA-256 `84a15c5fa5fa394c5c21a214f3c3d8d5f1784fd9c65395f13c25e60266436fd1`. A inspeção textual integral encontrou apenas o alfabeto base64 padrão, com comprimento múltiplo de quatro e padding final `==` com bits residuais canônicos. O prefixo `JVBERi0xLjQN` é compatível com um cabeçalho PDF 1.4. A representação é base64 simples, sem marcação HTML ou prefixo data URI. As únicas chaves em `data` são `rawHtml` e `metadata`.

O comprimento previsto do binário é **1.666.612 bytes**, calculado por `(2.222.152 / 4) × 3 − 2`. A revisão foi exclusivamente textual e offline. SHA do PDF, legibilidade, páginas e conteúdo técnico continuam por verificar. A identidade byte a byte com uma aquisição direta da Toyota também está indeterminada. A [ponte PDF offline](etapa4-firecrawl-pdf-contrato.md) define a validação e a atribuição adequadas.

## Fechamento pelo reviewer principal

Em 19/11/2026 às 13:15:40.695 UTC, a verificação privada `.catalogo-local/toyota-firecrawl-canary/verification.json` confirmou a reserva reconciliada com **1 crédito**, tarefa `succeeded`, finalização idempotente e zero tentativas processadas na verificação de repetição. Revisão `4347f285-7633-4009-a786-96ab2d3fda5a`. O piloto acumulou **2 créditos comprometidos e 998 disponíveis** no teto autorizado. A revisão persistida conserva reserva e artefato em campos estruturados. O excerto textual associa hashes de contexto e resposta, scrapeId, URL, proxy e custo da mesma requisição.
