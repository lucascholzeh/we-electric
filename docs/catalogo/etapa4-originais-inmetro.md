# Etapa 4 — originais INMETRO: conferência limitada

Consulta: **2026-11-03**, avaliação de fontes Astra High. Escopo: índice e dois recursos PDF já inventariados em `we-electric-data/src/catalogo/sources.json`. Consulta web pública gratuita; skills Firecrawl/Scrape lidas, chamadas pagas suspensas conforme plano. Nenhum corpo foi adquirido para o workspace/bronze, nenhuma fonte registrada no banco e nenhum parser executado nesta conferência.

## Decisão de retenção

Permanece aplicável a decisão operacional `original_private_copy_with_attribution_subject_to_document_notice`: adquirir e preservar privadamente o PDF original, com atribuição ao INMETRO, título, URL, data da captura e referência à licença. O [índice oficial](https://www.gov.br/inmetro/pt-br/assuntos/regulamentacao/avaliacao-da-conformidade/programa-brasileiro-de-etiquetagem/tabelas-de-eficiencia-energetica/veiculos-automotivos-pbe-veicular), rodapé após redes sociais, continua declarando CC BY-ND 3.0 para o conteúdo do site. O [resumo da licença](https://creativecommons.org/licenses/by-nd/3.0/deed.en), seções de permissões, condições e avisos, admite cópia/compartilhamento com atribuição e restringe distribuição de material modificado; não oferece garantias sobre todos os direitos necessários.

**Evidência negativa limitada:** no texto extraído pela ferramenta web dos dois PDFs, buscas por `direitos`, `reprodução`, `licença` e `copyright` não encontraram ocorrências. Cabeçalhos e encerramentos textuais examinados não mostraram aviso incompatível. Isso registra ausência de aviso divergente observado, não prova jurídica de inexistência de restrições nem revisão visual exaustiva. A decisão se apoia na licença afirmativa do índice, não somente nessas buscas. Eventual aviso divergente nos bytes efetivamente capturados exige revisão; manter esse resultado associado ao hash da futura captura.

Continua fora desta decisão a redistribuição dos originais pelo projeto e a publicação/relicenciamento de derivados. A conservação privada do original não resolve automaticamente o tratamento de fatos normalizados, que permanece uma decisão separada.

## Recursos e evidência para leitura

### 2026

- [URL de download inventariada](https://www.gov.br/inmetro/pt-br/assuntos/regulamentacao/avaliacao-da-conformidade/programa-brasileiro-de-etiquetagem/tabelas-de-eficiencia-energetica/veiculos-automotivos-pbe-veicular/mascara-pbev-2026_19_jan-rev01.pdf/@@download/file): abriu como PDF, **9 páginas**.
- Índice, bloco do 18º ciclo: título `Tabela PBEV 2026_25_AGO.pdf`, atualização **31/08/2026 10h16**, tamanho listado 3308 KB. Esses metadados não substituem a captura.
- PDF, página 1, topo: edição **2026**, atualização interna **14/ago/26**. Preservar separadamente título, caminho e data interna.
- Página 1, cabeçalhos/legendas: consumo urbano, rodoviário e combinado por combustível em km/l; modo elétrico em km/l equivalente, consumo energético em MJ/km e autonomia elétrica em km. Combustíveis da legenda: etanol, gasolina, flex e diesel. Linhas elétricas também trazem código E; linhas Onix ALC trazem E100. Portanto o código isolado não basta para interpretar combustível/propulsão.
- Página 1, campos de identidade: categoria, marca, modelo, versão, motor e tipo de propulsão. Não há coluna explícita de ano-modelo individual no cabeçalho observado; **2026 identifica a edição**, sem resolver ano-modelo de cada linha. A mesma estrutura reaparece na página 9.

### 2013

- A [URL de download inventariada](https://www.gov.br/inmetro/pt-br/assuntos/regulamentacao/avaliacao-da-conformidade/programa-brasileiro-de-etiquetagem/tabelas-de-eficiencia-energetica/veiculos-automotivos-pbe-veicular/veiculos-leves-2013/@@download/file) retornou timeout na ferramenta web, inclusive pelo link do índice.
- O [mesmo recurso oficial sem o sufixo de download](https://www.gov.br/inmetro/pt-br/assuntos/regulamentacao/avaliacao-da-conformidade/programa-brasileiro-de-etiquetagem/tabelas-de-eficiencia-energetica/veiculos-automotivos-pbe-veicular/veiculos-leves-2013) abriu como PDF de **18 páginas**. É um fallback observado, não prova de identidade binária com outra captura.
- Índice, bloco de 2013: arquivo `veiculos_leves_2013.pdf`, 786 KB, atualização da listagem **03/01/2025 11h27**.
- PDF, página 1: edição **2013**, data e última atualização **12/12/2013**. O campo de filtro de modelo abrange todos; não é ano-modelo por veículo.
- Páginas 1 e 18, cabeçalhos: etanol/gasolina/flex; consumo cidade/estrada separado por combustível em km/l, energia em MJ/km e emissões em g/km. A página 1 informa ensaio conforme NBR 7024, com ajuste para uso comum e variação conforme condições de uso.
- Página 1, linhas Fiat Uno: nomes de versão quebram em várias linhas. Página 18 ainda contém registros e termina com paginação; não é apêndice descartável.

## Encaminhamento para fixtures e parser

1. Usar o coletor direto existente com HTTPS, host exato `www.gov.br` e prefixo `/inmetro/`; validar redirecionamentos/IP conforme política. O fallback de 2013 cabe nessa política, mas deve conservar URL solicitada e final próprias. Não contornar timeout por serviço pago.
2. Registrar horário, resposta HTTP, MIME, bytes, hash e páginas reais. As contagens acima são observações web; limites de 50 MiB/500 páginas continuam obrigatórios na aquisição. Salvar metadados de atribuição/licença junto ao original privado, mantendo conteúdo extraído separado.
3. Preparar fixtures independentes por layout/edição. Associar cada valor a página, posição/linha original, cabeçalho, unidade e combustível. Não achatar cabeçalhos múltiplos nem transformar marcadores de ausência em zero. A confirmação da geometria deve ocorrer no PDF capturado antes de aceitar mapeamentos automáticos.
4. Ano da edição não deve preencher automaticamente `ano_modelo`. Rótulo genérico de híbrido também não resolve HEV/MHEV sem evidência adicional. Manter identidade pendente quando necessário.
5. Nenhuma equivalência foi estabelecida entre esses PDFs e XLSX locais convertidos. Vincular um derivado exige evidência da revisão e transformação; coincidência de ano/nome não basta.

Esta nota permite prosseguir com a aquisição privada controlada dos dois originais e a preparação do parser, dentro do escopo já aprovado. Não modifica o inventário, amplia allowlists ou libera publicação.
