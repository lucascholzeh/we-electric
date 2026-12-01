# Firecrawl — condições do fornecedor para respostas privadas

Revisão documental em **2026-11-16**. Escopo: Firecrawl hospedado, página
pública oficial do INMETRO já autorizada, preservação privada da resposta API
e replay offline do bloco B. Nenhuma licença de fabricante foi reavaliada.

## Evidência oficial consultada
1. [Terms of Service](https://www.firecrawl.dev/terms-of-service), revisão
   **2026-10-07**: §1 descreve extração de páginas para uso em aplicações de IA.
   §§4 e 7.a preservam a responsabilidade por direitos/conteúdo de terceiros.
   §§5.d.1–2 condicionam uso comercial e reprodução dos Services à autorização
   expressa. §8.c ressalva conteúdo gerado pelo usuário; §8.d trata conteúdo
   publicado pelo usuário, sem definir claramente respostas de scraping como
   pertencentes a ele. Não foi localizada concessão expressa específica para
   retenção privada integral do envelope API. A finalidade da API favorece o
   uso dos resultados, mas isso é interpretação, não licença inequívoca.
2. [Privacy Policy](https://www.firecrawl.dev/privacy-policy), revisão
   **2024-12-26**: §4 inclui informação coletada para clientes e usos para
   prestação do serviço, cache/indexação; §4.6 prevê retenção de informação
   pessoal até solicitação escrita de remoção, sem calendário recorrente;
   §4.7 informa armazenamento nos EUA e possível trânsito por outros países.
   **Não informa prazo exato para conteúdo extraído/respostas no modo comum.**
   Não extrapolar a regra de informação pessoal para um TTL universal.
3. [Zero Data Retention](https://www.firecrawl.dev/blog/zero-data-retention),
   publicação **2026-10-19**: ZDR para scrape depende de Enterprise e habilitação
   da equipe; nesse modo o conteúdo é descartado após a requisição. Esse anúncio
   não prova ZDR nesta conta nem define retenção do modo comum. Nenhum prazo
   de outro endpoint foi atribuído ao scrape.

Consulta: uma busca para localizar URLs e quatro aberturas primárias gratuitas;
sem API/CLI autenticada, créditos, credenciais, banco ou contato externo.
Páginas de preço, scrape, parse e segurança não foram reabertas.

## Resultado para o reviewer
O processamento normal pelo fornecedor é coerente com o serviço descrito.
A [autorização vigente](./firecrawl-autorizacao-20261116.md) já aceita hospedagem
e navegação remota em páginas públicas oficiais, com teto de 1.000 créditos,
sem compras/recargas e sem repetição de cobrança incerta. Não pedir novamente
essa decisão. Retenção comum sem TTL publicado deve ficar explícita; ausência
de ZDR não cria requisito novo nem revoga essa autorização do usuário.

**Conclusão revisada para o piloto interno:** a ausência de cláusula específica
para cada output não constitui bloqueio adicional à captura privada autorizada.
O uso documentado de salvar resultados fundamenta essa interpretação limitada.
As restrições gerais dos termos permanecem; não se afirma que Services exclua
sempre outputs, nem que autenticar a conta conceda direitos comerciais irrestritos.
O canário de uma página INMETRO, auditoria e replay privados não reproduzem a
plataforma nem revendem a API. A revisão não exige contrato novo ou compra.
Não houve garantia jurídica nem cadastro de fonte/autorização.

Guardar envelope em Storage privado para integridade/replay não equivale a
publicar documentos extraídos, revendê-los ou adquirir direitos de seus autores.
A autorização do alvo continua separada; este texto não amplia suas permissões.
`storeInCache=false` não comprova descarte de logs, backups ou dados no fornecedor.

## Textos propostos para os campos de revisão
Modelos documentais; o reviewer registra o escopo limitado e os termos aplicáveis.

**`processing_reference`:**
"Revisão 2026-11-16: processamento hospedado da página pública oficial INMETRO
delimitada em target_source_id, aceito pelo usuário em
docs/catalogo/firecrawl-autorizacao-20261116.md. Descrição do serviço e limites:
https://www.firecrawl.dev/terms-of-service (2026-10-07, §§1, 4, 5.d, 7.a).
Uso privado de outputs em arquivo documentado em https://github.com/firecrawl/cli
(README, scrape, Save to file; consultado em 2026-11-16); interpretação limitada
ao piloto interno, sem revenda da API ou publicação dos documentos."

**`provider_retention_reference`:**
"Revisão 2026-11-16: modo hospedado comum; TTL de conteúdo/respostas não
especificado nas páginas examinadas. Condições:
https://www.firecrawl.dev/privacy-policy (2024-12-26, §§4.6–4.7).
ZDR não comprovado nem exigido neste escopo; configuração especial descrita em
https://www.firecrawl.dev/blog/zero-data-retention (2026-10-19).
Não inferir retenção de flags HTTP; preservar privadamente conforme autorização
do alvo e condições aplicáveis do fornecedor revisadas separadamente."

No cadastro de B, `target_source_id` e `provider_source_id` identificam fontes
distintas; fornecedor usa `source_key='firecrawl'`. `target_terms` e
`provider_terms` devem copiar exatamente os termos aprovados em `bronze.sources`.
Ambas as fontes precisam de retenção aprovada; nova condição exige nova versão
de `response_authorizations`, conforme [contrato B](./etapa3-respostas.md).

## Adendo — armazenamento previsto pelo cliente oficial, 2026-11-16
O [README oficial da CLI](https://github.com/firecrawl/cli#scrape---scrape-urls)
documenta `-o`/`--output` para salvar Markdown/JSON e gravação automática de
resultados de múltiplas URLs. É evidência de uso pretendido de outputs em disco,
não uma licença para copiar software, revender SaaS ou redistribuir terceiros.
Isso corrige a conclusão inicial que tratava a falta de licença específica do
envelope como impedimento. O canário mantém `provenanceStatus='incomplete'`;
ampliação comercial/redistribuição exige avaliação própria do novo escopo.
