# Revisão independente dos dados do Volkswagen Fox 1.6l Total Flex

**PASS para os dados do contrato documental.** A comparação local entre o mapa e o envelope privado de extração PDF nativa cobriu a página inteira. [Contrato](etapa4-vw-silver-contrato.md) · [Mapa revisado](fixtures/vw-fox-16-totalflex-dados201302-1p-v1-layout.json)

| Verificação | Resultado |
|---|---|
| Linhagem | O envelope de 37.220 bytes identifica o original de 24.271 bytes. URL, IDs e digest do original conferem com o registro local de aquisição. Os digests recalculados do envelope, do descritor, do resultado e da página conferem. |
| Mapa | SHA-256 canônico `32e8f1e893bd32ca7d5b9253f44bc7fbbc1036e7ec2173914bc5ac182f304ec4`. Texto, matriz de transformação e largura coincidem nos 168 itens, inclusive 43 vazios ou com espaços. As oito âncoras geométricas conferem. |
| Referências | 354 grupos `pageNumber/itemIndexes` contêm 437 ocorrências de índices e cobrem os 125 itens com texto. Os campos respondem por 349 grupos e 430 ocorrências. As oito âncoras são contadas à parte. |
| Campos | Um candidato e 64 campos. A releitura dos cabeçalhos e células e a reaplicação das 34 capturas decimais e 30 normalizações textuais reproduziram todas as strings esperadas. |

Gasolina (E22) e Etanol (E100) identificam colunas da mesma configuração manual de cinco marchas. A posição dos valores confirma o alinhamento com os combustíveis do motor e do desempenho. Potência e torque mantêm as parcelas impressas em kW/cv e Nm/kgfm, a rotação de cada ensaio e a norma NBR ISO 1585.

Os quatro ensaios por combustível conservam velocidade, distância ou marcha conforme o cabeçalho de cada linha e a unidade de resultado correspondente. O ciclo permanece nulo. O porta-malas conserva 260 litros segundo ISO 3832 (V210). A ficha não evidencia consumo ou autonomia.

Diâmetro e curso, largura com e sem retrovisor, bitolas e limites de reboque conservam os pares e sua ordem impressa. Os traços na suspensão traseira e nos freios têm significado pendente. O único asterisco aparece na própria nota de uso severo, item 110. Sua associação a uma revisão específica permanece indeterminada.

Fevereiro de 2013 data os dados oficiais. Ano-modelo e ano de fabricação permanecem indeterminados. Acabamento, mercado, propulsão e identidade canônica permanecem pendentes. Os 64 campos têm domínio nulo e promoção `defer_only` sob `manufacturer-documentary-v1`.

A base de uso privado é a permissão presencial relatada pelo usuário em 17/11/2026. Esta revisão verificou os dados locais. [Declaração do usuário](autorizacao-fichas-usuario-20261117.md) · [Fonte e contexto](etapa4-vw-fontes.md)
