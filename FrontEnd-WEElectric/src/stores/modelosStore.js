import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { carregarCatalogo } from '@/services/veiculosService.js'
import { catalogoClient } from '@/services/catalogoService.js'
import { adaptVehicle } from '@/utils/catalogoDomain.js'
import { useSnapshotDeadline } from '@/composables/useSnapshotDeadline.js'
const MAX_COLUNAS_DESKTOP = 3, MAX_COLUNAS_MOBILE = 2
const emptyColumn = () => ({ filtros: { marca: '', combustivel: '', q: '' }, modeloId: null, detalhe: null, modelos: [], carregandoLista: false, carregandoDetalhe: false, erro: null })
export const useModelosStore = defineStore('modelos', () => {
  const marcas = ref([]), carregandoMarcas = ref(false), erroGeral = ref(null), colunas = ref([emptyColumn(), emptyColumn()]), comparacaoAtiva = ref(false)
  const filtrosCatalogo = ref({ compra: 'new', linha: 'history', motorizacao: '', combustivel: '' }), catalogo = ref([]), meta = ref(null), carregandoComparacao = ref(false)
  useSnapshotDeadline(meta, () => { comparacaoAtiva.value = false; colunas.value.forEach((c) => { c.detalhe = null }); erroGeral.value = 'Avaliação vencida. Atualize a comparação.' })
  const todasColunasSelecionadas = computed(() => colunas.value.every((c) => c.modeloId != null))
  const podeAdicionarColunaDesktop = computed(() => colunas.value.length < MAX_COLUNAS_DESKTOP)
  let request = 0
  async function carregarMarcas() {
    const token = ++request
    carregandoMarcas.value = true; erroGeral.value = null; comparacaoAtiva.value = false
    try {
      const snapshot = await carregarCatalogo(filtrosCatalogo.value)
      if (token !== request) return
      catalogo.value = snapshot.vehicles; meta.value = snapshot.meta
      marcas.value = snapshot.facets.marcas.map((nome) => ({ id: nome, nome }))
      colunas.value.forEach((col, idx) => { col.modeloId = null; col.detalhe = null; carregarModelosColuna(idx) })
    } catch { if (token === request) { catalogo.value = []; erroGeral.value = 'Catálogo indisponível. Atualize e tente novamente.' } }
    finally { if (token === request) carregandoMarcas.value = false }
  }
  function carregarModelosColuna(idx) {
    const col = colunas.value[idx]
    if (!col) return
    col.modelos = catalogo.value.filter((v) => (!col.filtros.marca || v.marca === col.filtros.marca) && (!col.filtros.combustivel || v.combustivel === col.filtros.combustivel))
  }
  function selecionarModelo(idx, id) {
    const col = colunas.value[idx]
    if (!col) return
    col.modeloId = id || null; col.detalhe = catalogo.value.find((v) => v.id === id) || null
    comparacaoAtiva.value = false; col.erro = null
  }
  function selecionarCombustaoColuna(idx, vehicle) { selecionarModelo(idx, vehicle?.id) }
  function detalheSelecionado(idx) { return colunas.value[idx]?.detalhe || null }
  function atualizarFiltro(idx, parciais) {
    const col = colunas.value[idx]
    if (!col) return
    Object.assign(col.filtros, parciais); selecionarModelo(idx, null); carregarModelosColuna(idx)
  }
  async function atualizarCatalogo(filters) { filtrosCatalogo.value = filters; colunas.value = colunas.value.map(() => emptyColumn()); await carregarMarcas() }
  function adicionarColuna() { if (colunas.value.length < 3) { colunas.value.push(emptyColumn()); comparacaoAtiva.value = false; carregarModelosColuna(colunas.value.length - 1) } }
  function removerColuna(idx) { if (colunas.value.length > 2) { colunas.value.splice(idx, 1); comparacaoAtiva.value = false } }
  async function ativarComparacao() {
    if (!todasColunasSelecionadas.value || carregandoComparacao.value) return
    const ids = colunas.value.map((c) => c.modeloId), purchase = filtrosCatalogo.value.compra
    carregandoComparacao.value = true; erroGeral.value = null; comparacaoAtiva.value = false
    try {
      const snapshot = await catalogoClient.details(ids, purchase)
      if (purchase !== filtrosCatalogo.value.compra || JSON.stringify(ids) !== JSON.stringify(colunas.value.map((c) => c.modeloId))) return
      colunas.value.forEach((col, idx) => { col.detalhe = adaptVehicle(snapshot.vehicles[idx], snapshot.meta, purchase) })
      meta.value = snapshot.meta; comparacaoAtiva.value = true
    } catch { erroGeral.value = 'Catálogo indisponível ou vencido. Atualize a seleção e tente novamente.' }
    finally { carregandoComparacao.value = false }
  }
  function recomecar() { comparacaoAtiva.value = false; colunas.value = [emptyColumn(), emptyColumn()]; carregarMarcas() }
  return { marcas, carregandoMarcas, erroGeral, colunas, filtrosCatalogo, meta, carregandoComparacao, MAX_COLUNAS_DESKTOP, MAX_COLUNAS_MOBILE,
    podeAdicionarColunaDesktop, carregarMarcas, carregarModelosColuna, selecionarModelo, selecionarCombustaoColuna, detalheSelecionado,
    atualizarFiltro, atualizarCatalogo, adicionarColuna, removerColuna, comparacaoAtiva, todasColunasSelecionadas, ativarComparacao, recomecar }
})
