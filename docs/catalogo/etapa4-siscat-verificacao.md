# Etapa 4 — verificação delimitada PDA/SISCAT

Data das tentativas: **12/11/2026**. Decisão: **`newSourceEnabled: false`**.

Objetivo: verificar se a pista histórica PDA/SISCAT demonstra recurso aberto com associação conjunta de versão e ano-modelo, procedência e condições para retenção privada do original.

## Escopo executado

Lidos o levantamento `etapa4-identidade-dados-abertos.md` e os requisitos pertinentes de `plano-oficial.md`. Skill Firecrawl consultada; prevaleceu a suspensão do conector pago. Usada somente leitura web gratuita (`web.run`), com **duas tentativas oficiais totais**, sem buscas.

Não houve aquisição de dataset para disco/Storage, consulta individual de veículo, conta, contato, API, contorno de acesso, Firecrawl pago, alteração de pipeline/banco ou habilitação de fonte. O único artefato criado é este registro.

## Resultado primário observado

| Tentativa | URL exata e operação | Resultado da ferramenta |
|---|---|---|
| 1 | `open` — https://www.gov.br/transportes/pt-br/acesso-a-informacao/dados-abertos/PDA_Minfra20222023Finalpublicada2.pdf | Retornou **HTML**, 27 linhas, não o texto do PDA. Página intitulada pelo nome do PDF, criada em 10/04/2023 às 12:17, com link direto ao anexo de 1,31 MB. |
| 2 | `click` no link 4 da página anterior — https://www.gov.br/transportes/pt-br/acesso-a-informacao/dados-abertos/PDA_Minfra20222023Finalpublicada2.pdf/%40%40display-file/file | **Internal Error; Failed to fetch; Cache miss**. Nenhum conteúdo do PDF foi entregue. |

A segunda tentativa foi usada no anexo oficial diretamente ligado porque a primeira entregou apenas sua página HTML. O orçamento de duas tentativas terminou; não foi aberto endereço alternativo ou site genérico.

## Granularidade e condições de uso

- **Observado:** página de apresentação de um documento, tamanho do anexo e data de criação da página. Essa data não é ano-modelo, fabricação ou homologação de veículo.
- **Não observado:** conteúdo do PDA, inventário SISCAT, recurso aberto, dicionário, registros, campos ou chave que associe versão a ano-modelo. Não se atribuem nomes de campos a partir de trechos indexados do levantamento anterior.
- **Licença observada:** o rodapé da página HTML declara Creative Commons Atribuição-SemDerivações 3.0 Não Adaptada. Isso documenta o aviso da página; não comprova licença de um dataset SISCAT ou autorização para reter suas respostas/originais.
- **Inferência limitada:** a página oficial estabelece a existência de um anexo identificado como PDA. Sua indisponibilidade nesta ferramenta não demonstra inexistência do arquivo ou da base, exigência de login, restrição jurídica ou falta de publicação por outros meios.

## Decisão e continuidade

**Evidência insuficiente por falha de acesso ao documento primário.** Não foram demonstradas nem a identidade conjunta exigida nem condições aplicáveis de preservação. Nenhuma fonte nova ou aquisição de dados fica autorizada por esta verificação.

A barreira é **evidência externa indisponível**, não um problema de raciocínio que justifique modelo de maior esforço. Não há recomendação de XHigh.

Em eventual janela autorizada, retomar somente a leitura do anexo oficial exato já identificado, caso esteja acessível. Após ler o PDA, seguir apenas recurso/dicionário diretamente apontado e exigir documentação de versão + ano-modelo e licença do recurso antes de propor aquisição. Se o plano só inventariar sistemas ou datas, encerrar a via sem presumir disponibilidade de dados abertos. Nenhum passo de engenharia foi habilitado agora.

Não repetir buscas de fabricantes/FIPE, contagens marginais RENAVAM, documentação de consulta individual ou buscas genéricas SISCAT para substituir o documento ausente. Não cruzar agregados separados nem transformar publicação, fabricação ou homologação em ano-modelo.

Os candidatos existentes continuam privados e pendentes por `IDENTITY_EVIDENCE_REQUIRED`; esta nota não cria vínculos canônicos, anos ou veículos confirmados.

## Adendo de 16/11/2026 — documento primário lido; inventário não fornece recurso direto

Este adendo supera exclusivamente a falha de acesso registrada em 12/11, preservada acima como histórico. O coordenador obteve o anexo oficial exato por download HTTPS aprovado e o leu com o parser PDF em Docker isolado; análise semântica feita sobre `pages.json`, saída já validada. **Não houve parser PDF no host, dataset de veículos, consulta individual, conta, compra, Firecrawl pago, escrita DB/Storage ou habilitação de fonte.** O arquivo local é evidência de pesquisa, não ingresso no catálogo bronze.

Anexo: [PDA MInfra 2022/2023 — arquivo oficial](https://www.gov.br/transportes/pt-br/acesso-a-informacao/dados-abertos/PDA_Minfra20222023Finalpublicada2.pdf/@@display-file/file). Documento aprovado em 30/12/2021, relativo ao biênio 2022/2023; isso não demonstra atualização dos dados em 2026.

Evidência local privada: `.catalogo-local/pda-research-2026-11-16T12-56-32-179Z/`.

| Artefato | Evidência |
|---|---|
| `original.pdf` | 1.368.948 bytes; SHA-256 `6f6cbe45bcf980850c544f07922564aff28377cf0f82cdc6488b397cd98d82e4` |
| `raw.json` | Saída isolada; 1.154.183 bytes; SHA-256 `c77ad0640395f4682d2dd41a9412a0e413ac44fa1a896d5e70df189ebb99a7e3` |
| `pages.json` | Texto organizado por página; 126.909 bytes; SHA-256 `90583de6a045342fb598561f1a047ff0037d3546d5a473c8da209e19ae9cbfcc` |
| `parse-verification.json` | Conclusão `2026-11-16T12:59:50.058Z`; 63 páginas; hash do original conferido; `newSourceEnabled: false` |

Leitura delimitada: páginas 40 e 52, trechos localizados contendo RENAVAM/SISCAT e referências/URLs; páginas 19 e 42 para contexto. Não se reproduziu integralmente o documento.

| Página física | Conteúdo observado | Consequência para o catálogo |
|---|---|---|
| 40, Quadro 1, sequência 70 | SENATRAN, CGSV/DSEG, RENAVAM/SISCAT, homologação de veículos; inclui empresas fabricantes/montadoras/importadoras/transformadoras/encarroçadoras, dados técnicos de veículos homologados, veículos de leilão/coleção/artesanais. Marca divulgação existente e periodicidade semestral. | Confirma inventário histórico de conjunto relevante. Não apresenta registros, esquema, identificadores, URL do recurso, licença específica ou ano-modelo associado à versão. |
| 40, sequência 69; 47 | RENAVAM/BIN, frota, menciona ano/modelo, fabricação e outros atributos. | É outra base/linha. Não se pode transferir sua descrição para SISCAT nem presumir chave de junção ou granularidade conjunta. |
| 52, Quadro 2 | Repete descrição de homologação SISCAT e valor 4,7. O cabeçalho da página 42 identifica o quadro como resultado de participação social e relevância média. | O número é prioridade percebida na consulta, não qualidade, completude ou licença dos dados. |
| 19; referências da 26 | Orientação de catalogação no portal federal e referências gerais de dados abertos. | A raiz `dados.gov.br` e o portal geral do Ministério não são links diretos para recurso ou dicionário SISCAT. Não foram abertos para expandir a pesquisa. |

Não foi identificada no texto examinado ligação direta a arquivo de dados, endpoint ou dicionário RENAVAM/SISCAT. **Zero leituras web adicionais** nesta interpretação; não se usou a margem de duas aberturas para portais genéricos. O texto descritivo não demonstra a associação conjunta marca/modelo/versão + ano-modelo, nem distinção suficiente de motor/transmissão. Também não demonstra licença específica de um recurso de dados. A definição geral de dados abertos no glossário da página 27 não identifica esse recurso nem substitui suas condições aplicáveis; o rodapé da página HTML tampouco concede licença automática a uma base diferente.

**Resultado vigente:** acesso ao PDA resolvido; conteúdo é inventário histórico sem recurso direto acionável neste recorte. Encerrar esta via delimitada. O bloqueio passa de documento primário inacessível para **recurso/esquema/condições específicos não demonstrados**. Não afirmar que SISCAT inexiste, esteja fechado ou nunca tenha sido publicado; o PDA registra divulgação histórica, mas não permite verificar a entrega atual.

Permanece `newSourceEnabled: false`. Nenhuma identidade, ano-modelo, atributo técnico ou permissão de fabricante pode ser criado a partir deste inventário. Uma eventual continuidade exige nova evidência concreta de recurso/documentação apropriada, sem repetir esta leitura ou buscas genéricas. Gates anteriores e candidatos locais permanecem inalterados.
