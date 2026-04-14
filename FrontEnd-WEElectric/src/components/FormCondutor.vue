<template>
  <form @submit.prevent="handleSubmit" class="space-y-6">
    <div v-if="erroGeral" class="bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3">
      <p class="text-red-400 text-sm font-body">{{ erroGeral }}</p>
    </div>

    <!-- Uso atual -->
    <fieldset class="space-y-4">
      <legend class="font-heading font-bold text-base text-off-white mb-2">Uso atual</legend>

      <div class="relative overflow-hidden">
        <label for="fc-possui" class="block font-body text-sm text-gray-300 mb-1.5">Você possui um carro hoje?</label>
        <select id="fc-possui" v-model="form.possui_carro" :class="inputCls">
          <option value="" disabled>Selecione</option>
          <option value="sim">Sim</option>
          <option value="nao">Não, não tenho carro</option>
        </select>
        <div class="pointer-events-none absolute right-4 top-1/2 mt-3 -translate-y-1/2 text-gray-400 text-xs">▼</div>
        <p v-if="erros.possui_carro" class="text-red-400 text-xs mt-1 font-body">{{ erros.possui_carro }}</p>
      </div>

      <div class="relative overflow-hidden">
        <label for="fc-uso" class="block font-body text-sm text-gray-300 mb-1.5">Qual o uso principal do veículo?</label>
        <select id="fc-uso" v-model="form.uso_principal" :class="inputCls">
          <option value="" disabled>Selecione</option>
          <option value="trabalho">Trabalho</option>
          <option value="lazer">Lazer</option>
          <option value="familia">Família</option>
          <option value="misto">Misto</option>
        </select>
        <div class="pointer-events-none absolute right-4 top-1/2 mt-3 -translate-y-1/2 text-gray-400 text-xs">▼</div>
        <p v-if="erros.uso_principal" class="text-red-400 text-xs mt-1 font-body">{{ erros.uso_principal }}</p>
      </div>
    </fieldset>

    <!-- Deslocamento -->
    <fieldset class="space-y-4">
      <legend class="font-heading font-bold text-base text-off-white mb-2">Deslocamento</legend>

      <div class="relative overflow-hidden">
        <label for="fc-deslocamento" class="block font-body text-sm text-gray-300 mb-1.5">Como é seu deslocamento diário?</label>
        <select id="fc-deslocamento" v-model="form.perfil_deslocamento" :class="inputCls">
          <option value="" disabled>Selecione</option>
          <option value="cidade_curta">Cidade — curtas distâncias (~20km)</option>
          <option value="cidade_longa">Cidade — longas distâncias (~70km)</option>
          <option value="estrada_curta">Estrada — cidades próximas (~60km)</option>
          <option value="estrada_longa">Estrada — longas distâncias (100km+)</option>
        </select>
        <div class="pointer-events-none absolute right-4 top-1/2 mt-3 -translate-y-1/2 text-gray-400 text-xs">▼</div>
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

      <div class="relative overflow-hidden">
        <label for="fc-freq" class="block font-body text-sm text-gray-300 mb-1.5">Com que frequência você faz viagens de 300km+?</label>
        <select id="fc-freq" v-model="form.frequencia_viagens_longas" :class="inputCls">
          <option value="" disabled>Selecione</option>
          <option value="nunca">Não faço</option>
          <option value="ate_3_mes">1 a 3 por mês</option>
          <option value="ate_10_mes">3 a 10 por mês</option>
          <option value="mais_10_mes">Mais de 10 por mês</option>
        </select>
        <div class="pointer-events-none absolute right-4 top-1/2 mt-3 -translate-y-1/2 text-gray-400 text-xs">▼</div>
        <p v-if="erros.frequencia_viagens_longas" class="text-red-400 text-xs mt-1 font-body">{{ erros.frequencia_viagens_longas }}</p>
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

      <div class="relative overflow-hidden">
        <label for="fc-prio" class="block font-body text-sm text-gray-300 mb-1.5">Qual sua prioridade no veículo?</label>
        <select id="fc-prio" v-model="form.prioridade" :class="inputCls">
          <option value="" disabled>Selecione</option>
          <option value="economia">Economia</option>
          <option value="conforto">Conforto</option>
          <option value="performance">Performance</option>
          <option value="sustentabilidade">Sustentabilidade</option>
        </select>
        <div class="pointer-events-none absolute right-4 top-1/2 mt-3 -translate-y-1/2 text-gray-400 text-xs">▼</div>
        <p v-if="erros.prioridade" class="text-red-400 text-xs mt-1 font-body">{{ erros.prioridade }}</p>
      </div>
    </fieldset>

    <!-- Investimento -->
    <fieldset class="space-y-4">
      <legend class="font-heading font-bold text-base text-off-white mb-2">Investimento</legend>

      <div class="relative overflow-hidden">
        <label for="fc-inv" class="block font-body text-sm text-gray-300 mb-1.5">Orçamento disponível para o veículo</label>
        <select id="fc-inv" v-model="form.faixa_investimento" :class="inputCls">
          <option value="" disabled>Selecione</option>
          <option value="nao_definido">Não definido</option>
          <option value="ate_80k">Até R$ 80 mil</option>
          <option value="80k_150k">R$ 80 mil – R$ 150 mil</option>
          <option value="150k_250k">R$ 150 mil – R$ 250 mil</option>
          <option value="250k_mais">Acima de R$ 250 mil</option>
        </select>
        <div class="pointer-events-none absolute right-4 top-1/2 mt-3 -translate-y-1/2 text-gray-400 text-xs">▼</div>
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
import { reactive, ref } from 'vue'
import { useCondutorStore } from '@/stores/condutorStore.js'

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
})

const erros = reactive({})
const erroGeral = ref('')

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
  return ok
}

async function handleSubmit() {
  erroGeral.value = ''
  if (!validar()) return
  try {
    await condutorStore.salvarPerfil({ ...form })
    emit('salvo')
  } catch (err) {
    erroGeral.value = err.response?.data?.error || 'Erro ao salvar. Tente novamente.'
  }
}
</script>
