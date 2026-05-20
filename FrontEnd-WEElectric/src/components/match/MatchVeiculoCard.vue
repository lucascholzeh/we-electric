<template>
  <article
    class="relative bg-surface rounded-2xl overflow-hidden
           transition-colors duration-200 animate-fade-in
           border"
    :class="ranking === 1 ? 'border-primary/40 shadow-[0_0_0_1px_rgba(163,230,53,0.18),0_24px_60px_-30px_rgba(163,230,53,0.45)]' : 'border-surface3'"
  >
    <!-- Background decorativo -->
    <div
      v-if="ranking === 1"
      class="absolute inset-0 bg-mesh-primary opacity-60 pointer-events-none"
      aria-hidden="true"
    />
    <div
      class="absolute top-0 right-0 w-48 h-48 opacity-[0.18] pointer-events-none"
      aria-hidden="true"
      :style="`background-image: radial-gradient(rgba(163,230,53,${ranking === 1 ? 0.6 : 0.4}) 1px, transparent 1px); background-size: 14px 14px;`"
    />

    <!-- HEADER editorial: ranking + chip combustível -->
    <header
      class="relative flex items-center justify-between gap-3
             px-5 md:px-7 py-4 border-b"
      :class="ranking === 1 ? 'border-primary/25' : 'border-surface3'"
    >
      <div class="flex items-center gap-4 min-w-0">
        <!-- Número grande -->
        <span
          class="font-heading font-extrabold text-5xl md:text-6xl leading-none tracking-[-0.05em]"
          :class="ranking === 1 ? 'text-primary' : 'text-off-white/40'"
        >
          {{ String(ranking).padStart(2, '0') }}
        </span>
        <div class="leading-tight min-w-0">
          <p
            class="text-mono-label"
            :class="ranking === 1 ? 'text-primary' : 'text-gray-500'"
          >
            {{ ranking === 1 ? '◆ Melhor match' : medalha.titulo }}
          </p>
          <p class="font-body text-sm md:text-base text-gray-300 mt-0.5 max-w-md">
            {{ rotuloScore }}
          </p>
        </div>
      </div>

      <span
        class="inline-flex items-center px-3 py-1.5 rounded-full
               font-mono text-[10px] font-medium uppercase tracking-[0.18em]
               bg-surface2 border border-surface3 text-gray-300 shrink-0"
      >
        {{ combustivelLabel(veiculoAtual) }}
      </span>
    </header>

    <!-- BODY: 2 colunas em md+ — Score+Identidade (esquerda) | Specs+Insights (direita) -->
    <div class="relative grid grid-cols-1 md:grid-cols-[minmax(0,0.85fr)_minmax(0,1.4fr)]">
      <!-- COLUNA ESQUERDA: Identidade do modelo -->
      <div
        class="relative flex flex-col items-center md:items-start justify-center
               px-5 md:px-7 py-6 md:py-8 gap-5
               border-b md:border-b-0 md:border-r border-surface3"
      >
        <!-- Linha vertical decorativa (md+) -->
        <span
          class="hidden md:block absolute left-0 top-8 bottom-8 w-px bg-gradient-to-b from-transparent via-primary/20 to-transparent"
          aria-hidden="true"
        />

        <!-- Nome: tipografia editorial enorme -->
        <div class="text-center md:text-left w-full">
          <p class="text-mono-label text-gray-500 mb-2">
            {{ veiculoAtual.ano }} · {{ veiculoAtual.marca }}
          </p>
          <h3
            class="font-heading font-extrabold text-off-white tracking-[-0.035em] leading-[0.95] break-words"
            style="font-size: clamp(1.85rem, 5vw, 3rem);"
          >
            {{ veiculoAtual.modelo }}
          </h3>
          <div class="mt-3 h-px w-12 bg-primary mx-auto md:mx-0" />

          <!-- Seletor de variante/ano (apenas se houver mais de uma variante) -->
          <div
            v-if="temMultiplasVariantes"
            class="mt-5 w-full grid grid-cols-1 sm:grid-cols-2 gap-2.5"
          >
            <div v-if="variantesDisponiveis.length > 1" class="relative">
              <label
                :for="`variant-${cardId}`"
                class="block font-mono text-[9px] uppercase tracking-[0.18em] text-gray-500 mb-1"
              >
                Versão
              </label>
              <select
                :id="`variant-${cardId}`"
                v-model="variantSelecionada"
                class="w-full appearance-none bg-surface2 border border-surface3
                       rounded-lg px-3 py-2 pr-8 font-body text-sm text-off-white
                       focus:outline-none focus:border-primary
                       focus:ring-1 focus:ring-primary/30 transition-colors duration-200
                       min-h-[40px] cursor-pointer"
              >
                <option
                  v-for="v in variantesDisponiveis"
                  :key="v"
                  :value="v"
                >
                  {{ v }}
                </option>
              </select>
              <span class="pointer-events-none absolute right-3 bottom-2.5 text-gray-400 text-xs">▼</span>
            </div>

            <div v-if="anosDisponiveis.length > 1" class="relative">
              <label
                :for="`ano-${cardId}`"
                class="block font-mono text-[9px] uppercase tracking-[0.18em] text-gray-500 mb-1"
              >
                Ano
              </label>
              <select
                :id="`ano-${cardId}`"
                v-model.number="anoSelecionado"
                class="w-full appearance-none bg-surface2 border border-surface3
                       rounded-lg px-3 py-2 pr-8 font-body text-sm text-off-white
                       focus:outline-none focus:border-primary
                       focus:ring-1 focus:ring-primary/30 transition-colors duration-200
                       min-h-[40px] cursor-pointer"
              >
                <option v-for="a in anosDisponiveis" :key="a" :value="a">
                  {{ a }}
                </option>
              </select>
              <span class="pointer-events-none absolute right-3 bottom-2.5 text-gray-400 text-xs">▼</span>
            </div>
          </div>
        </div>

        <!-- Score grande -->
        <div class="flex flex-col items-center md:items-start gap-2 w-full">
          <p class="text-mono-label text-gray-500">Compatibilidade</p>
          <div class="flex items-end gap-4">
            <MatchScoreRing :score="scoreAtual.total" :size="120" :stroke-width="8" />
            <div class="flex flex-col pb-1">
              <span class="font-mono text-[10px] text-gray-500 tracking-wider">SCORE</span>
              <span
                class="font-heading font-extrabold text-3xl md:text-4xl leading-none tracking-[-0.03em]"
                :style="{ color: corScore }"
              >
                {{ Math.round(scoreAtual.total) }}
              </span>
              <span class="font-mono text-[10px] text-gray-500 tracking-wider">/ 100</span>
            </div>
          </div>
        </div>
      </div>

      <!-- COLUNA DIREITA: Specs + insight + gráficos -->
      <div class="relative flex flex-col gap-6 px-5 md:px-7 py-6 md:py-8">
        <!-- Specs em pílulas tipográficas (estilo data-sheet) -->
        <div>
          <p class="text-mono-label text-gray-500 mb-3">Ficha técnica</p>
          <div class="grid grid-cols-2 gap-2 md:gap-3">
            <div
              v-for="spec in specsResumo"
              :key="spec.label"
              class="relative bg-surface2 border border-surface3 rounded-lg px-3.5 py-2.5 overflow-hidden"
            >
              <span class="absolute left-0 top-1.5 bottom-1.5 w-[2px] bg-primary/50" aria-hidden="true" />
              <span class="block font-mono text-[9px] uppercase tracking-[0.18em] text-gray-500 mb-1">
                {{ spec.label }}
              </span>
              <p class="font-heading font-bold text-base text-off-white truncate font-mono-feature">
                {{ spec.valor }}
              </p>
            </div>
          </div>
        </div>

        <!-- Justificativa — bloco editorial -->
        <div class="relative">
          <p class="text-mono-label text-primary mb-2">— Por que este modelo</p>
          <p class="font-body text-sm md:text-base text-gray-200 leading-relaxed">
            {{ scoreAtual.justificativa }}
          </p>
        </div>

        <!-- Gráficos lado a lado em lg+ -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-5 lg:gap-6 pt-2">
          <div>
            <p class="text-mono-label text-gray-500 mb-2 text-center">Match por dimensão</p>
            <MatchRadarChart :dimensoes="dimensoesRadar" :cor="corScore" />
          </div>
          <div>
            <p class="text-mono-label text-gray-500 mb-2 text-center">Eficiência</p>
            <MatchEficienciaChart :veiculo="veiculoAtual" :max-valores="maxValores" />
          </div>
        </div>
      </div>
    </div>
  </article>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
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
  // Lista de { veiculo, score } da mesma família (mesmo marca + 1ª palavra do modelo),
  // já ordenada por ano desc + score. Permite troca de versão/ano no card.
  variantes: {
    type: Array,
    default: () => [],
  },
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
  1: { titulo: 'Top match' },
  2: { titulo: 'Forte opção' },
  3: { titulo: 'Recomendado' },
}

const cardId = `match-${props.veiculo.id}`

// Lista de variantes efetiva: se vier vazia, usa o próprio veículo como única.
const variantesEfetivas = computed(() => {
  if (props.variantes && props.variantes.length) return props.variantes
  return [{ veiculo: props.veiculo, score: props.score }]
})

// Nomes únicos de versão (modelo completo), ordenados.
const variantesDisponiveis = computed(() => {
  const set = new Set()
  for (const v of variantesEfetivas.value) set.add(v.veiculo.modelo)
  return Array.from(set).sort((a, b) => a.localeCompare(b))
})

const variantSelecionada = ref(props.veiculo.modelo)

// Anos disponíveis para a versão selecionada, do mais recente ao mais antigo.
const anosDisponiveis = computed(() => {
  const anos = variantesEfetivas.value
    .filter((v) => v.veiculo.modelo === variantSelecionada.value)
    .map((v) => v.veiculo.ano)
    .filter((a) => a != null)
  return Array.from(new Set(anos)).sort((a, b) => b - a)
})

const anoSelecionado = ref(props.veiculo.ano)

// Se trocar a versão, alinha o ano para um válido (mais recente disponível).
watch(variantSelecionada, () => {
  if (!anosDisponiveis.value.includes(anoSelecionado.value)) {
    anoSelecionado.value = anosDisponiveis.value[0] ?? anoSelecionado.value
  }
})

// Item (veiculo + score) atualmente selecionado.
const itemAtual = computed(() => {
  const match = variantesEfetivas.value.find(
    (v) => v.veiculo.modelo === variantSelecionada.value && v.veiculo.ano === anoSelecionado.value,
  )
  if (match) return match
  const porVersao = variantesEfetivas.value.find(
    (v) => v.veiculo.modelo === variantSelecionada.value,
  )
  return porVersao || variantesEfetivas.value[0]
})

const veiculoAtual = computed(() => itemAtual.value.veiculo)
const scoreAtual = computed(() => itemAtual.value.score)

const temMultiplasVariantes = computed(
  () => variantesDisponiveis.value.length > 1 || anosDisponiveis.value.length > 1,
)

const medalha = computed(
  () => MEDALHAS[props.ranking] || {
    titulo: `Posição ${props.ranking}`,
  },
)

const corScore = computed(() => {
  const s = scoreAtual.value.total
  if (s >= 70) return '#A3E635'
  if (s >= 40) return '#F59E0B'
  return '#EF4444'
})

const rotuloScore = computed(() => {
  const s = scoreAtual.value.total
  if (s >= 85) return 'Compatibilidade excelente com o perfil traçado.'
  if (s >= 70) return 'Forte compatibilidade com o perfil traçado.'
  if (s >= 55) return 'Boa compatibilidade — atende bem o perfil.'
  if (s >= 40) return 'Compatibilidade parcial em algumas dimensões.'
  return 'Compatibilidade limitada — avalie outras opções.'
})

const consumoFormatado = computed(() => {
  const specs = veiculoAtual.value.specs || {}
  const ehEletrico = veiculoAtual.value.combustivel === 'eletrico'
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
  const preco = veiculoAtual.value.specs?.preco_base
  if (!preco) return '—'
  if (preco >= 1000) return 'R$ ' + Math.round(preco / 1000) + 'k'
  return formatarMoeda(preco)
})

const specsResumo = computed(() => {
  const specs = veiculoAtual.value.specs || {}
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
  if (!scoreAtual.value?.dimensoes) return []
  return Object.entries(scoreAtual.value.dimensoes).map(([key, valor]) => ({
    key,
    label: LABELS_DIM[key] || key,
    valor,
  }))
})
</script>
