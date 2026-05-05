import { defineStore } from 'pinia'
import { computed, reactive, ref } from 'vue'
import {
  listarMarcas,
  listarModelos,
  obterModeloPorId,
} from '../services/modelosService.js'

const MAX_COLUNAS_DESKTOP = 3
const MAX_COLUNAS_MOBILE = 2

function filtrosVazios() {
  return { marca: '', combustivel: '', q: '' }
}

function colunaVazia() {
  return {
    filtros: filtrosVazios(),
    modeloId: null,
    carregandoLista: false,
    carregandoDetalhe: false,
    modelos: [],
    erro: null,
  }
}

export const useModelosStore = defineStore('modelos', () => {
  const marcas = ref([])
  const carregandoMarcas = ref(false)
  const erroGeral = ref(null)
  const detalhesCache = reactive(new Map())
  const colunas = ref([colunaVazia(), colunaVazia()])
  const comparacaoAtiva = ref(false)

  const todasColunasSelecionadas = computed(() =>
    colunas.value.every((c) => c.modeloId != null)
  )

  const podeAdicionarColunaDesktop = computed(
    () => colunas.value.length < MAX_COLUNAS_DESKTOP
  )

  async function carregarMarcas() {
    if (marcas.value.length > 0) return
    carregandoMarcas.value = true
    erroGeral.value = null
    try {
      const resp = await listarMarcas()
      marcas.value = resp.data || []
    } catch (err) {
      erroGeral.value = err.response?.data?.error || 'Erro ao carregar marcas'
    } finally {
      carregandoMarcas.value = false
    }
  }

  async function carregarModelosColuna(idx) {
    const col = colunas.value[idx]
    if (!col) return
    col.carregandoLista = true
    col.erro = null
    try {
      const resp = await listarModelos({
        marca: col.filtros.marca,
        combustivel: col.filtros.combustivel,
      })
      col.modelos = resp.data || []
    } catch (err) {
      col.erro = err.response?.data?.error || 'Erro ao carregar modelos'
      col.modelos = []
    } finally {
      col.carregandoLista = false
    }
  }

  async function selecionarModelo(idx, id) {
    const col = colunas.value[idx]
    if (!col) return
    col.modeloId = id
    comparacaoAtiva.value = false
    if (id == null) return
    if (detalhesCache.has(id)) return
    col.carregandoDetalhe = true
    try {
      const resp = await obterModeloPorId(id)
      detalhesCache.set(id, resp.data)
    } catch (err) {
      col.erro = err.response?.data?.error || 'Erro ao carregar modelo'
    } finally {
      col.carregandoDetalhe = false
    }
  }

  // Seleciona um veículo a combustão retornado pelo endpoint on-demand AutoData.
  // Normaliza os dados para o shape esperado por EspecificacoesLista.
  function selecionarCombustaoColuna(idx, veiculo) {
    const col = colunas.value[idx]
    if (!col) return
    comparacaoAtiva.value = false

    const cacheKey = `combustion_${veiculo.id}`
    col.modeloId = cacheKey

    if (!detalhesCache.has(cacheKey)) {
      const modeloNome = veiculo.nome.startsWith(veiculo.marca + ' ')
        ? veiculo.nome.slice(veiculo.marca.length + 1)
        : veiculo.nome

      detalhesCache.set(cacheKey, {
        id: veiculo.id,
        modelo: modeloNome,
        marca: veiculo.marca,
        ano: veiculo.ano ?? null,
        combustivel: 'combustao',
        imagem_url: null,
        descricao: null,
        specs: {
          consumo_cidade: veiculo.consumo_cidade ?? null,
          consumo_estrada: veiculo.consumo_estrada ?? null,
          consumo_cidade_eletrico: null,
          consumo_estrada_eletrico: null,
          autonomia_km: null,
          potencia_eletrica_cv: null,
          potencia_combustao_cv: null,
          potencia_combinada_cv: null,
          porta_malas_l: null,
          preco_base: null,
          tempo_0_100: null,
        },
      })
    }
  }

  function detalheSelecionado(idx) {
    const col = colunas.value[idx]
    if (!col || col.modeloId == null) return null
    return detalhesCache.get(col.modeloId) || null
  }

  function atualizarFiltro(idx, filtrosParciais) {
    const col = colunas.value[idx]
    if (!col) return
    Object.assign(col.filtros, filtrosParciais)
    col.modeloId = null
    comparacaoAtiva.value = false
    // Combustão é buscada on-demand via AutoData — não há lista para pré-carregar
    if (col.filtros.combustivel !== 'combustao') {
      carregarModelosColuna(idx)
    }
  }

  function adicionarColuna() {
    if (colunas.value.length >= MAX_COLUNAS_DESKTOP) return
    const nova = colunaVazia()
    colunas.value.push(nova)
    comparacaoAtiva.value = false
    carregarModelosColuna(colunas.value.length - 1)
  }

  function removerColuna(idx) {
    if (colunas.value.length <= 2) return
    colunas.value.splice(idx, 1)
    comparacaoAtiva.value = false
  }

  function ativarComparacao() {
    if (todasColunasSelecionadas.value) comparacaoAtiva.value = true
  }

  function recomecar() {
    comparacaoAtiva.value = false
    colunas.value = [colunaVazia(), colunaVazia()]
    colunas.value.forEach((_, idx) => carregarModelosColuna(idx))
  }

  return {
    marcas,
    carregandoMarcas,
    erroGeral,
    colunas,
    MAX_COLUNAS_DESKTOP,
    MAX_COLUNAS_MOBILE,
    podeAdicionarColunaDesktop,
    carregarMarcas,
    carregarModelosColuna,
    selecionarModelo,
    selecionarCombustaoColuna,
    detalheSelecionado,
    atualizarFiltro,
    adicionarColuna,
    removerColuna,
    comparacaoAtiva,
    todasColunasSelecionadas,
    ativarComparacao,
    recomecar,
  }
})
