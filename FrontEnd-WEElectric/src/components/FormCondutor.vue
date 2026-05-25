<template>
  <form @submit.prevent="handleSubmit" class="space-y-6">
    <div v-if="erroGeral" class="bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3">
      <p class="text-red-400 text-sm font-body">{{ erroGeral }}</p>
    </div>

    <!-- Uso atual -->
    <fieldset class="space-y-4">
      <legend class="font-heading font-bold text-base text-off-white mb-2">Uso atual</legend>

      <div>
        <label class="block font-body text-sm text-gray-300 mb-1.5">Você possui um carro hoje?</label>
        <SelectCustom v-model="form.possui_carro" :opcoes="OPCOES_POSSUI" :has-error="!!erros.possui_carro" />
        <p v-if="erros.possui_carro" class="text-red-400 text-xs mt-1 font-body">{{ erros.possui_carro }}</p>
      </div>

      <div>
        <label class="block font-body text-sm text-gray-300 mb-1.5">Qual o uso principal do veículo?</label>
        <SelectCustom v-model="form.uso_principal" :opcoes="OPCOES_USO" :has-error="!!erros.uso_principal" />
        <p v-if="erros.uso_principal" class="text-red-400 text-xs mt-1 font-body">{{ erros.uso_principal }}</p>
      </div>
    </fieldset>

    <!-- Deslocamento -->
    <fieldset class="space-y-4">
      <legend class="font-heading font-bold text-base text-off-white mb-2">Deslocamento</legend>

      <div>
        <label class="block font-body text-sm text-gray-300 mb-1.5">Como é seu deslocamento diário?</label>
        <SelectCustom v-model="form.perfil_deslocamento" :opcoes="OPCOES_DESLOCAMENTO" :has-error="!!erros.perfil_deslocamento" />
        <p v-if="erros.perfil_deslocamento" class="text-red-400 text-xs mt-1 font-body">{{ erros.perfil_deslocamento }}</p>
      </div>

      <div>
        <label for="fc-km" class="block font-body text-sm text-gray-300 mb-1.5">Quantos km você roda por mês, em média?</label>
        <input
          id="fc-km"
          v-model.number="form.km_mensal_medio"
          type="number"
          min="0"
          placeholder="Ex: 1500"
          :class="inputCls"
        />
        <p v-if="erros.km_mensal_medio" class="text-red-400 text-xs mt-1 font-body">{{ erros.km_mensal_medio }}</p>
      </div>

      <div>
        <label class="block font-body text-sm text-gray-300 mb-1.5">Com que frequência você faz viagens de 300km+?</label>
        <SelectCustom v-model="form.frequencia_viagens_longas" :opcoes="OPCOES_VIAGENS" :has-error="!!erros.frequencia_viagens_longas" />
        <p v-if="erros.frequencia_viagens_longas" class="text-red-400 text-xs mt-1 font-body">{{ erros.frequencia_viagens_longas }}</p>
      </div>

      <div v-if="exibirFocoViagem">
        <label class="block font-body text-sm text-gray-300 mb-1.5">Nas viagens longas, o que mais importa?</label>
        <SelectCustom v-model="form.foco_viagem" :opcoes="OPCOES_FOCO_VIAGEM" :has-error="!!erros.foco_viagem" />
        <p v-if="erros.foco_viagem" class="text-red-400 text-xs mt-1 font-body">{{ erros.foco_viagem }}</p>
      </div>
    </fieldset>

    <!-- Capacidade e prioridade -->
    <fieldset class="space-y-4">
      <legend class="font-heading font-bold text-base text-off-white mb-2">Preferências</legend>

      <div>
        <label for="fc-pass" class="block font-body text-sm text-gray-300 mb-1.5">Quantos passageiros você costuma levar? (incluindo você)</label>
        <input
          id="fc-pass"
          v-model.number="form.passageiros_frequentes"
          type="number"
          min="1"
          max="7"
          placeholder="Ex: 2"
          :class="inputCls"
        />
        <p v-if="erros.passageiros_frequentes" class="text-red-400 text-xs mt-1 font-body">{{ erros.passageiros_frequentes }}</p>
      </div>

      <div>
        <label class="block font-body text-sm text-gray-300 mb-1.5">Qual sua prioridade no veículo?</label>
        <SelectCustom v-model="form.prioridade" :opcoes="OPCOES_PRIORIDADE" :has-error="!!erros.prioridade" />
        <p v-if="erros.prioridade" class="text-red-400 text-xs mt-1 font-body">{{ erros.prioridade }}</p>
      </div>
    </fieldset>

    <!-- Investimento -->
    <fieldset class="space-y-4">
      <legend class="font-heading font-bold text-base text-off-white mb-2">Investimento</legend>

      <div>
        <label class="block font-body text-sm text-gray-300 mb-1.5">Orçamento disponível para o veículo</label>
        <SelectCustom v-model="form.faixa_investimento" :opcoes="OPCOES_INVESTIMENTO" :has-error="!!erros.faixa_investimento" />
        <p v-if="erros.faixa_investimento" class="text-red-400 text-xs mt-1 font-body">{{ erros.faixa_investimento }}</p>
      </div>
    </fieldset>

    <div class="flex gap-3">
      <button
        v-if="cancelavel"
        type="button"
        @click="$emit('cancelar')"
        class="flex-1 py-3 rounded-lg border border-surface3 text-gray-300 font-body text-sm hover:border-gray-500 hover:text-off-white transition-colors duration-200"
      >
        Cancelar
      </button>
      <button
        type="submit"
        :disabled="condutorStore.carregando"
        class="flex-1 py-3 rounded-lg bg-primary text-dark font-heading font-bold text-sm hover:bg-primary-dark transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {{ condutorStore.carregando ? 'Salvando...' : 'Salvar perfil' }}
      </button>
    </div>
  </form>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useCondutorStore } from '@/stores/condutorStore.js'
import SelectCustom from '@/components/shared/SelectCustom.vue'

const FREQUENCIAS_COM_FOCO = ['ate_10_mes', 'mais_10_mes']

const OPCOES_POSSUI = [
  { value: 'sim', label: 'Sim' },
  { value: 'nao', label: 'Não, não tenho carro' },
]
const OPCOES_USO = [
  { value: 'trabalho', label: 'Trabalho' },
  { value: 'lazer', label: 'Lazer' },
  { value: 'familia', label: 'Família' },
  { value: 'misto', label: 'Misto' },
]
const OPCOES_DESLOCAMENTO = [
  { value: 'cidade_curta', label: 'Cidade — curtas distâncias (~20km)' },
  { value: 'cidade_longa', label: 'Cidade — longas distâncias (~70km)' },
  { value: 'estrada_curta', label: 'Estrada — cidades próximas (~60km)' },
  { value: 'estrada_longa', label: 'Estrada — longas distâncias (100km+)' },
]
const OPCOES_VIAGENS = [
  { value: 'nunca', label: 'Não faço' },
  { value: 'ate_3_mes', label: '1 a 3 por mês' },
  { value: 'ate_10_mes', label: '3 a 10 por mês' },
  { value: 'mais_10_mes', label: 'Mais de 10 por mês' },
]
const OPCOES_PRIORIDADE = [
  { value: 'economia', label: 'Economia' },
  { value: 'conforto', label: 'Conforto' },
  { value: 'performance', label: 'Performance' },
  { value: 'sustentabilidade', label: 'Sustentabilidade' },
]
const OPCOES_INVESTIMENTO = [
  { value: 'nao_definido', label: 'Não definido' },
  { value: 'ate_80k', label: 'Até R$ 80 mil' },
  { value: '80k_150k', label: 'R$ 80 mil – R$ 150 mil' },
  { value: '150k_250k', label: 'R$ 150 mil – R$ 250 mil' },
  { value: '250k_mais', label: 'Acima de R$ 250 mil' },
]
const OPCOES_FOCO_VIAGEM = [
  { value: 'conforto_economia', label: 'Conforto e economia (rodar mais, gastar menos)' },
  { value: 'performance', label: 'Performance (chegar rápido, retomadas fortes)' },
  { value: 'equilibrado', label: 'Equilibrado' },
]

const props = defineProps({
  valoresIniciais: { type: Object, default: null },
  cancelavel: { type: Boolean, default: false },
})
const emit = defineEmits(['salvo', 'cancelar'])
const condutorStore = useCondutorStore()

const inputCls = 'w-full px-4 py-3 rounded-lg bg-surface2 border border-surface3 text-off-white font-body text-sm placeholder-gray-500 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/30 transition-colors duration-200 appearance-none box-border pr-10'

const form = reactive({
  possui_carro: props.valoresIniciais?.possui_carro || '',
  perfil_deslocamento: props.valoresIniciais?.perfil_deslocamento || '',
  km_mensal_medio: props.valoresIniciais?.km_mensal_medio ?? null,
  frequencia_viagens_longas: props.valoresIniciais?.frequencia_viagens_longas || '',
  faixa_investimento: props.valoresIniciais?.faixa_investimento || '',
  passageiros_frequentes: props.valoresIniciais?.passageiros_frequentes ?? null,
  prioridade: props.valoresIniciais?.prioridade || '',
  uso_principal: props.valoresIniciais?.uso_principal || '',
  foco_viagem: props.valoresIniciais?.foco_viagem || '',
})

const erros = reactive({})
const erroGeral = ref('')

const exibirFocoViagem = computed(() => FREQUENCIAS_COM_FOCO.includes(form.frequencia_viagens_longas))

watch(
  () => form.frequencia_viagens_longas,
  (novo) => {
    if (!FREQUENCIAS_COM_FOCO.includes(novo)) form.foco_viagem = ''
  },
)

function validar() {
  Object.keys(erros).forEach(k => delete erros[k])
  let ok = true
  if (!form.possui_carro) { erros.possui_carro = 'Obrigatório'; ok = false }
  if (!form.perfil_deslocamento) { erros.perfil_deslocamento = 'Obrigatório'; ok = false }
  if (form.km_mensal_medio === null || form.km_mensal_medio === '' || form.km_mensal_medio < 0) { erros.km_mensal_medio = 'Informe um valor válido'; ok = false }
  if (!form.frequencia_viagens_longas) { erros.frequencia_viagens_longas = 'Obrigatório'; ok = false }
  if (!form.faixa_investimento) { erros.faixa_investimento = 'Obrigatório'; ok = false }
  if (form.passageiros_frequentes === null || form.passageiros_frequentes < 1 || form.passageiros_frequentes > 7) { erros.passageiros_frequentes = 'Entre 1 e 7'; ok = false }
  if (!form.prioridade) { erros.prioridade = 'Obrigatório'; ok = false }
  if (!form.uso_principal) { erros.uso_principal = 'Obrigatório'; ok = false }
  if (exibirFocoViagem.value && !form.foco_viagem) { erros.foco_viagem = 'Selecione um foco'; ok = false }
  return ok
}

async function handleSubmit() {
  erroGeral.value = ''
  if (!validar()) return
  try {
    const payload = { ...form, foco_viagem: form.foco_viagem || null }
    await condutorStore.salvarPerfil(payload)
    emit('salvo')
  } catch (err) {
    erroGeral.value = err.response?.data?.error || 'Erro ao salvar. Tente novamente.'
  }
}
</script>
