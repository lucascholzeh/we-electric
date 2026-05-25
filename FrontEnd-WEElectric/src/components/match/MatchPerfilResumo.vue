<template>
  <div class="bg-surface rounded-2xl border border-surface3 p-5 md:p-6 mb-6">
    <div class="flex items-center justify-between mb-4">
      <h3 class="font-heading font-bold text-base text-off-white">Seu perfil</h3>
      <router-link
        to="/area-condutor"
        class="font-body text-xs text-primary hover:text-primary-dark transition-colors duration-200"
      >
        Editar
      </router-link>
    </div>

    <div class="flex flex-wrap gap-2">
      <span
        v-for="tag in tags"
        :key="tag.label"
        class="inline-flex items-center gap-1.5 px-3 py-1.5
               bg-surface2 border border-surface3 rounded-full
               font-body text-xs text-gray-300"
      >
        <span class="text-gray-500">{{ tag.label }}:</span>
        <span class="text-off-white">{{ tag.valor }}</span>
      </span>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  perfil: { type: Object, required: true },
})

const LABELS = {
  uso_principal: {
    label: 'Uso',
    map: { trabalho: 'Trabalho', lazer: 'Lazer', familia: 'Família', misto: 'Misto' },
  },
  perfil_deslocamento: {
    label: 'Trajeto',
    map: {
      cidade_curta: 'Cidade curta',
      cidade_longa: 'Cidade longa',
      estrada_curta: 'Estrada curta',
      estrada_longa: 'Estrada longa',
    },
  },
  prioridade: {
    label: 'Prioridade',
    map: { economia: 'Economia', conforto: 'Conforto', performance: 'Performance', sustentabilidade: 'Sustentabilidade' },
  },
  faixa_investimento: {
    label: 'Orçamento',
    map: {
      nao_definido: 'Não definido',
      ate_80k: 'Até R$80k',
      '80k_150k': 'R$80-150k',
      '150k_250k': 'R$150-250k',
      '250k_mais': '+R$250k',
    },
  },
  foco_viagem: {
    label: 'Foco viagem',
    map: {
      conforto_economia: 'Conforto/economia',
      performance: 'Performance',
      equilibrado: 'Equilibrado',
    },
  },
}

const tags = computed(() => {
  if (!props.perfil) return []

  const resultado = []

  // Tags de campos mapeados
  for (const [campo, config] of Object.entries(LABELS)) {
    const val = props.perfil[campo]
    if (val && config.map[val]) {
      resultado.push({ label: config.label, valor: config.map[val] })
    }
  }

  // Km mensal
  if (props.perfil.km_mensal_medio) {
    resultado.push({ label: 'Km/mês', valor: `${props.perfil.km_mensal_medio}` })
  }

  // Passageiros
  if (props.perfil.passageiros_frequentes) {
    resultado.push({ label: 'Passageiros', valor: `${props.perfil.passageiros_frequentes}` })
  }

  return resultado
})
</script>
