# Etapa 7 — revisão independente do domínio e cliente

Revisão estática inicial de `FrontEnd-WEElectric/src/utils/catalogoDomain.js`,
`src/services/catalogoService.js`, testes/fixtures associados e contrato da
etapa. Não representa revisão de todas as views, teste de browser, execução
de testes ou nova comprovação da API fechada. As quatro fichas publicadas
parciais continuam sem pressuposto de dados suficientes para cálculo.

## Física e ausência de dados

O caminho analisado pondera litros/kWh por distância, sem média aritmética
de km/L: 15.000 km, cidade 10 km/L, estrada 20 km/L e R$ 6/L produzem
R$ 6.750. BEV a 6 km/kWh e R$ 1/kWh produz R$ 2.500. PHEV com participação
elétrica explícita de 0%, 50% e 100% produz respectivamente R$ 6.750,
R$ 4.625 e R$ 2.500. São verificações algébricas estáticas; os testes
sintéticos codificam esses mesmos valores.

HEV/MHEV seguem o caminho de combustível, sem cobrança de recarga. Ausência
de participação PHEV bloqueia cálculo; zero explícito participa corretamente.
`km/le` não entra como `km/kWh`; MJ/km exige combustível e modo elétricos
explícitos. Fatos ambíguos, não confirmados ou sem consumo compatível bloqueiam
o cálculo. Motorizações e combustíveis não são inferidos do nome.

## Achados comunicados ao responsável pela implementação

- Seletores de autonomia/potência/aceleração precisam rejeitar contexto
  contraditório ao campo e à motorização; a leitura inicial aceitava, por
  exemplo, autonomia elétrica com combustível gasolina e autonomia total
  híbrida em modo exclusivamente elétrico. Lugares não deve aceitar unidade
  dimensional arbitrária; a fixture atual usa contagem implícita sem unidade.
- FIPE inicialmente verificava mês de São Paulo, identidade, ano, combustível
  e vencimento somente quando fornecido, mas ignorava `valid_from` futuro e
  `verified_at` futuro. Aplicar a regra aprovada de vigência explícita sem
  transplantar automaticamente o limite comercial de 30 dias à FIPE.
- Não foram encontrados testes unitários do cliente na busca inicial.
  Paginação, reinício integral limitado e deduplicação somente em andamento
  precisam ser comprovados pelo responsável pelos testes.

## Cliente e superfície Axios/Vue neste recorte

O cliente fixa revisão em cada leitura posterior a `/revisao`, reduz o prazo
ao menor vencimento recebido, rejeita revisão divergente/expirada e permite
uma repetição integral. Não mantém cache de resultados finalizados; a chave
de detalhes inclui os IDs e o contexto de compra. Os endpoints de detalhes,
preços e facetas aceitam apenas `revisao` no schema estrito atual; portanto
filtrar preços pelo contexto localmente é necessário e não deve ser
substituído por um parâmetro `compra` não aceito. A listagem aceita `compra`.

No recorte não há fluxo de JSON recebido para protótipo/configuração Axios,
avaliação de template ou `v-html`. Os spreads criam objetos próprios; o único
`Object.assign` observado recebe uma propriedade local constante. URLs do
cliente usam raiz fixa e ID codificado. Isso não constitui dispensa geral
de Axios/Vue, auditoria do aplicativo inteiro ou justificativa para upgrade
de framework.

## Limite de validação

Nenhum comando de teste, chamada à API, pesquisa de fontes ou browser foi
executado por esta revisão. Correções posteriores do autor exigem somente
rechecagem dos achados afetados; provas de runtime ficam nos relatórios dos
responsáveis pela implementação e pelo harness.

## Delta estático de integração — antes do congelamento final

O recorte foi ampliado somente aos caminhos de Calculadora/Match e aos filhos
visíveis de comparação `DestaquesComparacao`/`SimuladorTCO`. O código ainda
estava sendo alterado; os itens abaixo não constituem aceite final.

As correções iniciais passaram a rejeitar lugares dimensionais/fracionários,
contextos contraditórios de autonomia, potência e aceleração, além de datas
FIPE `valid_from`/`verified_at` futuras. O cliente mantém o reinício limitado.
A decisão final de vigência FIPE aceita vencimento redundante opcional: o
mês corrente de São Paulo já fornece o limite intrínseco, a revisão tem seu
próprio vencimento e datas explicitamente fornecidas continuam respeitadas.
O limite comercial de 30 dias não foi estendido automaticamente à FIPE.

Achados novos encaminhados ao autor:

- Calculadora validava os custos individuais, mas subtraía custos de ciclos
  diferentes sem verificar a compatibilidade entre os dois veículos.
- `SimuladorTCO` usa o domínio para Gold, mas o botão Residencial/Posto não
  alimentava a tarifa desse caminho e as hipóteses/participação PHEV existiam
  somente no script. O conjunto de barras inicialmente ignorava o filtro de
  comparabilidade; o autor já trocou `grupos` para `datasetsNoGrafico` durante
  a leitura. Ausência Gold permanece `null`, sem passar pelo `cm ?? 0` legado.
- `MatchVeiculoCard` ainda calculava média aritmética de km/L e preferia
  consumo elétrico de híbridos sem refletir a participação declarada.
  `PainelResultados` fixava a unidade `km/L` para o atual mesmo quando BEV.
- PHEV com 100% elétrico e somente fatos elétricos podia passar elegibilidade,
  mas dimensões de eficiência do Match buscavam aliases líquidos e atribuíam
  zero/neutro por ausência. Flex com gasolina selecionada também podia passar
  elegibilidade enquanto os aliases eram construídos com `fuel=flex`, sem
  encontrar os fatos de gasolina. Consumo pontuado deve acompanhar o modo e
  combustível efetivamente selecionados.
- Comparabilidade e valor precisam usar o mesmo seletor: potência BEV
  validava `electric_power`, mas o getter de comparação e o score do Match
  preferiam um alias `combined_power` adicional. A assinatura de autonomia
  ainda precisava aplicar a validação de contexto usada pela elegibilidade,
  evitando promover dois fatos com a mesma contradição a uma vantagem.

O bypass conhecido de Destaques foi corrigido pelo autor com
`categoriaComparavel`; não foi reaberto como achado novo. Não foi observado
`v-html`, avaliação de templates ou caminho de dados externos para protótipos
nos arquivos novos deste recorte. Os testes e o browser continuam a cargo dos
respectivos responsáveis.

### Rechecagem limitada dos achados

Após comunicação das correções pelo autor, a leitura dos trechos afetados
confirmou: `costComparison` bloqueia ciclos diferentes na Calculadora;
hipóteses TCO são editáveis e o botão Posto atualiza a tarifa; barras usam o
conjunto filtrado; o card Match Gold apresenta custo por 100 km calculado
pelo domínio; o painel da Calculadora respeita a unidade fornecida; scores
de eficiência usam modos participantes e combustível selecionado; potência
Gold consumida por comparação/performance usa `principalPower`; autonomia
comparável usa `declaredRange`. A justificativa Gold retorna antes das frases
legadas sem sustentação. Não restou bloqueador estático novo nesses trechos.

Após `FINALREADY`, a rechecagem final confirmou também aliases de autonomia,
potência e aceleração do adaptador derivados dos mesmos seletores validados.
O código foi declarado congelado pelo autor. Não restam achados estáticos
bloqueadores neste recorte. Os antigos caminhos legados não são alcançados
pelos DTOs Gold marcados `catalogo` nestes caminhos de produção.

O autor relatou 100 testes focais, lint direcionado e build aprovados; esta
revisão não os executou nem constitui prova independente desses resultados.
A aceitação de browser permanece com o responsável pelo harness. O resultado
da revisão se limita ao domínio/cliente e aos caminhos listados acima, sem
dispensa geral de vulnerabilidades Axios/Vue ou aceite do aplicativo inteiro.
