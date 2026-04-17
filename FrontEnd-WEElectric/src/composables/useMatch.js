import { computed, reactive, ref } from 'vue'
import { useCondutorStore } from '@/stores/condutorStore.js'
import { useAuthStore } from '@/stores/authStore.js'
import { veiculosMatch } from '@/data/veiculosMatchMock.js'
import { rankearVeiculos } from '@/utils/matchScoring.js'

const CAMPOS_MATCH = [
  'uso_principal',
  'perfil_deslocamento',
  'km_mensal_medio',
  'frequencia_viagens_longas',
  'passageiros_frequentes',
  'prioridade',
  'faixa_investimento',
]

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
  })

  const erros = reactive({})
  const resultados = ref(null)
  const carregando = ref(false)
  const erro = ref(null)

  const formularioCompleto = computed(() =>
    CAMPOS_MATCH.every((campo) =>
      form[campo] !== null && form[campo] !== undefined && form[campo] !== '',
    ),
  )

  /** Preenche o form local com dados do perfil salvo, se existir */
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

  /** Tenta carregar perfil do backend e preencher */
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
      // sem perfil — form fica vazio, o usuário preenche manualmente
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

    return ok
  }

  function calcularMatch() {
    if (!validar()) return

    carregando.value = true
    erro.value = null

    try {
      const ranking = rankearVeiculos(form, veiculosMatch)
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
    erros,
    resultados,
    carregando,
    erro,
    formularioCompleto,
    tentarCarregarPerfil,
    calcularMatch,
    limpar,
  }
}
