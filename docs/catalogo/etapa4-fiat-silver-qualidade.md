# Fiat Pulse e Fastback T200 Hybrid — revisão independente dos dados

**PASS para os quatro candidatos documentais.** Em 23/11/2026 conferi os dois mapas contra os envelopes posicionados já preservados. Audace e Impetus têm 67 campos cada em cada ficha. Dos 268 campos, 154 são capturas decimais e 114 são textuais. O parecer cobre a fidelidade dos dados ao [contrato de leitura](etapa4-fiat-silver-contrato.md).

| Ficha | Itens nas páginas 1 e 2 | Com texto / em branco | Decimais / textuais nas duas versões | SHA-256 canônico do mapa |
|---|---:|---:|---:|---|
| Pulse | 117 + 96 | 130 / 83 | 76 / 58 | `e4b8fdbcbe8b5ffe6db364580f6ab2fcb3b5ec8a4d2c86a4fa5b97fe52ec1aa9` |
| Fastback | 130 + 100 | 138 / 92 | 78 / 56 | `9d0dbd944d6afaa52ac70f92cc8e6d0f7f5d1c4fdf0486be3819cb938eebfc43` |

Os hashes dos envelopes, dos resultados canônicos e das quatro páginas conferem. Comparei as 443 posições por página, índice, texto, seis coordenadas da matriz de transformação e largura. Em cada versão, os cabeçalhos, valores e contextos referenciam todos os itens com texto da ficha. Os 175 itens em branco também constam dos mapas. Recompus os cabeçalhos e as células dos 268 campos, conferi as capturas, as unidades e as referências de contexto e diagnóstico. A normalização preserva a precisão impressa, inclusive `1,60` como `1.60`.

| Modelo e versão | Massa em ordem de marcha | Pneu associado pelo aro e pela ordem |
|---|---:|---|
| Pulse Audace | 1.234 kg | 195/60R16 89H (Goodyear / Pirelli) |
| Pulse Impetus | 1.245 kg | 205/50R17 89H (Pirelli) |
| Fastback Audace | 1.253 kg | 205/50R17 89H (Pirelli) |
| Fastback Impetus | 1.271 kg | 215/45 R18 93H (Continental) |

As rodas e as massas identificam expressamente cada versão. O diagnóstico dos pneus registra a associação pelo aro e pela ordem. A altura do Pulse preserva os literais “1.550” e “1.547”, com unidade ausente. O Fastback informa 1.547 e 1.544 mm de altura com unidade compartilhada e 200,4 e 198,6 mm de vão livre com condição de carga indeterminada.

A velocidade máxima conserva os literais em segundos, por gasolina e etanol, de 187,0 e 189,0 no Pulse e 194,0 e 196,0 no Fastback. O motor elétrico aparece com 12 V em ambos. Apenas a linha do Fastback traz 3 kW, de regime indeterminado. Os 5.750 rpm aparecem após a potência a etanol. Os dois combustíveis têm torque térmico explícito de 20,4 kgfm a 1.750 rpm.

As quatro células PBEV por modelo preservam cenário e combustível. Em km/l, na ordem urbano/estrada, o Pulse traz 13,4/14,4 a gasolina e 9,3/10,2 a etanol. O Fastback traz 12,6/13,9 e 8,9/9,8, respectivamente. Os candidatos conservam o escopo comum ao modelo.

As fichas carecem de prova explícita de ano-modelo e mercado brasileiro. O rótulo T200 Hybrid documenta a designação comercial. Os quatro candidatos mantêm identidade, ano-modelo, veículo e propulsão canônica nulos. Os 268 campos têm domínio nulo e `defer_only`. A revisão usou apenas os envelopes e os mapas locais, sem nova extração, renderização, consulta externa ou operação de banco.
