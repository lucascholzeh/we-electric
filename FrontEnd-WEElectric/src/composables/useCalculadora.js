import { computed, onMounted, reactive, ref, watch } from 'vue'
import {
  PRECO_GASOLINA_LITRO,
  PRECO_ENERGIA_RESIDENCIAL,
  PRECO_ENERGIA_POSTO,
  KM_MENSAL_PADRAO,
  formatarMoeda,
} from '@/utils/custos.js'
import { listarVeiculosCalculadora } from '@/services/veiculosService.js'

function parseNumero(valor) {
  if (valor === null || valor === undefined || valor === '') return null
  const limpo = String(valor).replace(/\s/g, '').replace(',', '.')
  const n = Number(limpo)
  return Number.isFinite(n) && n > 0 ? n : null
}

export function useCalculadora() {
  // --- Mode ---
  const modoVeiculo = ref('eletrico')

  // --- Listas remotas de elétricos/híbridos (pré-carregadas) ---
  const veiculosEletricos = ref([])
  const veiculosHibridos = ref([])
  const carregandoVeiculos = ref(false)
  const erroVeiculos = ref(null)

  onMounted(async () => {
    carregandoVeiculos.value = true
    erroVeiculos.value = null
    try {
      const todos = await listarVeiculosCalculadora()
      veiculosEletricos.value = todos.filter((v) => v.combustivel === 'eletrico')
      veiculosHibridos.value = todos.filter((v) => v.combustivel === 'hibrido' || v.combustivel === 'combustao')
    } catch (e) {
      erroVeiculos.value = 'Não foi possível carregar a lista de veículos.'
      console.error('Erro ao carregar veículos:', e)
    } finally {
      carregandoVeiculos.value = false
    }
  })

  // --- Combustion: seleção via SeletorVeiculoCombustao ---
  const combustaoModelo = ref(null)

  function selecionarCombustao(veiculo) {
    combustaoModelo.value = veiculo
  }

  function limparCombustao() {
    combustaoModelo.value = null
  }

  const combustaoPrecoCombustivel = ref(String(PRECO_GASOLINA_LITRO).replace('.', ','))

  // --- New vehicle (electric / hybrid) ---
  const novoModeloId = ref('')
  const tipoEnergia = ref('residencial')
  const novoPrecoEnergia = ref(String(PRECO_ENERGIA_RESIDENCIAL).replace('.', ','))
  const novoPrecoCombustivelHib = ref(String(PRECO_GASOLINA_LITRO).replace('.', ','))
  const percentualEletrico = ref(70)

  const modelosNovo = computed(() =>
    modoVeiculo.value === 'hibrido' ? veiculosHibridos.value : veiculosEletricos.value,
  )

  const novoModelo = computed(() =>
    modelosNovo.value.find((v) => v.id === novoModeloId.value) || null,
  )

  watch(tipoEnergia, (tipo) => {
    novoPrecoEnergia.value = tipo === 'posto'
      ? String(PRECO_ENERGIA_POSTO).replace('.', ',')
      : String(PRECO_ENERGIA_RESIDENCIAL).replace('.', ',')
  })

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
    // Garantir número — campos do banco podem chegar como string
    const consumoComb = Number(combustaoModelo.value.consumo) || null
    const consumoKwh = Number(novoModelo.value.consumoKwh) || null

    if (!consumoComb) {
      erros.combustaoModelo = 'Veículo sem dado de consumo cadastrado'
      return
    }
    if (!consumoKwh) {
      erros.novoModelo = 'Veículo sem dado de consumo elétrico cadastrado'
      return
    }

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
      kmMensal: km,
      consumoAtual: consumoComb,
      precoCombFmt: `R$ ${String(combustaoPrecoCombustivel.value).replace('.', ',')}/L`,
      precoEnergiaFmt: `R$ ${String(novoPrecoEnergia.value).replace('.', ',')}/kWh`,
    }
  }

  function limparResultados() {
    resultados.value = null
  }

  return {
    modoVeiculo,
    // Combustion
    combustaoModelo,
    selecionarCombustao,
    limparCombustao,
    combustaoPrecoCombustivel,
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
    // Loading state
    carregandoVeiculos,
    erroVeiculos,
  }
}
