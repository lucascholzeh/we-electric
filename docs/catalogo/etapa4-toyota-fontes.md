# Toyota: descoberta delimitada de fichas técnicas

Data da consulta: 17/11/2026 (America/Sao_Paulo).

Escopo: até dois documentos candidatos, Corolla e Corolla Cross brasileiros, com versões híbridas e ciclo explícito. A autorização presencial de uso de todas as fichas, registrada pelo usuário em 17/11, permanece válida. Esta etapa realizou apenas pesquisa web gratuita; não executou Firecrawl CLI/API, aquisição, escrita no banco ou alteração do inventário.

## Candidatos

| Modelo | Documento exato no host oficial | Ciclo e versões vistos no conteúdo indexado |
| --- | --- | --- |
| Corolla | [Ficha técnica Corolla 2026](https://media.toyota.com.br/18601352-66bd-4d30-865c-c0b0344be76f.pdf) | Cabeçalho identifica Corolla 2026. Colunas híbridas: Altis Hybrid Premium e GLi Hybrid; combustão: Altis Premium e XEi. |
| Corolla Cross | [Ficha técnica Corolla Cross MY26](https://media.toyota.com.br/ec6c63c4-38ae-4b47-a411-28386ed83cb9.pdf) | Cabeçalho identifica MY26. Coluna híbrida: XRX Hybrid; combustão: XRX, XRE e XR. |

Os ciclos acima são indícios vindos dos cabeçalhos indexados, não do nome do arquivo ou da data estimada pelo buscador. Ano-modelo, ano de fabricação, versões e classificação HEV só poderão ser avaliados como identidade documental a partir do original obtido pelo pipeline; o índice não valida esses campos.

O host dos dois candidatos é `media.toyota.com.br`, subdomínio oficial Toyota. Não foi identificado outro host/CDN de destino. Não foi possível confirmar nesta consulta que as páginas de modelo apontam atualmente para esses UUIDs específicos. Portanto, são candidatos oficiais indexados, não substituições documentalmente equivalentes às fichas antigas nem garantia de edição vigente em novembro de 2026.

## Evidência e limites de acesso

- A busca gratuita retornou conteúdo indexado dos dois documentos, incluindo cabeçalhos, versões e tabelas técnicas.
- A tentativa de abertura de cada PDF pela ferramenta web retornou `403 Forbidden`; isso descreve apenas essa ferramenta e não antecipa o resultado do pipeline nativo.
- As páginas oficiais [Corolla](https://www.toyota.com.br/modelos/corolla) e [Corolla Cross](https://www.toyota.com.br/modelos/corolla-cross) também retornaram `403 Forbidden` na abertura web. São referências de modelo; o vínculo HTML com os dois PDFs não foi verificado.
- A extensão indica PDF, mas `Content-Type`, tamanho em bytes, número de páginas, hash, data da revisão e cabeçalhos HTTP completos não foram verificados.
- A leitura do índice de busca não é aquisição bronze nem prova da disponibilidade direta dos bytes. Nenhum corpo de PDF foi salvo nesta etapa.
- Não houve contorno de bloqueio, login ou repetição das duas aquisições antigas que já registraram `DOWNLOAD_STATUS` no pipeline. Esta consulta não determina se aquelas URLs antigas respondem 404 ou 403.

## Próxima ação

Os dois endereços estão prontos para registro como novas seeds, usando o host Toyota já permitido e a autorização do usuário já cadastrada. Executar no máximo uma aquisição nativa autorizada por URL, mantendo a origem oficial e registrando a resposta efetiva. Se forem acessíveis, preservar bytes e hash antes de extração, validar tipo/tamanho/páginas e confirmar o cabeçalho e as versões no próprio PDF. Se o fluxo também receber 403, registrar o bloqueio e encerrar a tentativa sem bypass de TLS/WAF ou Firecrawl pago. O resultado deste levantamento não autoriza promover conteúdo indexado diretamente a bronze ou silver.
