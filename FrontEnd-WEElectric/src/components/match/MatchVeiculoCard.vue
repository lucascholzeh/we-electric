<template>
  <div
    class="bg-surface rounded-2xl border p-5 md:p-6 flex flex-col items-center text-center
           transition-all duration-300 animate-fade-in"
    :class="ranking === 1 ? 'border-primary/50' : 'border-surface3'"
  >
    <!-- Top: ranking + tipo -->
    <div class="flex items-center justify-between w-full mb-4">
      <span
        class="inline-flex items-center justify-center w-8 h-8 rounded-full
               font-heading font-bold text-sm"
        :class="ranking === 1
          ? 'bg-primary text-dark'
          : 'bg-surface2 border border-surface3 text-gray-400'"
      >
        {{ ranking }}
      </span>

      <span
        class="inline-flex items-center px-3 py-1 rounded-full
               font-body text-xs font-medium"
        :class="combustivelExibidoVeiculo === 'eletrico'
          ? 'bg-primary/10 text-primary'
          : 'bg-amber-500/10 text-amber-400'"
      >
        {{ combustivelLabel(veiculo) }}
      </span>
    </div>

    <!-- Vehicle image placeholder -->
    <div
      class="w-full h-32 md:h-36 rounded-xl bg-surface2 border border-surface3
             flex items-center justify-center mb-4 overflow-hidden"
    >
      <img
        v-if="veiculo.imagem_url"
        :src="veiculo.imagem_url"
        :alt="`${veiculo.marca} ${veiculo.modelo}`"
        class="w-full h-full object-cover"
      />
      <svg v-else class="w-16 h-16 text-surface3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path
          stroke-linecap="round" stroke-linejoin="round" stroke-width="1"
          d="M8 17h.01M16 17h.01M3 11l1.5-5A2 2 0 016.4 4h11.2a2 2 0 011.9 1.4L21 11M3 11v6a1 1 0 001 1h1a2 2 0 104 0h6a2 2 0 104 0h1a1 1 0 001-1v-6M3 11h18"
        />
      </svg>
    </div>

    <!-- Name -->
    <h3 class="font-heading font-bold text-lg text-off-white mb-0.5">
      {{ veiculo.marca }} {{ veiculo.modelo }}
    </h3>
    <p class="font-body text-xs text-gray-500 mb-4">{{ veiculo.ano }}</p>

    <!-- Score ring -->
    <div class="mb-5">
      <MatchScoreRing :score="score.total" :size="110" :stroke-width="7" />
    </div>

    <!-- Specs grid -->
    <div class="grid grid-cols-3 gap-3 w-full mb-5">
      <div class="flex flex-col items-center">
        <span class="font-body text-xs text-gray-500 mb-1">Autonomia</span>
        <span class="font-heading font-bold text-sm text-off-white">
          {{ veiculo.specs.autonomia_km }} km
        </span>
      </div>
      <div class="flex flex-col items-center">
        <span class="font-body text-xs text-gray-500 mb-1">Consumo</span>
        <span class="font-heading font-bold text-sm text-off-white">
          {{ consumoFormatado }}
        </span>
      </div>
      <div class="flex flex-col items-center">
        <span class="font-body text-xs text-gray-500 mb-1">Preco</span>
        <span class="font-heading font-bold text-sm text-off-white">
          {{ precoFormatado }}
        </span>
      </div>
    </div>

    <!-- Justification -->
    <p class="font-body text-sm text-gray-400 leading-relaxed mb-4">
      {{ score.justificativa }}
    </p>

    <!-- Dimension breakdown -->
    <div class="w-full space-y-2">
      <div
        v-for="dim in dimensoesOrdenadas"
        :key="dim.key"
        class="flex items-center gap-2"
      >
        <span class="font-body text-xs text-gray-500 w-20 text-right shrink-0">
          {{ dim.label }}
        </span>
        <div class="flex-1 h-1.5 bg-surface2 rounded-full overflow-hidden">
          <div
            class="h-full rounded-full transition-all duration-700 ease-out"
            :style="{ width: dim.valor + '%', backgroundColor: corBarra(dim.valor) }"
          />
        </div>
        <span class="font-body text-xs text-gray-500 w-8 text-left shrink-0">
          {{ Math.round(dim.valor) }}
        </span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { formatarMoeda, formatarNumero, combustivelLabel, combustivelExibido } from '@/utils/custos.js'
import MatchScoreRing from './MatchScoreRing.vue'

const props = defineProps({
  veiculo: { type: Object, required: true },
  score: { type: Object, required: true },
  ranking: { type: Number, required: true },
})

const LABELS_DIM = {
  autonomia: 'Autonomia',
  preco: 'Preco',
  prioridade: 'Prioridade',
  passageiros: 'Espaco',
  usoPadrao: 'Uso',
}

const combustivelExibidoVeiculo = computed(() => combustivelExibido(props.veiculo))

const consumoFormatado = computed(() => {
  const specs = props.veiculo.specs
  const ehEletrico = props.veiculo.combustivel === 'eletrico'
  // EV puro só tem consumo elétrico (km/kWh).
  // Híbrido/HEV: prioriza modo elétrico se disponível, senão combustão.
  const c = ehEletrico ? specs.consumo_cidade_eletrico : (specs.consumo_cidade_eletrico ?? specs.consumo_cidade)
  const e = ehEletrico ? specs.consumo_estrada_eletrico : (specs.consumo_estrada_eletrico ?? specs.consumo_estrada)
  if (c && e) {
    const misto = (c + e) / 2
    const unidade = (ehEletrico || specs.consumo_cidade_eletrico != null) ? 'km/kWh' : 'km/L'
    return formatarNumero(misto, 1) + ' ' + unidade
  }
  return '—'
})

const precoFormatado = computed(() => {
  const preco = props.veiculo.specs.preco_base
  if (!preco) return '—'
  if (preco >= 1000) {
    return 'R$ ' + Math.round(preco / 1000) + 'k'
  }
  return formatarMoeda(preco)
})

const dimensoesOrdenadas = computed(() => {
  if (!props.score?.dimensoes) return []
  return Object.entries(props.score.dimensoes)
    .map(([key, valor]) => ({
      key,
      label: LABELS_DIM[key] || key,
      valor,
    }))
    .sort((a, b) => b.valor - a.valor)
})

function corBarra(valor) {
  if (valor >= 70) return '#8CC63F'
  if (valor >= 40) return '#F59E0B'
  return '#EF4444'
}
</script>
