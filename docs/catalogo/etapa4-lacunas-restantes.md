# Etapa 4 — lacunas após o depósito XLSX

16/11/2026. Análise local de contrato; nenhum teste, banco ou parser executado nesta análise.
Base: plano-oficial, retomada (50 linhas iniciais), matriz-requisitos, etapa4-proximo-bloco,
etapa4-fontes-fabricantes, etapa4-identidade-dados-abertos e etapa4-siscat-verificacao.
Conferidos também os contratos numéricos, relatório HTML, descritores e código de candidatos.
RTK e Orchestrator lidos. Risco desta entrega documental: LOW; implementação futura: HIGH.

## Requisito e aceite desta decisão

Identificar o próximo incremento substancial de interpretação/normalização da etapa 4,
apoiado em entradas existentes autorizadas, ou especificar exatamente o insumo externo ausente.
Aceite: separar capacidade sintética de evidência real, indicar arquivos/testes futuros e
não reabrir gates aprovados, inferir ano-modelo, ampliar direitos ou antecipar o piloto 50.

## Estado utilizado e lacunas

Sete migrations instaladas são imutáveis. Os 5.215 candidatos documentais privados
(1.416 PDF + 3.799 XLSX) não são veículos; veículos/observações/gold permanecem zero.
A retomada vigente prevalece sobre a recomendação XLSX já executada do próximo-bloco.

| Obrigação | Evidência disponível | Falta concreta |
|---|---|---|
| R09/R11 — INMETRO | Mapa fechado implementado cobre todos os 10+19 campos numéricos dos dois PDFs; XLSX preserva 28 campos | Nenhuma nova família técnica substancial demonstrada nesses descritores. Classes/selos/rótulos restantes não resolvem potência, torque, bateria, recarga, dimensões ou capacidades. |
| R10 — identidade | Staging/revisão sem associação automática; promoção sintética demonstrada | Documento/evidência conjunta de versão e ano-modelo, com distinções necessárias e procedência verificável. Edição e fabricação não substituem ano-modelo. |
| R11 — fabricantes | Inventário/configuração de cinco marcas e parser HTML bruto | Interpretação própria por fonte, campos técnicos e localizadores ainda não implementados nem validados em documentos reais utilizáveis. |
| R08/R11 — HTML/OCR | HTML real autorizado é índice INMETRO: 4.198 nós, 466 links, zero tabelas | Não é ficha técnica fabricante. OCR só se documento necessário o exigir; o índice não justifica esse trabalho. |
| R12 — outros campos | Revisão numérica PDF; XLSX defer/reject | Revisão de campos técnicos fabricante depende de contrato semântico e evidências próprias. Publicação continua na etapa 5. |

`candidates/contract.js` limita promoção a políticas PDF; XLSX é explicitamente defer/reject.
O inventário `sources.json` não habilita retenção de fabricantes. As condições mais recentes
estão em etapa4-fontes-fabricantes, não nas descrições históricas desse JSON.

## Decisão: não fabricar um conector representativo a partir de fixtures inventadas

Não foi encontrado nos documentos e contratos examinados um próximo incremento substancial
de adaptador fabricante executável **e validável como representativo** com entradas já autorizadas.
O bloqueio específico é a falta de pelo menos um documento técnico real de fabricante com
condição aplicável de retenção/extração e bytes/localizadores verificáveis. Ausência de identidade
real bloqueia promoção, mas não impede desenvolver extração de um documento autorizado.
Os bloqueios são distintos; não exigir 50 identidades antes de implementar esse primeiro adaptador.

Fixtures sintéticas claramente identificadas podem testar um normalizador puro: separar potência
térmica/elétrica/combinada, autonomia elétrica/total e contextos de consumo; conservar ausências,
originais e evidências; recusar soma de motores e conversões indevidas. Isso é engenharia possível,
não autorização para copiar documentos nem prova de estrutura de uma fonte. Não completa os cinco
conectores: seletores HTML, colunas PDF, escopo por versão, notas e exceções seriam imaginados.
Não recomendar agora cinco wrappers artificiais nem uma biblioteca genérica sem consumidor real.
Se feito como preparação independente, seu aceite deve permanecer explicitamente sintético/parcial.

## Próximo incremento concreto, assim que houver o insumo

Escolher **uma** ficha técnica real de um dos cinco fabricantes com escopo de preservação resolvido;
registrar fonte/condição/documento, bytes e hash antes de interpretar. Não presumir marca vencedora.
Fechar então o mapa das famílias realmente presentes, incluindo potência/torque/bateria/recarga
ou dimensões/capacidades conforme o documento, sem inventar cobertura ausente.

Arquivos candidatos sob `we-electric-data/src/catalogo/`: criar
`extraction/manufacturers/<marca>.js` e `<marca>.test.js`; criar utilitário
`normalization/technical.js` e `technical.test.js` apenas para semântica efetivamente compartilhada;
descritor em `docs/catalogo/fixtures/<marca>-technical-layouts.json`, sem versionar o original restrito.
Estender `candidates/{contract,persist,review,runtime}.js` e testes no dispatch necessário.
Qualquer persistência/revisão SQL requer nova migration; não editar as sete existentes.

Aceite do incremento: replay offline determinístico do documento real, valor original e normalizado
com localizador exato, versões próximas sem mistura, unidade/contexto e componente técnico separados,
ausência/ambiguidade diagnosticadas, nenhuma promoção sem identidade suficiente; teste negativo de
layout desconhecido e de campo/evidência trocados. Sintéticos complementam os casos limites.
Integrar staging/revisão privada e verificar o delta host/SQL com Harness full e revisões independentes.
O primeiro adaptador não fecha sozinho os outros quatro nem toda a etapa 4.

## Próxima ação e limite

O trabalho externo independente leu o PDA em 16/11: 63 páginas, inventário histórico SISCAT
nas páginas 40/52, sem recurso/dicionário diretamente apontado. O adendo de
`etapa4-siscat-verificacao.md` supera a falha de acesso anterior; essa via delimitada encerrou.
Uma eventual fonte de identidade não fornece automaticamente atributos/condições dos fabricantes.
Caso não apareça insumo utilizável, registrar essa dependência externa; mais esforço de modelo,
novos rótulos INMETRO ou novos testes do depósito aprovado não substituem o documento ausente.
Etapa 4 requer fixtures reais representativas e normalização/revisão; etapa 8 exige o manifesto
real de 50 versões/anos, amostra estratificada de 20 e transferência. Nenhum critério foi reduzido.
Esta análise não aprova etapa 4, habilita fonte ou declara inexistente qualquer documento externo.
