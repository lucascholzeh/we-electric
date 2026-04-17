import { computed, reactive, ref, watch } from 'vue'
import {
  PRECO_GASOLINA_LITRO,
  PRECO_ENERGIA_RESIDENCIAL,
  PRECO_ENERGIA_POSTO,
  KM_MENSAL_PADRAO,
  formatarMoeda,
} from '@/utils/custos.js'
import { veiculosCombustao, veiculosEletricos, veiculosHibridos } from '@/data/veiculosMock.js'

function parseNumero(valor) {
  if (valor === null || valor === undefined || valor === '') return null
  const limpo = String(valor).replace(/\s/g, '').replace(',', '.')
  const n = Number(limpo)
  return Number.isFinite(n) && n > 0 ? n : null
}

export function useCalculadora() {
  // --- Mode ---
  const modoVeiculo = ref('eletrico')

  // --- Combustion (current vehicle) ---
  const combustaoModeloId = ref('')
  const combustaoPrecoCombustivel = ref(String(PRECO_GASOLINA_LITRO).replace('.', ','))

  const combustaoModelo = computed(() =>
    veiculosCombustao.find((v) => v.id === combustaoModeloId.value) || null
  )

  // --- New vehicle (electric / hybrid) ---
  const novoModeloId = ref('')
  const tipoEnergia = ref('residencial')
  const novoPrecoEnergia = ref(String(PRECO_ENERGIA_RESIDENCIAL).replace('.', ','))
  const novoPrecoCombustivelHib = ref(String(PRECO_GASOLINA_LITRO).replace('.', ','))
  const percentualEletrico = ref(70)

  const modelosNovo = computed(() =>
    modoVeiculo.value === 'hibrido' ? veiculosHibridos : veiculosEletricos
  )

  const novoModelo = computed(() =>
    modelosNovo.value.find((v) => v.id === novoModeloId.value) || null
  )

  // Auto-set energy price when toggle changes
  watch(tipoEnergia, (tipo) => {
    novoPrecoEnergia.value = tipo === 'posto'
      ? String(PRECO_ENERGIA_POSTO).replace('.', ',')
      : String(PRECO_ENERGIA_RESIDENCIAL).replace('.', ',')
  })

  // Reset new vehicle selection when mode changes
  watch(modoVeiculo, () => {
    novoModeloId.value = ''
    resultados.value = null
  })

  // --- Shared ---
  const kmMensal = ref(String(KM_MENSAL_PADRAO))
  const erros = reactive({})
  const resultados = ref(null)

  function limparErros() {
    Object.keys(erros).forEach((k) => delete erros[k])
  }

  function validar() {
    limparErros()
    let valido = true

    if (!combustaoModelo.value) {
      erros.combustaoModelo = 'Selecione seu veículo atual'
      valido = false
    }

    const precoComb = parseNumero(combustaoPrecoCombustivel.value)
    if (!precoComb) {
      erros.combustaoPreco = 'Informe o preço do combustível'
      valido = false
    }

    if (!novoModelo.value) {
      erros.novoModelo = 'Selecione o novo veículo'
      valido = false
    }

    const precoEnergia = parseNumero(novoPrecoEnergia.value)
    if (!precoEnergia) {
      erros.novoPrecoEnergia = 'Informe o preço da energia'
      valido = false
    }

    if (modoVeiculo.value === 'hibrido') {
      const precoHibComb = parseNumero(novoPrecoCombustivelHib.value)
      if (!precoHibComb) {
        erros.novoPrecoCombHib = 'Informe o preço do combustível'
        valido = false
      }
    }

    const km = parseNumero(kmMensal.value)
    if (!km) {
      erros.kmMensal = 'Informe a quilometragem mensal'
      valido = false
    }

    return valido
  }

  function calcular() {
    if (!validar()) return

    const km = parseNumero(kmMensal.value)
    const precoComb = parseNumero(combustaoPrecoCombustivel.value)
    const precoEnergia = parseNumero(novoPrecoEnergia.value)
    const consumoComb = combustaoModelo.value.consumo
    const consumoKwh = novoModelo.value.consumoKwh

    const custoAtual = (km / consumoComb) * precoComb

    let custoNovo
    if (modoVeiculo.value === 'hibrido') {
      const pctElet = percentualEletrico.value / 100
      const consumoHibL = novoModelo.value.consumoL
      const precoHibComb = parseNumero(novoPrecoCombustivelHib.value)
      const kmEletrico = km * pctElet
      const kmCombustao = km * (1 - pctElet)
      custoNovo =
        (kmEletrico / consumoKwh) * precoEnergia +
        (kmCombustao / consumoHibL) * precoHibComb
    } else {
      custoNovo = (km / consumoKwh) * precoEnergia
    }

    const economiaMensal = custoAtual - custoNovo
    const economiaAnual = economiaMensal * 12

    resultados.value = {
      custoAtual,
      custoNovo,
      economiaMensal,
      economiaAnual,
      custoAtualFmt: formatarMoeda(custoAtual),
      custoNovoFmt: formatarMoeda(custoNovo),
      economiaMensalFmt: formatarMoeda(Math.abs(economiaMensal)),
      economiaAnualFmt: formatarMoeda(Math.abs(economiaAnual)),
      economiaPositiva: economiaMensal >= 0,
    }
  }

  function limparResultados() {
    resultados.value = null
  }

  return {
    modoVeiculo,
    // Combustion
    combustaoModeloId,
    combustaoModelo,
    combustaoPrecoCombustivel,
    veiculosCombustao,
    // New vehicle
    novoModeloId,
    novoModelo,
    modelosNovo,
    tipoEnergia,
    novoPrecoEnergia,
    novoPrecoCombustivelHib,
    percentualEletrico,
    // Shared
    kmMensal,
    erros,
    resultados,
    calcular,
    limparResultados,
  }
}
