# Silver documental das fichas BYD Dolphin e King

Contrato fechado em 19/11/2026 para produzir três candidatos privados a partir das extrações PDF já preservadas. São **90 campos do Dolphin, 110 do King GL e 110 do King GS**. Os 310 campos admitem revisão documental por `defer` ou `reject`. O ano-modelo segue indeterminado nas três ocorrências. O estágio termina com identidades pendentes e zero observações confirmadas. A [base de autorização das fichas](autorizacao-fichas-usuario-20261117.md) e as [duas fontes oficiais](etapa4-byd-fontes.md) já estão registradas.

## Evidência e identidade de layout

A verificação local de 19/11 às 13:33:34.470 UTC está em `.catalogo-local/byd-technical-sheets-network-recheck/verification.json`. Os dois envelopes de extração do mesmo diretório foram conferidos pelos respectivos SHA-256. O manifesto de cada layout fixa a fonte `manufacturer/byd`, ID `3cdf45fa-2d1c-483d-a525-cc57541f3d03`, original e filho, hashes separados, bytes, itens por página, hash canônico de cada página e âncoras com texto e transform completos.

| Evidência | Dolphin | King |
|---|---|---|
| PDF original | `88b983b4-c2ff-4636-be1e-ecf32e95fc6d`, 1.491.049 bytes | `a1aadcde-0ee6-4c5d-9634-2afaf4cb191a`, 2.325.677 bytes |
| SHA-256 original | `9c8d7749590ae685362e9ad1a4b0600e12639d771e9f5b229ceaf6b4209503de` | `190bdc4b8cd6a211b41f7fd3eecaebbbca08c420ce6f893a798aad8348b2bb33` |
| Artefato de extração | `dc823f5e-0f82-4bd4-8373-baaab0be0775`, 43.853 bytes | `d6142de6-9c86-4ffc-aebf-051a9be06686`, 60.211 bytes |
| SHA-256 do envelope | `0b57f9e3122b3b85d809178c2b8fcf9b2489896a38f3d0c588ea82b9f784636a` | `f063d678389ae213c3e79077d8104f68090f24c5a3df3930dabd61bf06e7e787` |
| SHA-256 de `canonicalJson(result)` | `c726f0ca5d4d71a61ae0a0a80e67821e1394126165a12f56ba448eabfd6676df` | `f8a2edb327d76f672216fdfd53ca54b0b18ea98793f8f567d010287e0def3e82` |
| Itens das páginas 1 a 6 | 5, 51, 44, 43, 42, 25 = 210 | 6, 58, 62, 56, 68, 35 = 285 |
| Layout e mapa normativo | [byd-dolphin-review20260709-6p-v1](fixtures/byd-dolphin-review20260709-6p-v1-layout.json) | [byd-king-review20260709-6p-v1](fixtures/byd-king-review20260709-6p-v1-layout.json) |
| SHA-256 do JSON canônico do mapa | `19c4b135b271d079f13a66e0ee766df607ce5c3947ac2a459e93fb66b78080bd` | `90e03bcb043489087f1fc3ece1857cdc7e76e55e18b0eba9ff5d539f21443053` |

Cada PDF constitui um lote. O bloco Dolphin usa a âncora p1/i1 da capa. O arquivo contém “GS” em seu nome, mas o documento só sustenta o rótulo DOLPHIN. O King usa a âncora p2/i3 e blocos identificados por `gl` e `gs`. Os cabeçalhos `GL | GS` estão em p2/i3, p3/i9, p4/i3, p5/i3 e p6/i5. A revisão editorial “09/07/2026” vem de p6/i24 no Dolphin e p6/i32 no King. “FABRICADO NO BRASIL” em p6/i34 do King é local de fabricação. Em todos os candidatos, `modelYear`, `canonicalIdentity`, `canonicalPropulsion` e `subjectId` ficam nulos. A classificação de energia impressa permanece evidência textual.

## Campos, coordenadas e condições

Os mapas foram conferidos pelo texto, ordem e coordenadas dos itens do PDF.js. A referência `pN/iM` usa número de página a partir de 1 e índice de item a partir de 0. O SHA da página cobre todos os itens e coordenadas. A prova do campo inclui cabeçalho, valor integral, seção, revisão e, quando aplicável, coluna, ciclo, unidade ou condição. Em células compartilhadas do King, a informação conserva `scope=shared_cell` nas duas ocorrências. `variant_column` associa a captura esquerda a GL e a direita a GS. As cores de p6 formam paletas documentais. A nota de imagens GS em p6/i31 acompanha a questão de aplicabilidade das cores.

| Medida | Dolphin | King GL / GS |
|---|---|---|
| Potência e torque máximos | 95 cv e 180 N.m no veículo elétrico, p2/i44–45 | Combinados, 209 / 235 cv e 316 / 325 N.m, p2/i50–51 |
| Consumo energético | 0,42 Mj/km, p2/i48 | 0,53 / 0,49 Mj/km, p2/i55 |
| Bateria de tração | Blade, 44,9 kWh, p3/i8–9 | Blade, 8,3 / 18,3 kWh, p3/i10–11 |
| Autonomia elétrica PBEV | 291 km, p3/i10 | Até 35 / 78 km, p3/i12 |
| Autonomia combinada NEDC | Campo ausente | Até 1175 / 1200 km, p3/i13 |
| Potência de carregamento | AC 6,6 kW e DC 60 kW no mesmo item p3/i12 | AC 3,3 / 6,6 kW, p3/i15 |
| Massa em ordem de marcha | 1405 kg, p2/i24 | 1515 / 1620 kg, p2/i28 |

Conservar a grafia de origem de `Mj/km`, `N.m` e `Km/h` nos campos. Valores normalizados usam strings decimais e mantêm precisão, por exemplo `2,70 → "2.70"` e `1,50 → "1.50"`. A admissão de um número documentado não exige nem cria um domínio de observação. `Até` no início da célula de autonomia do King qualifica o par de valores. O cabeçalho da mesma linha identifica o ciclo. Potência de carregamento, potência do veículo elétrico e potência combinada usam chaves distintas. A tomada 12 V é equipamento de bordo. Nenhuma destas fichas apresenta capacidade da bateria auxiliar, potência individual do motor térmico do King, km/le ou km/kWh. Manter ausentes os campos correspondentes e preservar o combustível impresso como texto, sem conversão energética.

As páginas 3 a 6 também são normativas. Cada linha de iluminação, interior, segurança, ADAS, multimídia, ar-condicionado e garantia tem campo próprio. Preservar os marcadores `●` e `-` literalmente. Alguns pares ocupam três itens, por exemplo a descarga VTOL do King, p3/i16,17,18, e as sete linhas ADAS 2 em p5/i39–59. O King repete “Sistema de fixação de cadeirinha infantil” em p3/i39 e i42, com valores em i52 e i57. Preservar ambas as ocorrências, com referência cruzada. As entradas USB incluem quantidade, portas dianteiras e traseiras em três itens por ficha. Garantias mantêm veículo particular, comercial e bateria, prazo e quilometragem ligados por “ou”. Os nomes de cores internas e externas ocupam linhas de coordenadas diferentes, inclusive quando o título da cor interna precede itens da cor externa na ordem do extrator. A aplicabilidade por versão continua indeterminada.

## Adaptador e persistência

Seguir a [arquitetura Chevrolet](etapa4-fabricante-silver-contrato.md) em ramo explícito BYD. Contrato `byd-manufacturer-pdf-text-candidates-v1`, adaptador `byd-manufacturer-pdf-candidates@1`, política `byd-manufacturer-documentary-v1`. Selecionar no host o mapa fechado da fonte, original e filho reais. Reutilizar `canonicalJson`, `validatePdfResult`, `manufacturerReference` e `normalizeManufacturerValue`. Preservar texto com quebras, espaços e caracteres Unicode desde o envelope. Concatenar itens com `\n` na ordem do mapa. Aplicar a regra ancorada e confrontar a captura com `expectedValue`; o texto completo da célula continua disponível em `text`. Proibir layout ou regra fornecida pelo operador.

Aplicar a forma de candidato fabricante com `locator={blockId,pageNumbers,anchor}`, estados pendentes, evidência e diagnósticos por campo. `unit` vem do mapa, `cycle` vem do ciclo documental quando presente e demais dimensões sem prova ficam nulas. Preservar `qualifiers` e `contextEvidence` fechados para cada campo, incluindo evidência da seção, coluna e condições quando existirem. Valores decimais usam `parsed`, texto literal ou capturado usa `text_preserved`. Manter `promotion=defer_only` e `domain=null` em todos os campos. O adaptador puro verifica original, resultado, contagens, hash de cada página, textos/transform das âncoras e todas as referências. Reconciliar a união dos itens referentes a campos e classificá-los uma vez por página, em seguida espaços e elementos editoriais. Cobrir os 495 itens, sem texto não classificado.

Reutilizar os entrypoints `candidates-enqueue`, `candidates`, `candidate-show`, `review-check` e `review-apply`. Encaminhar BYD com base na cadeia verificada original PDF → extração PDF e no descritor pinado. Lote e candidato conservam identidades estáveis entre runs conforme a arquitetura fabricante. No SQL, ampliar os dispatchers vigentes com ramo BYD e política fechada em migration aditiva posterior à ponte PDF que o coordenador está integrando. Resolver fonte e linhagem pelas linhas reais; a instalação também funciona em banco vazio. Preservar as permissões, locks, revisão append-only e isolamento entre INMETRO, Chevrolet e BYD. Campos de BYD admitem exclusivamente deferência ou rejeição com motivo e `identity=null`. Os limites da nova política comportam até 90 decisões por candidato Dolphin e 110 por candidato King, payload até 1 MiB. O limite preexistente de 64 para Chevrolet continua na sua política. O reviewer pode decidir todos os campos de uma ocorrência em uma revisão atômica.

## Aceites para implementação

1. Conferir os dois mapas canônicos, seis fingerprints por PDF, descritor do extrator aprovado, SHA e comprimento de cada original/filho. Produzir 1 + 2 candidatos e 90 + 110 + 110 campos, dos quais 17 + 18 + 18 são decimais documentais. Abrir, conferir e explicar os localizadores de cada sentença crítica da tabela acima.
2. Exercitar troca GL/GS, alteração de rótulo, valor, transform, ordem de item, hash, fonte, UTF-8 e unidade. Rejeitar o lote incoerente por inteiro. Provar que dois rótulos de potência, dois ciclos, carga AC/DC e pares “até” sobrevivem à CLI. Checar itens USB distribuídos, ADAS colado/separado, garantias e duplicata Isofix. Proibir identidade Dolphin GS inferida do arquivo, ano-modelo da revisão, mercado da fabricação e conversão de unidade.
3. Em banco descartável, testar instalação limpa e atualização sobre o esquema anterior, SQL direto divergente, papéis reais ingest/reviewer, RLS e EXECUTE restritos. Validar o conjunto exato de campos por layout/bloco. Rejeitar chave extra, decisão duplicada, substituição de versão/dominio, `approve_fields`, identidade preenchida ou política Chevrolet aplicada à BYD. Falha tardia reverte a revisão completa.
4. Exercitar concorrência, expiração de lease, cancelamento, alteração de termos/retensão, stale head e repetição após commit. Lote/review repetidos com a mesma requisição devem retornar os mesmos IDs. O checker e o aplicador revalidam a fonte e o head. Regressões cobrem Chevrolet, INMETRO e a ponte PDF conforme o coordenador.
5. Após os gates, obter baseline do principal, revalidar os quatro objetos locais, registrar dois lotes, três candidatos e, na deferência integral, três revisões com 310 decisões. Verificar reuso, veículos/observações/gold, saldo e reservas. Todo o incremento utiliza o arquivo de extração já preservado. Publicar a evidência de execução separadamente.

A releitura dos arquivos gravados passou nas **310 verificações de campo**. Para cada ocorrência, o verificador resolveu cabeçalho, valor, evidências de contexto e diagnóstico, reaplicou a normalização aprovada e conferiu a captura esperada. Também recalculou hashes de cada página e mapa, validou o resultado contra o schema PDF e reconciliou 210 itens do Dolphin e 285 do King em cada bloco. A associação foi conferida pelo texto e pelas coordenadas da extração, sem renderização visual independente. Os gates de produto pertencem à implementação.
