# Etapa 8 — evidências locais para o manifesto de 50 versões/anos

Em 26/11/2026, **três versões/anos têm evidência local suficiente para propor uma cota específica**, todas Toyota combustão/flex MY26. Uma quarta Toyota tem identidade confirmada e subtipo híbrido pendente. O principal reúne 37 artefatos e 5.229 ocorrências Silver. As quatro identidades Toyota têm 32 fatos publicados, oito por versão. A contagem do manifesto é por versão/ano distinta, mesmo quando vários documentos apoiam a mesma configuração. [Plano oficial](plano-oficial.md) · [Aceite integrado](etapa4-aceite-integrado.md) · [Publicação real](etapa5-gold-aceite.md)

| Cota | Meta | Com evidência para propor | Faltam com evidência |
|---|---:|---:|---:|
| Combustão/flex | 20 | 3 | 17, dos quais pelo menos 10 com ano-modelo anterior a 2015 |
| BEV | 15 | 0 | 15 |
| HEV | 5 | 0 | 5 |
| PHEV | 5 | 0 | 5 |
| MHEV | 5 | 0 | 5 |
| **Total** | **50** | **3** | **47** |

### Fichas de fabricante

| Marca | Ocorrências locais | Evidência reutilizável e lacuna |
|---|---:|---|
| Toyota | 4 | Corolla Cross MY26. A p9/i16–41 separa XRX Hybrid 1.8 flex de XRX, XRE e XR 2.0 flex sob o título “Combustão” (i23). Na p9/i59–77, a primeira coluna tem MG1/MG2 e as três seguintes partilham N/A. As páginas comerciais individuais e a revisão Silver sustentam mercado BR. Três ICE documentados. Para o híbrido, falta distinguir explicitamente HEV das demais arquiteturas no MY26 brasileiro. A classificação canônica da propulsão segue nula. [Mapa de identidade](etapa4-toyota-identidade-layout.md) · [Qualidade](etapa4-toyota-silver-qualidade.md) |
| Chevrolet | 2 | Trailblazer LTZ 2.8 Turbodiesel CTDI/GR6 e LTZ 3.6 V6/6L50, p1 e p4/i10–12,28–30,90–92. “2013” data a edição. Faltam ano-modelo e mercado de venda das duas configurações; São José dos Campos identifica fabricação. Zero para a cota histórica. [Qualidade](etapa4-fabricante-silver-qualidade.md) |
| Volkswagen | 1 | Fox 1.6l Total Flex manual de cinco marchas. Gasolina e etanol são colunas da mesma configuração. Faltam acabamento, mercado e ano-modelo. Fevereiro de 2013 data os dados técnicos. Zero para a cota histórica. [Fonte](etapa4-vw-fontes.md) · [Qualidade](etapa4-vw-silver-qualidade.md) |
| Fiat | 4 | Pulse e Fastback T200 Hybrid, cada um com Audace e Impetus. Rodas e massas distinguem versões. Faltam vínculo preservado de cada ficha ao índice de linha MY26, mercado BR e prova de arquitetura MHEV aplicável às versões. “Hybrid” e 12 V isoladamente deixam o subtipo em aberto. O comunicado do Pulse MY25 é pista para outra versão/ano, ainda sem anexo vinculado. [Índices e comunicados identificados](etapa4-fiat-fontes.md) · [Qualidade](etapa4-fiat-silver-qualidade.md) |
| BYD | 3 | Dolphin elétrico com bateria de tração e recarga AC/DC; a capa identifica somente Dolphin. King DM-i plug-in tem GL e GS em colunas próprias. Faltam ano-modelo e vínculo ao mercado de venda para as variantes; também falta comprovar o acabamento do Dolphin. A revisão 09/07/2026 e a fabricação nacional do King têm outros significados. [Fontes](etapa4-byd-fontes.md) · [Contrato e localizadores](etapa4-byd-silver-contrato.md) · [Qualidade](etapa4-byd-silver-qualidade.md) |

### Linhas INMETRO

Os PDFs preservados geraram **1.416 ocorrências** no conjunto de todas as marcas. A distribuição abaixo permite delimitar revisões nas cinco marcas do piloto. Cada linha precisaria de prova de ano-modelo e de ligação à mesma configuração brasileira. “Híbrido” deixa HEV/MHEV indeterminado. A edição 2013 tampouco fornece coluna de propulsão. [Originais e hashes](../../.catalogo-local/originals/inmetro-manifest.json) · [Contagens e limites por layout](etapa4-pdf-dados.md)

| Edição PBEV | Chevrolet | Volkswagen | Fiat | BYD | Toyota | Total nas cinco marcas / todas |
|---|---:|---:|---:|---:|---:|---:|
| 2013 | 0 | 43 | 41 | 0 | 12 | 96 / 448 |
| 2026 | 67 | 39 | 53 | 29 | 40 | 228 / 968 |

Os quatro XLSX convertidos têm **3.799 ocorrências** com procedência incompleta e política de deferir/rejeitar. A edição, a posição e a semelhança de linhas entre XLSX e PDF não sustentam a junção. Os 3.799 registros, somados aos 1.416 dos PDFs e aos 14 de fabricante, conciliam os 5.229 do principal. [Depósito XLSX](etapa4-xlsx-deposito.md) · [Aceite integrado](etapa4-aceite-integrado.md)

### Primeiro bloco do manifesto

Registrar as três linhas ICE da tabela abaixo, vinculando cada candidato ao veículo da revisão Gold `73c4e4d6-0228-4d99-a506-ff03c39b8871`. A extração Toyota é `a127a02e-fe3f-47db-aacb-bf50a8e6726c`, SHA-256 do envelope `fb29e19721fff0bd82b68cbe177c429cd0f22428ad6a15fa293a56914163215d`. O escopo é a classificação documental no manifesto. O mercado e a configuração devem apontar à página individual da versão e à coluna correspondente na p9. [Identidade e páginas](etapa4-toyota-identidade-layout.md) · [IDs de veículos](../../.catalogo-local/toyota-silver-principal/identity-keys.json)

| Toyota Corolla Cross MY26 BR | Candidato Silver | Veículo | Evidência da versão |
|---|---|---|---|
| XRX 2.0 flex | `bd476349-66a0-4c6e-90a3-c9aa9cc080e1` | `87006576-d030-4c80-941d-ff46f6f17b9c` | p3 e p9/i27 |
| XRE 2.0 flex | `848ccdc3-fc62-4c40-94e3-d9461fd86e15` | `30a1936b-4428-4ab4-867b-644d50aafc70` | p5 e p9/i29 |
| XR 2.0 flex | `11fb63dc-e030-4bab-9484-cbe815fbb142` | `3e613cc8-1c90-4c13-a1c5-762dc1a0c0f8` | p7 e p9/i31 |

Para acrescentar uma quarta linha, a menor lacuna é a classificação do **Corolla Cross XRX Hybrid 1.8 flex MY26 BR**, candidato `c7d6da1a-f4e4-4e3f-844d-9b20b51c6141`, veículo `eceb2ccc-e18b-4a88-bb9c-f2da0fc1a61a`. Buscar como complemento somente uma declaração Toyota aplicável a essa versão/ano que identifique HEV pleno/autorrecarga sem conexão externa ou descreva inequivocamente essa arquitetura. Vincular documento, hash e passagem à identidade conferida antes de atribuir a cota. A nota PBEV 2023 sobre XRX/XRV não resolve a classificação do MY26. [Revisão por versão](etapa4-toyota-silver-qualidade.md)

Para candidatos sem identidade aprovada, o complemento deve ligar marca, família, versão, motorização e câmbio da ocorrência ao mercado BR e ao **ano-modelo**. Preservar a referência do candidato, artefato/hash e página/coluna ou linha/célula das provas de identidade e de propulsão. Unidades ambíguas seguem pendentes no respectivo campo. Conservar a distinção entre presença no piloto, completude de ficha e elegibilidade para cálculo, com revisão independente estratificada de 20 no conjunto final. [Contrato de revisão](etapa4-silver-contrato.md) · [Critérios do piloto](plano-oficial.md)
