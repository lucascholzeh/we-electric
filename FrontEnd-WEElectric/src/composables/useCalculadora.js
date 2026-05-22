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

  // --- Listas remotas (todos os veículos do banco) ---
  // veiculosTodos: união de cars + combustion_vehicles do banco (via /v1/veiculos).
  // Inclui elétricos, híbridos e veículos a combustão. Usado tanto pelo bloco
  // do veículo atual (qualquer tipo) quanto pelo bloco do novo veículo
  // (filtrado por elétrico/híbrido conforme o modo).
  const veiculosTodos = ref([])
  const carregandoVeiculos = ref(false)
  const erroVeiculos = ref(null)

  onMounted(async () => {
    carregandoVeiculos.value = true
    erroVeiculos.value = null
    try {
      veiculosTodos.value = await listarVeiculosCalculadora()
    } catch (e) {
      erroVeiculos.value = 'Não foi possível carregar a lista de veículos.'
      console.error('Erro ao carregar veículos:', e)
    } finally {
      carregandoVeiculos.value = false
    }
  })

  const veiculosEletricos = computed(() =>
    veiculosTodos.value.filter((v) => v.combustivel === 'eletrico'),
  )
  const veiculosHibridos = computed(() =>
    veiculosTodos.value.filter((v) => v.combustivel === 'hibrido'),
  )

  // --- Atual (qualquer tipo: combustão / elétrico / híbrido) ---
  const atualModelo = ref(null)

  function selecionarAtual(veiculo) {
    atualModelo.value = veiculo
  }

  function limparAtual() {
    atualModelo.value = null
  }

  // Categoria efetiva do veículo atual — usado para condicionar a UI
  // (ex: mostrar campo "Preço do combustível" só se for combustão pura).
  // Híbridos têm consumoL E consumoKwh; elétricos só consumoKwh; combustão só consumoL.
  const atualCategoria = computed(() => atualModelo.value?.combustivel ?? null)

  // Compat: aliases mantidos para minimizar mudanças no resto do código
  const combustaoModelo = atualModelo
  const selecionarCombustao = selecionarAtual
  const limparCombustao = limparAtual

  const combustaoPrecoCombustivel = ref(String(PRECO_GASOLINA_LITRO).replace('.', ','))
  const atualPrecoEnergia = ref(String(PRECO_ENERGIA_RESIDENCIAL).replace('.', ','))
  const atualTipoEnergia = ref('residencial')

  watch(atualTipoEnergia, (tipo) => {
    atualPrecoEnergia.value = tipo === 'posto'
      ? String(PRECO_ENERGIA_POSTO).replace('.', ',')
      : String(PRECO_ENERGIA_RESIDENCIAL).replace('.', ',')
  })

  // --- New vehicle (electric / hybrid) ---
  const novoMarca = ref('')          // marca selecionada (string)
  const novoModeloId = ref('')       // id do modelo final
  const tipoEnergia = ref('residencial')
  const novoPrecoEnergia = ref(String(PRECO_ENERGIA_RESIDENCIAL).replace('.', ','))
  const novoPrecoCombustivelHib = ref(String(PRECO_GASOLINA_LITRO).replace('.', ','))
  const percentualEletrico = ref(70)

  // Canoniza nome de marca (Title Case com casos especiais)
  const ALIASES_MARCA = {
    'caoa chery':  'CAOA Chery',
    'chery':       'Chery',
    'gwm':         'GWM',
    'byd':         'BYD',
    'bmw':         'BMW',
    'gac':         'GAC',
    'mini':        'MINI',
    'land-rover':  'Land Rover',
    'land rover':  'Land Rover',
  }
  function canonizar(marca) {
    if (!marca) return ''
    const key = marca.toLowerCase().trim()
    if (ALIASES_MARCA[key]) return ALIASES_MARCA[key]
    return marca
      .toLowerCase()
      .replace(/(?:^|\s|-)\S/g, (c) => c.toUpperCase())
      .trim()
  }

  // Modelos disponíveis pelo modo (elétrico/híbrido), com marca canonizada
  const modelosNovo = computed(() => {
    const lista = modoVeiculo.value === 'hibrido' ? veiculosHibridos.value : veiculosEletricos.value
    return lista.map((v) => ({ ...v, marcaCanon: canonizar(v.marca) }))
  })

  // Marcas únicas (canonizadas) que possuem ao menos um modelo no modo atual
  const marcasNovo = computed(() => {
    const set = new Set()
    modelosNovo.value.forEach((v) => v.marcaCanon && set.add(v.marcaCanon))
    return [...set].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  })

  // Modelos filtrados pela marca selecionada
  const modelosNovoPorMarca = computed(() => {
    if (!novoMarca.value) return []
    return modelosNovo.value
      .filter((v) => v.marcaCanon === novoMarca.value)
      .sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'))
  })

  const novoModelo = computed(() =>
    modelosNovo.value.find((v) => v.id === novoModeloId.value) || null,
  )

  watch(tipoEnergia, (tipo) => {
    novoPrecoEnergia.value = tipo === 'posto'
      ? String(PRECO_ENERGIA_POSTO).replace('.', ',')
      : String(PRECO_ENERGIA_RESIDENCIAL).replace('.', ',')
  })

  watch(modoVeiculo, () => {
    novoMarca.value = ''
    novoModeloId.value = ''
    resultados.value = null
  })

  watch(novoMarca, () => {
    // Limpar modelo ao trocar a marca
    novoModeloId.value = ''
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

    if (!atualModelo.value) {
      erros.combustaoModelo = 'Selecione seu veículo atual'
      valido = false
    }

    const cat = atualCategoria.value
    // Combustão pura → exige preço do combustível
    if (cat === 'combustao') {
      const precoComb = parseNumero(combustaoPrecoCombustivel.value)
      if (!precoComb) {
        erros.combustaoPreco = 'Informe o preço do combustível'
        valido = false
      }
    }
    // Elétrico/híbrido → exige preço da energia (e híbrido também o do combustível)
    if (cat === 'eletrico' || cat === 'hibrido') {
      const precoEn = parseNumero(atualPrecoEnergia.value)
      if (!precoEn) {
        erros.atualPrecoEnergia = 'Informe o preço da energia'
        valido = false
      }
    }
    if (cat === 'hibrido') {
      const precoComb = parseNumero(combustaoPrecoCombustivel.value)
      if (!precoComb) {
        erros.combustaoPreco = 'Informe o preço do combustível'
        valido = false
      }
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

  /**
   * Calcula o custo mensal de um veículo, generalizado para qualquer tipo
   * (combustão / elétrico / híbrido). Para o atual (que aceita qualquer tipo),
   * usa heurísticas baseadas no `combustivel` e nos campos disponíveis.
   */
  function calcularCustoMensal({ veiculo, km, precoComb, precoEnergia, pctEletrico = 1 }) {
    if (!veiculo) return null
    const cat = veiculo.combustivel
    const cL = Number(veiculo.consumoL) || null      // km/L (combustão)
    const cKwh = Number(veiculo.consumoKwh) || null  // km/kWh (elétrico)

    if (cat === 'combustao') {
      if (!cL || !precoComb) return null
      return (km / cL) * precoComb
    }
    if (cat === 'eletrico') {
      if (!cKwh || !precoEnergia) return null
      return (km / cKwh) * precoEnergia
    }
    if (cat === 'hibrido') {
      if (!cKwh || !cL || !precoEnergia || !precoComb) return null
      const kmE = km * pctEletrico
      const kmC = km * (1 - pctEletrico)
      return (kmE / cKwh) * precoEnergia + (kmC / cL) * precoComb
    }
    return null
  }

  function calcular() {
    if (!validar()) return

    const km = parseNumero(kmMensal.value)
    const precoComb = parseNumero(combustaoPrecoCombustivel.value)
    const precoEnergiaAtual = parseNumero(atualPrecoEnergia.value)
    const precoEnergiaNovo = parseNumero(novoPrecoEnergia.value)

    // Custo do veículo atual (qualquer tipo)
    // Para híbrido como veículo atual, assume 50/50 elétrico/combustão como aproximação razoável.
    const custoAtual = calcularCustoMensal({
      veiculo: atualModelo.value,
      km,
      precoComb,
      precoEnergia: precoEnergiaAtual,
      pctEletrico: 0.5,
    })

    if (custoAtual == null) {
      erros.combustaoModelo = 'Veículo sem dados de consumo suficientes'
      return
    }

    // Custo do novo veículo
    const precoHibComb = parseNumero(novoPrecoCombustivelHib.value)
    const custoNovo = calcularCustoMensal({
      veiculo: novoModelo.value,
      km,
      precoComb: precoHibComb,
      precoEnergia: precoEnergiaNovo,
      pctEletrico: percentualEletrico.value / 100,
    })

    if (custoNovo == null) {
      erros.novoModelo = 'Veículo sem dados de consumo suficientes'
      return
    }

    const economiaMensal = custoAtual - custoNovo
    const economiaAnual = economiaMensal * 12

    // Consumo do atual a exibir (km/L se combustão, km/kWh se elétrico, km/L se híbrido)
    const consumoAtualExibir =
      atualCategoria.value === 'eletrico'
        ? Number(atualModelo.value.consumoKwh) || null
        : Number(atualModelo.value.consumoL) || Number(atualModelo.value.consumo) || null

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
      consumoAtual: consumoAtualExibir,
      consumoAtualUnidade: atualCategoria.value === 'eletrico' ? 'km/kWh' : 'km/L',
      categoriaAtual: atualCategoria.value,
    }
  }

  function limparResultados() {
    resultados.value = null
  }

  return {
    modoVeiculo,
    // Atual (any type)
    atualModelo,
    atualCategoria,
    selecionarAtual,
    limparAtual,
    atualPrecoEnergia,
    atualTipoEnergia,
    // Compat aliases
    combustaoModelo,
    selecionarCombustao,
    limparCombustao,
    combustaoPrecoCombustivel,
    // Fontes de dados unificadas
    veiculosTodos,
    // New vehicle
    novoMarca,
    novoModeloId,
    novoModelo,
    modelosNovo,
    marcasNovo,
    modelosNovoPorMarca,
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
