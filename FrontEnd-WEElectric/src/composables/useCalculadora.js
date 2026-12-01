import { computed, onMounted, reactive, ref, watch } from 'vue'
import { PRECO_GASOLINA_LITRO, PRECO_ENERGIA_RESIDENCIAL, PRECO_ENERGIA_POSTO, KM_MENSAL_PADRAO, formatarMoeda } from '@/utils/custos.js'
import { carregarCatalogo } from '@/services/veiculosService.js'
import { catalogoClient } from '@/services/catalogoService.js'
import { adaptVehicle, costComparison, operatingCost, powertrainOf } from '@/utils/catalogoDomain.js'
import { useSnapshotDeadline } from './useSnapshotDeadline.js'
const number = (value) => value == null || value === '' ? null : Number(String(value).replace(',', '.'))
export function useCalculadora() {
  const modoVeiculo = ref('eletrico'), filtros = ref({ compra: 'new', linha: 'history', motorizacao: '', combustivel: '' })
  const veiculosTodos = ref([]), carregandoVeiculos = ref(false), erroVeiculos = ref(null)
  const atualModelo = ref(null), novoMarca = ref(''), novoModeloId = ref('')
  const atualPrecoEnergia = ref(String(PRECO_ENERGIA_RESIDENCIAL)), atualTipoEnergia = ref('residencial')
  const combustaoPrecoCombustivel = ref(String(PRECO_GASOLINA_LITRO))
  const tipoEnergia = ref('residencial'), novoPrecoEnergia = ref(String(PRECO_ENERGIA_RESIDENCIAL)), novoPrecoCombustivelHib = ref(String(PRECO_GASOLINA_LITRO))
  const percentualEletrico = ref(''), percentualEletricoAtual = ref(''), combustivelCalculo = ref(''), cenario = ref('misto')
  const kmMensal = ref(String(KM_MENSAL_PADRAO)), erros = reactive({}), resultados = ref(null), calculando = ref(false)
  useSnapshotDeadline(() => resultados.value?.snapshot, () => { resultados.value = null; erros.novoModelo = 'Avaliação vencida. Calcule novamente para atualizar o catálogo.' })
  const modelosNovo = computed(() => veiculosTodos.value.filter((v) => !v.combustivel || v.combustivel === modoVeiculo.value || filtros.value.motorizacao).map((v) => ({ ...v, marcaCanon: v.marca })))
  const marcasNovo = computed(() => [...new Set(modelosNovo.value.map((v) => v.marca).filter(Boolean))].sort())
  const modelosNovoPorMarca = computed(() => modelosNovo.value.filter((v) => v.marca === novoMarca.value))
  const novoModelo = computed(() => modelosNovo.value.find((v) => v.id === novoModeloId.value) || null)
  const atualCategoria = computed(() => atualModelo.value?.combustivel ?? null)
  let request = 0
  async function carregar() {
    const current = ++request
    carregandoVeiculos.value = true; erroVeiculos.value = null
    atualModelo.value = null; novoModeloId.value = ''; novoMarca.value = ''; resultados.value = null
    try { const snapshot = await carregarCatalogo(filtros.value); if (current === request) veiculosTodos.value = snapshot.vehicles }
    catch { if (current === request) { veiculosTodos.value = []; erroVeiculos.value = 'Não foi possível carregar o catálogo. Tente novamente.' } }
    finally { if (current === request) carregandoVeiculos.value = false }
  }
  onMounted(carregar)
  watch(filtros, carregar, { deep: true })
  watch(novoMarca, () => { novoModeloId.value = '' })
  watch(modoVeiculo, () => { novoModeloId.value = ''; novoMarca.value = '' })
  watch(atualTipoEnergia, (v) => { atualPrecoEnergia.value = String(v === 'posto' ? PRECO_ENERGIA_POSTO : PRECO_ENERGIA_RESIDENCIAL) })
  watch(tipoEnergia, (v) => { novoPrecoEnergia.value = String(v === 'posto' ? PRECO_ENERGIA_POSTO : PRECO_ENERGIA_RESIDENCIAL) })
  watch([atualModelo, novoModeloId, kmMensal, cenario, percentualEletrico, percentualEletricoAtual, combustivelCalculo, atualPrecoEnergia, novoPrecoEnergia, combustaoPrecoCombustivel, novoPrecoCombustivelHib], () => { resultados.value = null })
  function selecionarAtual(v) { atualModelo.value = v; percentualEletricoAtual.value = '' }
  function limparAtual() { atualModelo.value = null }
  function limparResultados() { resultados.value = null }
  async function calcular() {
    Object.keys(erros).forEach((k) => delete erros[k]); resultados.value = null
    if (!atualModelo.value) erros.combustaoModelo = 'Selecione seu veículo atual'
    if (!novoModelo.value) erros.novoModelo = 'Selecione o novo veículo'
    if (!(number(kmMensal.value) > 0)) erros.kmMensal = 'Informe a quilometragem mensal válida'
    if (Object.keys(erros).length) return
    const selected = [atualModelo.value.id, novoModelo.value.id], signature = JSON.stringify([selected, filtros.value, cenario.value, kmMensal.value, percentualEletrico.value, percentualEletricoAtual.value, combustivelCalculo.value, atualPrecoEnergia.value, novoPrecoEnergia.value, combustaoPrecoCombustivel.value, novoPrecoCombustivelHib.value])
    calculando.value = true
    try {
      const snapshot = await catalogoClient.details(selected, filtros.value.compra)
      const liveSignature = JSON.stringify([[atualModelo.value?.id, novoModelo.value?.id], filtros.value, cenario.value, kmMensal.value, percentualEletrico.value, percentualEletricoAtual.value, combustivelCalculo.value, atualPrecoEnergia.value, novoPrecoEnergia.value, combustaoPrecoCombustivel.value, novoPrecoCombustivelHib.value])
      if (signature !== liveSignature) return
      const [current, next] = snapshot.vehicles.map((v) => adaptVehicle(v, snapshot.meta, filtros.value.compra))
      const base = { km: number(kmMensal.value), scenario: cenario.value, fuel: combustivelCalculo.value || undefined }
      const a = operatingCost(current, { ...base, fuelPrice: number(combustaoPrecoCombustivel.value), energyPrice: number(atualPrecoEnergia.value), electricShare: percentualEletricoAtual.value })
      const b = operatingCost(next, { ...base, fuelPrice: number(novoPrecoCombustivelHib.value), energyPrice: number(novoPrecoEnergia.value), electricShare: percentualEletrico.value })
      if (a.value == null) erros.combustaoModelo = a.reasons.join(' ')
      if (b.value == null) erros.novoModelo = b.reasons.join(' ')
      if (a.value == null || b.value == null) return
      const comparison = costComparison(a, b)
      if (!comparison) { erros.novoModelo = 'Ciclos de medição incompatíveis entre os veículos. Economia indisponível.'; return }
      const economiaMensal = comparison.monthly
      resultados.value = { custoAtual: a.value, custoNovo: b.value, economiaMensal, economiaAnual: economiaMensal * 12,
        custoAtualFmt: formatarMoeda(a.value), custoNovoFmt: formatarMoeda(b.value), economiaMensalFmt: formatarMoeda(Math.abs(economiaMensal)),
        economiaAnualFmt: formatarMoeda(Math.abs(economiaMensal * 12)), economiaPositiva: economiaMensal >= 0, kmMensal: base.km,
        consumoAtual: powertrainOf(current) === 'BEV' ? current.consumoKwh : current.consumoL,
        consumoAtualUnidade: powertrainOf(current) === 'BEV' ? 'km/kWh' : 'km/L', categoriaAtual: current.combustivel, snapshot: snapshot.meta }
    } catch { erros.novoModelo = 'Catálogo indisponível ou vencido. Atualize a seleção e tente novamente.' }
    finally { calculando.value = false }
  }
  return { modoVeiculo, filtros, cenario, percentualEletricoAtual, combustivelCalculo, atualModelo, atualCategoria, selecionarAtual, limparAtual,
    atualPrecoEnergia, atualTipoEnergia, combustaoModelo: atualModelo, selecionarCombustao: selecionarAtual, limparCombustao: limparAtual,
    combustaoPrecoCombustivel, veiculosTodos, novoMarca, novoModeloId, novoModelo, modelosNovo, marcasNovo, modelosNovoPorMarca,
    tipoEnergia, novoPrecoEnergia, novoPrecoCombustivelHib, percentualEletrico, kmMensal, erros, resultados, calcular, limparResultados,
    carregandoVeiculos, erroVeiculos, calculando }
}
