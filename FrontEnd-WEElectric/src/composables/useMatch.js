import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useCondutorStore } from '@/stores/condutorStore.js'
import { useAuthStore } from '@/stores/authStore.js'
import { listarVeiculosMatch } from '@/services/veiculosService.js'
import { rankearVeiculos } from '@/utils/matchScoring.js'
import { matchEligibility } from '@/utils/catalogoDomain.js'
import { useSnapshotDeadline } from './useSnapshotDeadline.js'

const CAMPOS_MATCH = [
  'uso_principal',
  'perfil_deslocamento',
  'km_mensal_medio',
  'frequencia_viagens_longas',
  'passageiros_frequentes',
  'prioridade',
  'faixa_investimento',
]

const FREQUENCIAS_COM_FOCO = ['ate_10_mes', 'mais_10_mes']

export function exigeFocoViagem(frequencia) {
  return FREQUENCIAS_COM_FOCO.includes(frequencia)
}

export function useMatch() {
  const condutorStore = useCondutorStore()
  const authStore = useAuthStore()

  // Formulário local — independente do perfil salvo
  const form = reactive({
    possui_carro: '',
    uso_principal: '',
    perfil_deslocamento: '',
    km_mensal_medio: null,
    frequencia_viagens_longas: '',
    passageiros_frequentes: null,
    prioridade: '',
    faixa_investimento: '',
    foco_viagem: '',
  })

  const erros = reactive({})
  const resultados = ref(null)
  const carregando = ref(false)
  const erro = ref(null)

  // Lista de veículos disponíveis — carregada da API
  const veiculosDisponiveis = ref([])
  const carregandoVeiculos = ref(false)
  const filtros = ref({ compra: 'new', linha: 'current', motorizacao: '', combustivel: '' })
  const exclusoes = ref([])
  const percentualEletrico = ref(''), precoCombustivel = ref('6.50'), precoEnergia = ref('0.85'), combustivelCalculo = ref('')
  const resultadoMeta = ref(null)
  useSnapshotDeadline(resultadoMeta, () => { resultados.value = null; exclusoes.value = []; erro.value = 'Avaliação vencida. Calcule o Match novamente.' })

  onMounted(async () => {
    carregandoVeiculos.value = true
    try {
      veiculosDisponiveis.value = await listarVeiculosMatch(filtros.value)
    } catch (e) {
      console.error('Erro ao carregar veículos para o match:', e)
      veiculosDisponiveis.value = []
    } finally {
      carregandoVeiculos.value = false
    }
  })
  watch([filtros, percentualEletrico, precoCombustivel, precoEnergia, combustivelCalculo], () => { resultados.value = null; exclusoes.value = [] }, { deep: true })

  const formularioCompleto = computed(() => {
    const camposBase = CAMPOS_MATCH.every((campo) =>
      form[campo] !== null && form[campo] !== undefined && form[campo] !== '',
    )
    if (!camposBase) return false
    if (exigeFocoViagem(form.frequencia_viagens_longas) && !form.foco_viagem) return false
    return true
  })

  function preencherDoPerfil() {
    const perfil = condutorStore.perfil
    if (!perfil) return false
    for (const campo of Object.keys(form)) {
      if (perfil[campo] !== null && perfil[campo] !== undefined) {
        form[campo] = perfil[campo]
      }
    }
    return true
  }

  // Quando a frequência muda para algo que não exige foco_viagem, zera o campo
  // para evitar enviar valor obsoleto ao backend.
  watch(
    () => form.frequencia_viagens_longas,
    (novo) => {
      if (!exigeFocoViagem(novo)) form.foco_viagem = ''
    },
  )

  async function tentarCarregarPerfil() {
    if (!authStore.estaAutenticado) return
    if (condutorStore.temPerfil) {
      preencherDoPerfil()
      return
    }
    try {
      await condutorStore.buscarMeuPerfil()
      preencherDoPerfil()
    } catch {
      // sem perfil — form fica vazio
    }
  }

  function validar() {
    Object.keys(erros).forEach((k) => delete erros[k])
    let ok = true

    if (!form.uso_principal) { erros.uso_principal = 'Obrigatório'; ok = false }
    if (!form.perfil_deslocamento) { erros.perfil_deslocamento = 'Obrigatório'; ok = false }
    if (form.km_mensal_medio === null || form.km_mensal_medio === '' || form.km_mensal_medio < 0) {
      erros.km_mensal_medio = 'Informe um valor válido'; ok = false
    }
    if (!form.frequencia_viagens_longas) { erros.frequencia_viagens_longas = 'Obrigatório'; ok = false }
    if (form.passageiros_frequentes === null || form.passageiros_frequentes < 1 || form.passageiros_frequentes > 7) {
      erros.passageiros_frequentes = 'Entre 1 e 7'; ok = false
    }
    if (!form.prioridade) { erros.prioridade = 'Obrigatório'; ok = false }
    if (!form.faixa_investimento) { erros.faixa_investimento = 'Obrigatório'; ok = false }
    if (exigeFocoViagem(form.frequencia_viagens_longas) && !form.foco_viagem) {
      erros.foco_viagem = 'Selecione um foco'; ok = false
    }

    return ok
  }

  const exibirFocoViagem = computed(() => exigeFocoViagem(form.frequencia_viagens_longas))

  async function calcularMatch() {
    if (!validar()) return

    carregando.value = true
    erro.value = null

    try {
      const signature = JSON.stringify([form, filtros.value, percentualEletrico.value, precoCombustivel.value, precoEnergia.value, combustivelCalculo.value])
      const vehicles = await listarVeiculosMatch(filtros.value)
      if (signature !== JSON.stringify([form, filtros.value, percentualEletrico.value, precoCombustivel.value, precoEnergia.value, combustivelCalculo.value])) return
      const options = { history: filtros.value.linha === 'history', purchase: filtros.value.compra, electricShare: percentualEletrico.value,
        fuelPrice: Number(precoCombustivel.value.replace(',', '.')), energyPrice: Number(precoEnergia.value.replace(',', '.')), fuel: combustivelCalculo.value || undefined }
      veiculosDisponiveis.value = vehicles.map((v) => ({ ...v, simulation: options }))
      resultadoMeta.value = vehicles[0]?.snapshot || null
      exclusoes.value = vehicles.map((v) => ({ id: v.id, nome: v.nome, ...matchEligibility(v, form, options) })).filter((v) => !v.eligible)
      const ranking = rankearVeiculos(form, veiculosDisponiveis.value, options)
      resultados.value = ranking
    } catch (e) {
      erro.value = 'Erro ao calcular match. Tente novamente.'
      console.error('Erro no cálculo de match:', e)
    } finally {
      carregando.value = false
    }
  }

  function limpar() {
    resultados.value = null
    erro.value = null
  }

  return {
    form,
    filtros, exclusoes, percentualEletrico, precoCombustivel, precoEnergia, combustivelCalculo,
    erros,
    resultados,
    carregando,
    erro,
    formularioCompleto,
    exibirFocoViagem,
    tentarCarregarPerfil,
    calcularMatch,
    limpar,
    // Loading state dos veículos
    carregandoVeiculos,
    veiculosDisponiveis,
  }
}
