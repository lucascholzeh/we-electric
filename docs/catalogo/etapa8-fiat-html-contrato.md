# Fiat Brasil — contrato de evidência HTML para cinco propostas de identidade

Os índices oficiais ligam duas fichas técnicas à linha 2026 e um comunicado à linha Pulse 2025. A revisão propõe cinco identidades para decisão individual em Silver. O documento descreve a prova documental e os limites de normalização de cada ocorrência.

## Entradas preservadas

Identificar a fonte Fiat/Stellantis por `799d9dd0-d2d2-48c3-9770-04800092aa32`. Conferir o ID de extração e o SHA-256 dos bytes completos antes de interpretar qualquer posição. Os quatro HTML têm a linhagem registrada em `.catalogo-local/official-complements/envelopes-20261126.json`. [Aquisição HTML](etapa8-fiat-aquisicao.md)

| Envelope | ID de artefato | SHA-256 |
|---|---|---|
| Comunicado (C) | `d86cc062-57fb-487a-b83a-90e2e572bd04` | `e8c9c0c118503b144ffbff6ce5f912a7367e13da76373f3a8c828b60a7aeef41` |
| Pulse MY26 (P26) | `ed24bbed-e203-42cc-9874-b724c91b9154` | `700773edc8fae52cfc6d2414bda669828a9dcf083eba7cb71986ea7024b0bbde` |
| Fastback MY26 (F26) | `5d5db7d6-648e-4fb9-93cd-ae5b75599318` | `5a00ef0cf797a929f3771f711b6b70a79728435edd9d9e3b1259d2b19f79d026` |
| Pulse MY25 (P25) | `77c05d40-c240-4402-aabb-99e99a6671fe` | `ddee05a1d70bc13eed5041d2cd08db2bfc1b30eda1be6f98dddec2b5a5a31647` |
| Extração PDF Pulse 378 | `df49457c-e55a-422a-bbff-98e167a102e8` | `3782a457d3c439cd2425b6edf57219d0f872172bdf3726002c5fcd24565a1ab6` |
| Extração PDF Fastback 393 | `60ea9920-7033-482a-bf13-4e7182ecf7cf` | `2ef1a47b91cf1f2ccaa38be06af0f87a0801ef6b20c0556436cea398c4677f10` |

Nos HTML, `nK` designa `$.result.nodes[K].value` e `lK` designa `$.result.links[K]`. Conferir `.href`, `.node` e a âncora `$.result.nodes[link.node]` com `tag=a`, atributo href igual e legenda descendente. Nos PDFs, `pN/iK` designa `$.result.pages[N-1].items[K].str`. Os mapas da etapa 4 fixam valores esperados, coordenadas, blocos e linhagem dos PDFs derivados com `provenanceStatus=incomplete`. [Contrato PDF](etapa4-fiat-silver-contrato.md)

## Vínculos de edição e mercado

| Origem | Prova preservada | Destino exato |
|---|---|---|
| P26 | n5016 “Fiat Pulse MY26”, n4943 “FICHAS TÉCNICAS”, l394 → âncora 4969, n4972 “Ficha Técnica Pulse T200 Hybrid” | `https://www.media.stellantis.com/br-pt/download-model-document/378?v=1787144627`, igual a `source.targetUrl` no mapa Pulse |
| F26 | n5016 “Fiat Fastback MY26”, n4943 “FICHAS TÉCNICAS”, l395 → âncora 4977, n4980 “Ficha Técnica Fastback T200 Hybrid” | `https://www.media.stellantis.com/br-pt/download-model-document/393?v=1787580031`, igual a `source.targetUrl` no mapa Fastback |
| P25 | n4980 “Fiat Pulse MY25”, l400 → âncora 5250, n5251 com o título de C | `https://www.media.stellantis.com/br-pt/fiat/press/fiat-apresenta-fastback-e-pulse-hibridos-para-combinar-performance-eficiencia-e-custo-beneficio-e-se-consolidar-como-protagonista-no-futuro-da-mobilidade`, título C n4953, data C n4949 |
| C | l410 → âncora 5986, n5991 “FICHA TÉCNICA - PULSE” | `https://www.media.stellantis.com/uploads/br/attachment/5470/fiatpulset200hybridfichatecnica1-672bcfa9e5317.pdf`. Href documentado. O conteúdo do anexo carece de aquisição. |

Comparar a URL completa incluindo a query. Atribuir BR pelo conjunto da publicação regional Fiat, das referências ao mercado brasileiro (C n5167, n5493) e da oferta dos modelos e versões (C n5176). A data de publicação de C é 06/11/2024. O ano-modelo 2025 vem de P25 n4980 e da identificação do Pulse 2025 em C n5505.

## Arquitetura e correspondência entre edições

C n5176 associa o T200 Hybrid às versões Audace e Impetus dos dois modelos. C n5192 descreve o motor T200 flex e o CVT de sete velocidades. C n5195 e n5223 descrevem máquina elétrica de 12 V e até 3 kW acoplada mecanicamente ao motor térmico, partida, geração e baterias de chumbo-ácido de 68 Ah e íon de lítio de 11 Ah. A assistência em aceleração e a recuperação em desaceleração constam de n5245 e n5261. **MHEV é classificação inferida dessa arquitetura de assistência.** O nome comercial preservado é T200 Hybrid.

Para MY26, registrar também a inferência de continuidade entre edições. As fichas 378 e 393 coincidem com C em modelo e designação (ambas p1/i4), máquina de 12 V (ambas p1/i50), duas químicas/cargas (378 p1/i59,63 e 393 p1/i63,67) e CVT com sete marchas emuladas (378 p1/i67 e 393 p1/i71). A 393 acrescenta 3 kW em p1/i54. A transferência entre edições sustenta a **proposta de classe MHEV**. Limitar as especificações quantitativas MY26 aos campos efetivamente impressos em cada ficha.

## Targets da normalização

Cada linha propõe marca Fiat, mercado BR, combustível flex, transmissão CVT e arquitetura MHEV com as provas acima. A chave documental distingue versão e ano-modelo. Os IDs de bloco abaixo são locais ao respectivo mapa PDF.

| Modelo, versão e ano-modelo | Âncora da ocorrência | Fatos específicos para distinguir a versão |
|---|---|---|
| Pulse Audace 2026 | P26 + 378, `fiat-pulse-t200-hybrid:audace` | 378 p2/i38 roda R16, p2/i47 massa 1.234 kg |
| Pulse Impetus 2026 | P26 + 378, `fiat-pulse-t200-hybrid:impetus` | 378 p2/i38 roda R17, p2/i47 massa 1.245 kg |
| Fastback Audace 2026 | F26 + 393, `fiat-fastback-t200-hybrid:audace` | 393 p2/i27 roda R17, p2/i46 massa 1.253 kg |
| Fastback Impetus 2026 | F26 + 393, `fiat-fastback-t200-hybrid:impetus` | 393 p2/i27 roda R18, p2/i46 massa 1.271 kg |
| Pulse Audace 2025 | P25 + C n5505 e n5513 “Pulse Audace T200 Hybrid AT” | C n5520 “Motor T200 Hybrid (130cv)” sob n5513, C n5192 para o CVT e combustível comuns às versões do lançamento |

Para 2025, construir ocorrência própria do HTML. Preservar 130 cv como potência declarada com escopo do literal de n5520, sem atribuir combustível de medição ou somar potência elétrica. Massa, rodas, consumo absoluto e demais valores das fichas MY26 não integram esta ocorrência. O vínculo de anexo não fornece células técnicas.

Para as quatro ocorrências 2026, anexar os localizadores conjuntos aos blocos existentes, conservar os 67 campos por versão, as abrangências e os diagnósticos da etapa 4. O contrato documental desses campos segue em `defer_only`. Uma identidade ou observação canônica exige decisão Silver rastreável própria. Este parecer não registra aprovação, veículo, observação ou publicação Gold. [Qualidade dos quatro blocos PDF](etapa4-fiat-silver-qualidade.md)
