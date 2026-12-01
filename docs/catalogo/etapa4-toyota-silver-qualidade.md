# Corolla Cross MY26 — revisão independente da qualidade Silver

**PASS para a qualidade dos dados propostos.** Em 22/11/2026 conferi o PDF derivado e o envelope preservados, o descritor normativo, o adapter e o mapa SQL da migration 14. A aprovação editorial das identidades e a gravação de observações são etapas posteriores. A migração no principal depende também dos achados da [revisão de segurança](etapa4-toyota-silver-security.md).

O PDF tem 1.666.612 bytes e SHA-256 `4c41fbfaf9e85cd055ec551ecb2a9d137211d32faf9e4de8b5787592eba2a4b9`. O envelope tem 720.544 bytes e SHA-256 `fb29e19721fff0bd82b68cbe177c429cd0f22428ad6a15fa293a56914163215d`. Recalculei o SHA canônico do descritor, `b3f70ee815f5e5da9d0715a12e6878e0ddf782e2719e91ecf8840f0ebf0b2437`, o do resultado e os das 12 páginas. Os 747 itens pinados conferem em índice, texto, matriz de transformação e largura. Dos 4.121 itens posicionados, 613 índices distintos integram os rótulos, seções e células. As 129 linhas cobrem as quatro colunas exatamente uma vez cada, totalizando 104 campos técnicos e 412 de equipamento. [Contrato e descritor](etapa4-toyota-silver-contrato.md)

| Medida da p9 | XRX Hybrid 1.8 | XRX, XRE e XR 2.0, por versão |
|---|---:|---:|
| Potência térmica em cv a rpm | 101 a 5.200 | 175 a 6.600 |
| Torque térmico em kgfm a rpm | 14,5 a 3.600 | 21,3 a 4.400 |
| Altura / comprimento / entre-eixos em mm | 1.620 / 4.460 / 2.640 | 1.620 / 4.460 / 2.640 |
| Peso em ordem de marcha em kg | 1.440 | 1.420 |
| Vão livre mínimo em mm | 161 | 161 |
| Tanque em L | 36 | 47 |

As provas individuais de potência e torque dizem “abastecido 100% com etanol” nas quatro versões. O mapa SQL liga rotação ao valor, unidade ao cabeçalho e à célula, componente à seção térmica, combustível ao folheto da versão e edição a p9/i16. Conferi todos os paths SQL de valor e contexto para as oito medidas por versão e todos os atributos da identidade contra os índices do descritor.

Os títulos p9/i25,27,29,31 distinguem XRX Hybrid, XRX, XRE e XR. A proposta combina o título MY26, a versão individual, o motor e a transmissão da coluna com preço em R$, Fipe e garantia da Toyota do Brasil na mesma página da variante. O texto das três transmissões preserva os agrupamentos 0, 1–2 e 3. O campo de ano de fabricação e a propulsão canônica permanecem nulos. A revisão integral pode gerar uma família, quatro veículos e 32 observações. Os demais 484 campos admitem decisões documentais.

A nota PBEV aparece oito vezes em p1–8 com 2023, XRV e os consumos de 17,0 e 13,9 km/l. Ela permanece em `documentNotes`. Os marcadores N/A, as especificações elétricas, largura, volume, reboque e equipamentos também ficam fora dos oito domínios numéricos. A verificação utilizou o envelope posicionado já existente. Renderização visual, testes de integração, papéis reais e alterações no principal ficaram fora desta leitura independente.
