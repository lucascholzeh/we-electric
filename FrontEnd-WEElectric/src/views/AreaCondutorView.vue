<template>
  <DefaultLayout>
    <section class="min-h-[calc(100vh-80px)] md:min-h-[calc(100vh-96px)] bg-dark px-4 py-12">
      <div class="w-full max-w-2xl mx-auto animate-fade-in">
        <div class="text-center mb-8">
          <h1 class="font-heading font-bold text-3xl text-off-white">Área do Condutor</h1>
          <p class="font-body text-sm text-gray-400 mt-2 max-w-md mx-auto">
            Conte sobre seus hábitos de uso para recebermos recomendações personalizadas no Match.
          </p>
        </div>

        <div v-if="condutorStore.carregando && !condutorStore.perfil" class="text-center text-gray-400 font-body text-sm">
          Carregando perfil...
        </div>

        <!-- Visualização do perfil salvo -->
        <div
          v-else-if="condutorStore.temPerfil && !editando"
          class="bg-surface rounded-2xl border border-surface3 p-8 space-y-6"
        >
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 font-body text-sm">
            <Campo label="Possui carro hoje" :valor="formatarPossui(perfil.possui_carro)" />
            <Campo label="Uso principal" :valor="formatarUso(perfil.uso_principal)" />
            <Campo label="Deslocamento diário" :valor="formatarDeslocamento(perfil.perfil_deslocamento)" />
            <Campo label="Km rodados por mês" :valor="`${perfil.km_mensal_medio} km`" />
            <Campo label="Viagens de 300km+" :valor="formatarFrequencia(perfil.frequencia_viagens_longas)" />
            <Campo label="Passageiros frequentes" :valor="`${perfil.passageiros_frequentes} pessoa(s)`" />
            <Campo label="Prioridade" :valor="formatarPrioridade(perfil.prioridade)" />
            <Campo label="Orçamento" :valor="formatarInvestimento(perfil.faixa_investimento)" />
          </div>

          <button
            @click="editando = true"
            class="w-full py-3 rounded-lg bg-primary text-dark font-heading font-bold text-sm hover:bg-primary-dark transition-colors duration-200"
          >
            Editar perfil do condutor
          </button>
        </div>

        <!-- Formulário (criação ou edição) -->
        <div v-else class="bg-surface rounded-2xl border border-surface3 p-8">
          <FormCondutor
            :valores-iniciais="condutorStore.perfil"
            :cancelavel="editando && condutorStore.temPerfil"
            @salvo="editando = false"
            @cancelar="editando = false"
          />
        </div>
      </div>
    </section>
  </DefaultLayout>
</template>

<script setup>
import { computed, onMounted, ref, h } from 'vue'
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import FormCondutor from '@/components/FormCondutor.vue'
import { useCondutorStore } from '@/stores/condutorStore.js'

const condutorStore = useCondutorStore()
const editando = ref(false)
const perfil = computed(() => condutorStore.perfil || {})

onMounted(async () => {
  try {
    await condutorStore.buscarMeuPerfil()
  } catch {
    // erros já tratados na store
  }
})

const Campo = (props) => h('div', [
  h('span', { class: 'block text-xs uppercase tracking-wide text-gray-400 mb-1' }, props.label),
  h('span', { class: 'block text-off-white' }, props.valor || '—'),
])
Campo.props = ['label', 'valor']

function formatarPossui(v) {
  return v === 'sim' ? 'Sim' : v === 'nao' ? 'Não' : '—'
}
function formatarUso(v) {
  return { trabalho: 'Trabalho', lazer: 'Lazer', familia: 'Família', misto: 'Misto' }[v] || '—'
}
function formatarDeslocamento(v) {
  return {
    cidade_curta: 'Cidade — curtas distâncias',
    cidade_longa: 'Cidade — longas distâncias',
    estrada_curta: 'Estrada — cidades próximas',
    estrada_longa: 'Estrada — longas distâncias',
  }[v] || '—'
}
function formatarFrequencia(v) {
  return { nunca: 'Não faço', ate_3_mes: '1–3 por mês', ate_10_mes: '3–10 por mês', mais_10_mes: '10+ por mês' }[v] || '—'
}
function formatarPrioridade(v) {
  return { economia: 'Economia', conforto: 'Conforto', performance: 'Performance', sustentabilidade: 'Sustentabilidade' }[v] || '—'
}
function formatarInvestimento(v) {
  return {
    nao_definido: 'Não definido',
    ate_80k: 'Até R$ 80 mil',
    '80k_150k': 'R$ 80 – 150 mil',
    '150k_250k': 'R$ 150 – 250 mil',
    '250k_mais': 'Acima de R$ 250 mil',
  }[v] || '—'
}
</script>
