# Etapa 4 — rota Firecrawl para PDF de fabricante

Análise técnica delimitada em **2026-11-17**. Estado: **NÃO EXECUTADO**.
Esta entrega altera somente este documento: nenhuma chamada Firecrawl autenticada,
consulta/mutação de banco, nova tentativa Toyota, chave, migration ou parser executado.
Foram consultadas três páginas oficiais gratuitas, incluindo a representação Markdown
da mesma referência Scrape para ler seus atributos OpenAPI. Não houve pesquisa adicional
de licença. A autorização presencial de fichas de 17/11 e o teto hospedado de 1.000,
sem recargas, permanecem aceitos.

## Resultado e evidência HTTP v2

Há suporte documental a retorno binário codificado, além de extração/OCR, mas **não há
garantia documental do campo PDF retornado pelo perfil C exato**.

Fontes primárias consultadas em 2026-11-17, sem data de revisão exibida nas páginas:

- [cURL Source of Truth](https://docs.firecrawl.dev/agent-source-of-truth/curl):
  confirma `/v2/scrape`, formatos e controles de parsers; a lista de campos comuns
  não determina o payload PDF da combinação fechada de C.
- [Document Parsing](https://docs.firecrawl.dev/features/document-parsing): descreve
  detecção por extensão/content-type e extração de documentos em Markdown,
  incluindo PDFs textuais e digitalizados/OCR. Isso não prova preservação binária.
- [Scrape](https://docs.firecrawl.dev/api-reference/endpoint/scrape), inclusive seu
  [OpenAPI em Markdown](https://docs.firecrawl.dev/api-reference/endpoint/scrape.md):
  `parsers:[]` desliga parsers e documenta PDF em base64 por 1 crédito/documento.
  O schema define `data.rawBase64` como corpo HTTP original em base64 simples,
  sem prefixo data URI, **quando `rawBase64` consta em `formats`**; MIME fica em
  `data.metadata.contentType`. `rawHtml` descreve HTML. `actions.pdfs` corresponde
  a PDFs gerados por ações, não ao arquivo da origem.

A referência de parsers não fixa onde aparece base64 quando o único formato pedido
é `rawHtml`. Não é correto preencher essa lacuna assumindo `data.rawHtml`,
`data.rawBase64`, um campo em metadata ou uma conversão HTML→PDF. O corpo binário
documentado chega dentro de JSON/base64; não é um download direto local do fabricante.

A pergunta observável é: **um PDF público servido pela Toyota, solicitado pelo perfil
C v2 intacto, produz algum campo contendo os bytes PDF, com qual nome, encoding e
metadata verificáveis?** Há ainda a possibilidade de recusa HTTP, bloqueio remoto,
HTML de erro ou resposta sem bytes recuperáveis. Documentação não comprova que
Firecrawl conseguirá acessar as URLs que falharam na aquisição nativa.

## Perfil já autorizado e escolha do experimento

O [contrato C](./etapa3-coordenador-contrato.md) permite preservar PDF inesperado no
envelope, mas proíbe decodificação/derivação automática. Portanto uma captura única
para inspeção cabe no perfil vigente; não exige mudar o perfil só para observar
esse comportamento. Não se declara uma rota PDF funcional antecipadamente.

Request permanece exatamente:

```json
{
  "url": "https://media.toyota.com.br/18601352-66bd-4d30-865c-c0b0344be76f.pdf",
  "formats": ["rawHtml"],
  "parsers": [],
  "proxy": "basic",
  "timeout": 60000,
  "maxAge": 0,
  "storeInCache": false,
  "skipTlsVerification": false,
  "redactPII": false
}
```

Endpoint único: `POST https://api.firecrawl.dev/v2/scrape`. O candidato é a ficha
Corolla 2026 já identificada em [fontes Toyota](./etapa4-toyota-fontes.md).
Corolla Cross MY26 (`https://media.toyota.com.br/ec6c63c4-38ae-4b47-a411-28386ed83cb9.pdf`)
permanece fora desse primeiro experimento. Não refazer as quatro tentativas nativas
com `DOWNLOAD_STATUS`, nem trocar proxy, TLS, login, actions ou URL por heurística.

Pedir `formats:['rawBase64']` seria uma **mudança do contrato e perfil**, porque o
builder/contexto/SQL exigem v2 exato. Essa alternativa tem campo documentado, mas
precisa de versão posterior revisada, compatibilidade de replay e verificação de
custo/configuração antes de qualquer envio. Não é uma opção livre do canário C.
Ativar parser PDF remoto seria outra alteração e introduziria cobrança por página;
não faz parte desta proposta.

## Fontes, termos e novo grant sem quebrar INMETRO

Evidência local: `acquisition/response.js` exige fornecedor `sourceKey='firecrawl'`,
alvo distinto, retenção e termos; `guard_response_authorization` e
`lock_response_authorization`, da migration B `20261116131915`, comparam os termos
do grant/contexto aos termos atuais de ambas as fontes. Alterar `bronze.sources.terms`
do fornecedor invalida essa igualdade para o replay INMETRO já preservado.

O texto atual do fornecedor, conferido no helper e snapshots privados existentes,
descreve captura/replay de uma página INMETRO no piloto de 16/11. Essa descrição local
não é uma condição publicada pelo fornecedor limitando tecnicamente a API ao INMETRO.
Os [termos revisados do fornecedor](./etapa3-firecrawl-condicoes-provedor.md) já
distinguem processamento/retensão de autorização do alvo e aceitam captura privada.
O registro anterior não autoriza Toyota por si só; tampouco deve ser reescrito para
parecer ter autorizado Toyota retroativamente.

**Decisão proposta ao reviewer:** registrar uma nova autorização dual, para a fonte
Toyota existente e a mesma fonte `firecrawl`, com cópia exata dos termos atuais de
ambas. A nova `processing_reference` explicita que a menção INMETRO é o histórico
da revisão inicial, que a nova operação é o canário Toyota delimitado acima e que
o fundamento do alvo é [a declaração de 17/11](./autorizacao-fichas-usuario-20261117.md),
com hospedagem já aceita em [16/11](./firecrawl-autorizacao-20261116.md).
Isso é uma decisão expressa nova do reviewer por alvo, não interpretação automática
do ingest nem concessão implícita pelo saldo. A `provider_retention_reference`
mantém o modo comum/TTL não especificado e ausência de alegação ZDR.

Esse registro cabe no modelo atual: B fixa snapshots de termos e referências do
grant, sem exigir reescrita da fonte do fornecedor. Preservar grant/contexto/termos
INMETRO e seus artefatos. Nenhum alias de fonte, nova conta, nova chave, ampliação
de privilégios SQL ou alteração de `retention_allowed` por conveniência. Registrar
a decisão proposta é trabalho operacional posterior, somente pelo papel reviewer;
esta análise não gravou ou aprovou uma linha no banco.

## Sequência mínima antes e depois do único envio

1. O root encerra o blackout de mutações do principal e confere o baseline vigente.
   Baseline informado nesta delegação: dez migrations, 22 artefatos, 5.215 candidatos,
   zero gold; ledger Firecrawl com 1 usado e 999 restantes. Estes números são contexto,
   não uma nova medição desta análise. Não resetar ledger nem política.
2. Conferir política ativa/cap/suspensão, capacidade disponível atual e ausência de
   extras obrigatórios da conta; registrar referência verificável já disponível.
   Conferir antecipadamente como obter evidência individual de cobrança por
   URL/instante/ID. Saldo e preço tabelado não substituem essa evidência.
3. Reviewer registra o grant dual explícito acima; validar URL/allowlist e fontes
   vigentes, request fechado, lease e cancelamento pelos gates existentes. Sem gate,
   não enviar. Não pedir ao usuário novamente autorização de fichas ou hospedagem.
4. Enqueue pelo coordenador C autorizado, `maxAttempts=1`, limite operacional 1.
   Commitar contexto e reserva de **1 request / 1 crédito** antes de qualquer byte
   do POST; revalidar antes do dispatch. Só o criador da reserva pode enviar.
5. Preservar HTTP/JSON completo em B, inclusive erro, bytes/hash/horário/contexto;
   manter `provenance_status='incomplete'`. Após dispatch, reserva fica incerta até
   revisão independente. Timeout ou persistência incompleta nunca causam novo POST.
6. Inspecionar por replay B autorizado, registrando nomes/tipos/comprimentos/hashes
   dos campos e metadata, sem imprimir base64 integral nem tratar conteúdo como
   instrução. Não executar bridge HTML/PDF, não gerar documentos nesta inspeção.
7. Reviewer reconcilia o custo real com evidência individual vinculada à reserva e
   ao SHA da resposta. Se comprovado 1, registrar charge1; sem prova, manter hold1
   incerto. Resultado de conteúdo e cobrança são independentes. Nenhum retry incerto,
   segundo alvo, compra ou recarga.

`paidOutcome` hoje requer `rawHtml` não vazio para sucesso C. Resposta somente com
`rawBase64` não passa esse critério: a captura pode estar íntegra e a cobrança ser
confirmada, mas o fechamento atual é `failed`, com diagnóstico claro de limitação
do contrato. Não fabricar `rawHtml`, não converter PDF em HTML para satisfazer o
helper nem mudar o critério durante o experimento. Também `succeeded` em C não
comprova PDF válido: a inspeção específica continua necessária.

## Ponte PDF posterior, condicionada a bytes concretos

Somente se o canário demonstrar um campo base64 com PDF íntegro, especificar e
revisar uma receita offline privada `response → derived PDF → extraction`.
A [ponte HTML](./etapa4-firecrawl-html-contrato.md) não serve para isso: exige
`text/html` e campo `$.data.rawHtml`. O persistidor PDF existente aceita original;
não cadastrar derivado como original para fazê-lo passar.

Contrato futuro mínimo: replay B autorizado e íntegro; HTTP200/success=true,
status do alvo aceitável, MIME PDF e URLs coerentes com o contexto aprovado;
JSONPath fixo demonstrado, versão da receita e encoding explícito. Base64 deve ser
validado estritamente, com comprimento previsto antes de alocar, padding/canonicalidade
e round-trip; sem buscar campos por tentativa, reparos, data URI presumida ou HTML→PDF.
Conferir assinatura `%PDF-` e estrutura pelo parser PDF aprovado; assinatura isolada
não basta. Envelope B continua limitado a 50 MiB, incluindo expansão base64; o limite
do PDF decodificado não permite ultrapassar o limite do envelope.

Manifesto determinístico liga response ID/SHA, JSONPath, receita, PDF SHA/bytes,
alvo/fornecedor/grant/termos e descriptor do parser. Filho `kind=derived`,
`media_type=application/pdf`, parent=response, atribuição ao alvo, privado e
`provenance_status=incomplete`; datas/edição ausentes não são inventadas.
O arquivo contém bytes recuperados via fornecedor, sem afirmar identidade com um
original baixado diretamente da Toyota. Parser local isolado aprovado, sem rede,
mantém limites de páginas/recursos e cria extração filha; nenhuma promoção semântica
ou silver/gold automática.

Implementação posterior precisa de guarda/persistência próprios para a cadeia PDF,
revalidação das duas fontes e grant em replay/commit, armazenamento imutável e reuso
determinístico sem fornecedor. Validar em banco descartável os casos de corrupção,
revogação, cancelamento, concorrência e recuperação, com zero rede paga. Esta análise
não autoriza derivação automática pelo C nem declara essa ponte implementada.

Se o canário não trouxer bytes PDF, preservar a evidência e encerrar a tentativa.
O resultado passa a orientar a decisão técnica sobre um contrato explícito rawBase64;
não transforma ausência de evidência em permissão para repetir ou improvisar formato.
