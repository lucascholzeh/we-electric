# Etapa 7 — contrato do frontend

Executa o plano oficial aprovado sem alterar identidade visual, autenticação,
pesos comerciais, dados publicados ou API. As quatro fichas reais parciais
continuam pesquisáveis; ausência não equivale a zero nem a elegibilidade.

O cliente v2 abre uma operação com `/revisao`, fixa `revisao` em todas as
páginas, detalhes, preços e facetas, valida a revisão e a expiração de cada
resposta e reinicia a operação inteira no máximo uma vez. Deduplicação existe
somente enquanto a mesma leitura está em andamento. Seleções de comparação
são reavaliadas juntas, incluindo contexto `compra=new|used`.

O domínio consome `{id,familyId,brandName,familyName,versionName,modelYear,
powertrain,fuel,currentLine,facts,prices,price}`. Cada fato preserva
`field,value,state,context` (unidade, combustível, modo, cenário e ciclo).
Somente fatos confirmados, inequívocos e dimensionalmente válidos alimentam
cálculos. Nomes e consumos não declaram motorização/combustível. A elegibilidade
advisory da API não substitui a avaliação local do cenário.

Calculadora: hipóteses editáveis de preço, cenário cidade/estrada/misto;
misto sem combinado medido explicita 50% de distância em cada cenário e
pondera quantidades/gastos. ICE/HEV/MHEV usam combustível; BEV usa energia;
PHEV exige participação elétrica informada de 0–100% e somente os modos
participantes. `km/le` é recusado; MJ/km só converte com atribuição elétrica
explícita. Insumos incompatíveis não se combinam. Preço de compra ausente
bloqueia indicadores que dependem dele.

Match: nova leitura completa no cálculo, linha atual confirmada por padrão e
histórico opcional; BEV/HEV/PHEV/MHEV. Exige preço vigente no contexto, família
canônica, lugares, porta-malas, autonomia declarada apropriada, consumo de
todos os cenários efetivamente pontuados e potência/aceleração quando usadas.
PHEV exige participação explícita. Exclusões têm motivos legíveis; resultado
contém apenas 0–3 famílias elegíveis, com afirmações sustentadas por fatos.

Comparação: fichas parciais visíveis com estados, unidades, ciclos e contexto
do preço; só métricas comparáveis produzem vantagens/vencedores. A comparação
ativa relê conjuntamente os IDs na mesma revisão e contexto de compra.

Validação: unitários numéricos/de elegibilidade e cliente com paginação e
reinício; fixtures completas são sintéticas e distintas das quatro reais.
Playwright desktop/375px é executado pelo responsável pelo harness de browser.

Implementação local: cliente `src/services/catalogoService.js`, domínio
`src/utils/catalogoDomain.js`, integrações Vue/Pinia e componentes existentes.
Resultados expiram automaticamente no prazo do snapshot; alterações de
insumos invalidam o resultado anterior. A comparação reavalia todos os IDs
juntos ao ativar. Fatos brutos permanecem consultáveis mesmo quando não
alimentam métricas derivadas. O preço FIPE aceita ausência de expiração
redundante porque o mês de referência corrente em São Paulo já é o limite
obrigatório; datas fornecidas de início, verificação e término são respeitadas.

Evidência focal em 25/11/2026: 100 testes Vitest em seis arquivos passaram,
incluindo 39 casos de domínio, 12 de ranking, quatro de cliente e 45 legados.
Cobrem referências numéricas, PHEV 0/50/100/ausente, flex selecionado, contextos
contraditórios, FIPE na virada do mês, reinício limitado, paginação, 0–3
famílias, diferença de ciclos e potência elétrica 200 com componente extra
999 sem contaminar score/vantagem. Build `catalogo-local` passou. ESLint de
`src` passou com `--pass-on-unpruned-suppressions`; execução padrão aponta
somente supressões antigas agora não utilizadas, a reconciliar no gate geral.
Esta evidência não substitui a execução browser nem o gate full do responsável.
