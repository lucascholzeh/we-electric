# Contrato documental para o Volkswagen Fox 1.6l Total Flex

A edição traz uma configuração com transmissão manual de cinco marchas. O rodapé “Dados Oficiais: Fevereiro/ 2013” data os dados. Ano-modelo, ano de fabricação, acabamento, mercado, propulsão canônica e identidade do veículo seguem pendentes. [Fonte e contexto](etapa4-vw-fontes.md)

A autorização de uso privado deriva da confirmação presencial relatada pelo usuário em 17/11/2026. A inspeção local da aquisição registrou conclusão, um original, uma extração, uma página, 168 itens e zero chamadas pagas. [Declaração](autorizacao-fichas-usuario-20261117.md) · [Aquisição](etapa4-vw-aquisicao.md)

## Linhagem e limites

| Evidência | Valor vinculado |
|---|---|
| Fonte | `manufacturer/volkswagen`, UUID `6097a7b0-377f-4ced-b737-88e50e0a386c` |
| Original | `be70b03e-1a85-4837-a643-8a6b64c311e7`, 24.271 bytes, SHA-256 `50fd37d2c19bc3f36cd5cde0a8c29c07fb0982b7db90f90c95fcc662f313aec4` |
| Extração PDF nativa | `cedc8bb4-e588-4ea6-93f5-de3dde6cd930`, 37.220 bytes, SHA-256 `de90bffc148e570f1017a07ce327270a67acf29ebeab964b596da05e2fe08349` |
| Resultado canônico | `a42a2180ce974981ef14c2323067e739d1e450630fd5a4ac09f203114bd64c94` |
| Página 1 canônica | `d6d1ac63c84ff4ed8c9679dbf7a496abe424bed685370a4f8f12fe4eafc97a7c` |
| Mapa canônico | `32e8f1e893bd32ca7d5b9253f44bc7fbbc1036e7ec2173914bc5ac182f304ec4` |

O mapa fixa URL, descritor completo do extrator, hashes e geometria dos 168 itens, inclusive 43 espaços ou strings vazias. O adaptador proposto é `vw-native-pdf-candidates@1`. Divergência de linhagem, página, texto, transformação, largura, referência ou valor esperado impede a emissão. [Fixture privada de layout](fixtures/vw-fox-16-totalflex-dados201302-1p-v1-layout.json)

## Leitura e revisão

- Um candidato documental reúne 64 campos. Gasolina (E22) e Etanol (E100) são colunas da mesma configuração. Os índices 4/6 qualificam potência e torque. Os índices 80/82 qualificam as quatro linhas de desempenho.
- Cada valor mantém o cabeçalho, a célula completa e a seção. As 34 capturas decimais usam `decimal_pt_BR`, inclusive valores inteiros. Tanto o texto original quanto o valor normalizado são strings. Potência e torque preservam cada unidade impressa, a rotação e a norma NBR ISO 1585. Nenhuma soma ou conversão é autorizada.
- Distâncias, velocidades e marcha em ensaios de aceleração e retomada permanecem no cenário da própria linha. Ciclo é nulo. A capacidade do porta-malas conserva ISO 3832 (V210). Consumo e autonomia carecem de evidência.
- Medidas compostas de geometria e reboque mantêm as duas parcelas na célula original, com diagnóstico de comparabilidade. Os traços em suspensão e freios mantêm significado pendente. A nota de uso severo pertence à seção de manutenção. A extração não identifica por asterisco a linha a que ela se aplica.
- A política compartilhada é `manufacturer-documentary-v1`. Os campos têm domínio nulo e promoção `defer_only`. O revisor pode adiar ou rejeitar. Os identificadores canônicos ficam nulos. A migração 15 registra somente a rota via Firecrawl para esse fluxo compartilhado. Uma extensão de registro para a linhagem nativa depende de decisão posterior.

A revisão independente resolveu 354 grupos de referências (437 ocorrências de índices), verificou oito âncoras geométricas à parte, reconciliou os 125 itens com texto e conferiu os 168 itens e as 64 normalizações com zero divergências. O [parecer de qualidade](etapa4-vw-silver-qualidade.md) aprovou os dados. A correção da unidade de contagem substitui o número preliminar de 384; o mapa e seu hash permanecem inalterados.
