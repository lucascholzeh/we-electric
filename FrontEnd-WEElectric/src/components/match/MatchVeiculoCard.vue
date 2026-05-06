<template>
  <article
    class="relative bg-surface rounded-2xl border overflow-hidden
           transition-colors duration-200 animate-fade-in"
    :class="ranking === 1 ? 'border-primary/40' : 'border-surface3'"
  >
    <!-- Faixa de ranking -->
    <div
      class="relative flex items-center justify-between px-5 md:px-7 py-4 border-b"
      :class="ranking === 1 ? 'bg-primary/10 border-primary/30' : 'border-surface3'"
    >
      <div class="flex items-center gap-3">
        <span
          class="inline-flex items-center justify-center w-11 h-11 rounded-xl
                 font-heading font-extrabold text-xl shadow-sm"
          :class="ranking === 1
            ? 'bg-primary text-dark'
            : ranking === 2
              ? 'bg-surface2 border border-surface3 text-gray-200'
              : 'bg-surface2 border border-surface3 text-gray-400'"
          :title="medalha.titulo"
        >
          {{ ranking }}
        </span>
        <div class="leading-tight">
          <p class="font-body text-[10px] uppercase tracking-widest"
             :class="ranking === 1 ? 'text-primary/70' : 'text-gray-500'">
            {{ ranking === 1 ? 'Melhor match' : 'Posição' }}
          </p>
          <p class="font-heading font-bold text-base text-off-white">
            {{ medalha.titulo }}
          </p>
        </div>
      </div>

      <span
        class="inline-flex items-center px-2.5 py-1 rounded-md
               font-body text-[10px] font-medium uppercase tracking-wider
               bg-surface2 border border-surface3 text-gray-300"
      >
        {{ combustivelLabel(veiculo) }}
      </span>
    </div>

    <!-- Corpo: Hero (esquerda) + Conteúdo (direita) em md+ -->
    <div class="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-0">
      <!-- HERO -->
      <div
        class="relative flex flex-col items-center justify-center
               px-5 md:px-7 py-6 md:py-8
               border-b md:border-b-0 md:border-r border-surface3"
      >
        <!-- Imagem -->
        <div
          class="w-full aspect-[4/3] max-w-[280px] rounded-xl
                 bg-surface2 border border-surface3
                 flex items-center justify-center mb-5 overflow-hidden"
        >
          <img
            v-if="veiculo.imagem_url"
            :src="veiculo.imagem_url"
            :alt="`${veiculo.marca} ${veiculo.modelo}`"
            class="w-full h-full object-cover"
          />
          <svg v-else class="w-20 h-20 text-surface3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              stroke-linecap="round" stroke-linejoin="round" stroke-width="1"
              d="M8 17h.01M16 17h.01M3 11l1.5-5A2 2 0 016.4 4h11.2a2 2 0 011.9 1.4L21 11M3 11v6a1 1 0 001 1h1a2 2 0 104 0h6a2 2 0 104 0h1a1 1 0 001-1v-6M3 11h18"
            />
          </svg>
        </div>

        <!-- Nome -->
        <h3 class="font-heading font-extrabold text-xl md:text-2xl text-off-white text-center leading-tight">
          {{ veiculo.marca }} {{ veiculo.modelo }}
        </h3>
        <p class="font-body text-xs text-gray-500 mb-5">{{ veiculo.ano }}</p>

        <!-- Score grande -->
        <div class="flex flex-col items-center">
          <MatchScoreRing :score="score.total" :size="140" :stroke-width="9" />
          <p
            class="font-heading font-bold text-[10px] uppercase tracking-widest mt-2 text-gray-400"
          >
            {{ rotuloScore }}
          </p>
        </div>
      </div>

      <!-- CONTEÚDO -->
      <div class="flex flex-col gap-6 px-5 md:px-7 py-6 md:py-8">
        <!-- Specs em pílulas -->
        <div class="grid grid-cols-2 gap-3">
          <div
            v-for="spec in specsResumo"
            :key="spec.label"
            class="bg-surface2 border border-surface3 rounded-lg px-3 py-2.5"
          >
            <span class="block font-body text-[10px] uppercase tracking-wider text-gray-500 mb-1">
              {{ spec.label }}
            </span>
            <p class="font-heading font-bold text-sm text-off-white truncate">
              {{ spec.valor }}
            </p>
          </div>
        </div>

        <!-- Justificativa -->
        <div class="pl-4 border-l-[3px] border-primary bg-primary/5 rounded-r-xl py-3 pr-3">
          <p class="font-body text-[10px] uppercase tracking-wider text-primary/80 mb-1.5">
            Por que este modelo
          </p>
          <p class="font-body text-sm md:text-base text-gray-200 leading-relaxed font-medium">
            {{ score.justificativa }}
          </p>
        </div>

        <!-- Gráficos lado a lado em md+ -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-5 lg:gap-6">
          <!-- Radar -->
          <div>
            <h4 class="font-heading font-bold text-[10px] uppercase tracking-wider text-gray-500 mb-2 text-center">
              Match por dimensão
            </h4>
            <MatchRadarChart
              :dimensoes="dimensoesRadar"
              :cor="corScore"
            />
          </div>

          <!-- Eficiência -->
          <MatchEficienciaChart
            :veiculo="veiculo"
            :max-valores="maxValores"
          />
        </div>
      </div>
    </div>
  </article>
</template>

<script setup>
import { computed } from 'vue'
import {
  formatarMoeda,
  formatarNumero,
  combustivelLabel,
} from '@/utils/custos.js'
import MatchScoreRing from './MatchScoreRing.vue'
import MatchRadarChart from './MatchRadarChart.vue'
import MatchEficienciaChart from './MatchEficienciaChart.vue'

const props = defineProps({
  veiculo: { type: Object, required: true },
  score: { type: Object, required: true },
  ranking: { type: Number, required: true },
  maxValores: {
    type: Object,
    default: () => ({ custo: 25, autonomia: 700, eficiencia: 10 }),
  },
})

const LABELS_DIM = {
  autonomia: 'Autonomia',
  preco: 'Preço',
  prioridade: 'Prioridade',
  passageiros: 'Espaço',
  usoPadrao: 'Uso',
}

const MEDALHAS = {
  1: { titulo: 'Melhor match' },
  2: { titulo: 'Forte opção' },
  3: { titulo: 'Recomendado' },
}

const medalha = computed(
  () => MEDALHAS[props.ranking] || {
    titulo: `Posição ${props.ranking}`,
  },
)

const corScore = computed(() => {
  const s = props.score.total
  if (s >= 70) return '#8CC63F'
  if (s >= 40) return '#F59E0B'
  return '#EF4444'
})

const rotuloScore = computed(() => {
  const s = props.score.total
  if (s >= 85) return 'Match excelente'
  if (s >= 70) return 'Match forte'
  if (s >= 55) return 'Match bom'
  if (s >= 40) return 'Match parcial'
  return 'Match limitado'
})

const consumoFormatado = computed(() => {
  const specs = props.veiculo.specs
  const ehEletrico = props.veiculo.combustivel === 'eletrico'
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
  if (preco >= 1000) return 'R$ ' + Math.round(preco / 1000) + 'k'
  return formatarMoeda(preco)
})

const specsResumo = computed(() => {
  const specs = props.veiculo.specs || {}
  return [
    { label: 'Autonomia', valor: specs.autonomia_km ? `${specs.autonomia_km} km` : '—' },
    { label: 'Consumo', valor: consumoFormatado.value },
    { label: 'Preço', valor: precoFormatado.value },
    {
      label: 'Porta-malas',
      valor: specs.porta_malas_l ? `${specs.porta_malas_l} L` : '—',
    },
  ]
})

const dimensoesRadar = computed(() => {
  if (!props.score?.dimensoes) return []
  return Object.entries(props.score.dimensoes).map(([key, valor]) => ({
    key,
    label: LABELS_DIM[key] || key,
    valor,
  }))
})
</script>
