<template>
  <div class="flex flex-col gap-6">

    <!-- ── Destaque economia ── -->
    <div
      class="rounded-2xl border p-5 md:p-7"
      :class="resultados.economiaPositiva
        ? 'bg-primary/5 border-primary/25'
        : 'bg-red-500/5 border-red-500/20'"
    >
      <p class="font-body text-xs uppercase tracking-widest mb-1"
         :class="resultados.economiaPositiva ? 'text-primary/70' : 'text-red-400/70'">
        {{ resultados.economiaPositiva ? 'Economia mensal estimada' : 'Custo extra mensal' }}
      </p>
      <div class="flex items-end gap-3 flex-wrap">
        <span
          class="font-heading font-extrabold text-4xl md:text-5xl leading-none"
          :class="resultados.economiaPositiva ? 'text-primary' : 'text-red-400'"
        >
          {{ resultados.economiaMensalFmt }}
        </span>
        <span class="font-body text-sm pb-1"
              :class="resultados.economiaPositiva ? 'text-primary/60' : 'text-red-400/60'">
          {{ resultados.economiaPositiva ? 'de diferença a favor do novo veículo' : 'o veículo atual é mais barato' }}
        </span>
      </div>
      <div v-if="resultados.economiaPositiva" class="mt-3 flex items-center gap-2">
        <span class="font-body text-xs text-gray-500 uppercase tracking-wider">Projeção anual</span>
        <span class="font-heading font-bold text-base text-primary">{{ resultados.economiaAnualFmt }}</span>
      </div>
    </div>

    <!-- ── Comparação de custo mensal ── -->
    <div class="bg-surface rounded-2xl border border-surface3 p-5 md:p-6">
      <p class="font-body text-xs uppercase tracking-widest text-gray-500 mb-4">
        Custo mensal — combustível × energia
      </p>

      <div class="flex flex-col gap-3">
        <!-- Atual (combustão) -->
        <div>
          <div class="flex justify-between items-center mb-1.5">
            <span class="font-body text-sm text-gray-300">Veículo atual</span>
            <span class="font-heading font-bold text-sm text-red-400">{{ resultados.custoAtualFmt }}</span>
          </div>
          <div class="h-3 w-full rounded-full bg-surface2 overflow-hidden">
            <div
              class="h-full rounded-full transition-all duration-700 ease-out"
              :style="{ width: barraAtualPct + '%', background: 'linear-gradient(90deg,#f87171,#ef4444)' }"
            />
          </div>
        </div>

        <!-- Novo -->
        <div>
          <div class="flex justify-between items-center mb-1.5">
            <span class="font-body text-sm text-gray-300">{{ labelNovo }}</span>
            <span class="font-heading font-bold text-sm text-primary">{{ resultados.custoNovoFmt }}</span>
          </div>
          <div class="h-3 w-full rounded-full bg-surface2 overflow-hidden">
            <div
              class="h-full rounded-full transition-all duration-700 ease-out"
              :style="{ width: barraNovoaPct + '%', background: 'linear-gradient(90deg,#7ecb35,#8CC63F)' }"
            />
          </div>
        </div>
      </div>

      <!-- Diferença visual -->
      <div v-if="resultados.economiaPositiva" class="mt-4 pt-3 border-t border-surface3 flex justify-between items-center">
        <span class="font-body text-xs text-gray-500">Redução de custo</span>
        <span class="font-heading font-bold text-sm text-primary">
          {{ reducaoPercent }}% mais barato
        </span>
      </div>
    </div>

    <!-- ── Gráfico acumulado ── -->
    <div class="bg-surface rounded-2xl border border-surface3 p-5 md:p-6">
      <p class="font-body text-xs uppercase tracking-widest text-gray-500 mb-1">
        Economia acumulada — 12 meses
      </p>
      <p class="font-body text-xs text-gray-600 mb-4">
        Diferença de custo mês a mês entre os dois veículos
      </p>

      <svg
        :viewBox="`0 0 ${W} ${H}`"
        class="w-full"
        :style="{ height: `${H}px`, maxHeight: '160px' }"
        aria-hidden="true"
        preserveAspectRatio="none"
      >
        <!-- Grid horizontal -->
        <line
          v-for="(y, i) in gridYs"
          :key="'g'+i"
          :x1="PAD" :y1="y" :x2="W - PAD/2" :y2="y"
          stroke="#2a2a2a" stroke-width="1"
        />

        <!-- Linha zero -->
        <line
          :x1="PAD" :y1="yZero" :x2="W - PAD/2" :y2="yZero"
          stroke="#3a3a3a" stroke-width="1.5"
        />

        <!-- Área preenchida -->
        <path
          :d="pathArea"
          :fill="resultados.economiaPositiva ? 'rgba(140,198,63,0.12)' : 'rgba(248,113,113,0.10)'"
        />

        <!-- Linha principal -->
        <path
          :d="pathLinha"
          fill="none"
          :stroke="resultados.economiaPositiva ? '#8CC63F' : '#f87171'"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />

        <!-- Pontos -->
        <circle
          v-for="(pt, i) in pontos"
          :key="'p'+i"
          :cx="pt.x"
          :cy="pt.y"
          r="3"
          :fill="resultados.economiaPositiva ? '#8CC63F' : '#f87171'"
        />

        <!-- Label último ponto -->
        <text
          v-if="pontos.length"
          :x="pontos[pontos.length-1].x"
          :y="pontos[pontos.length-1].y - 8"
          text-anchor="middle"
          font-size="10"
          :fill="resultados.economiaPositiva ? '#8CC63F' : '#f87171'"
          font-family="sans-serif"
          font-weight="600"
        >
          {{ resultados.economiaAnualFmt }}
        </text>

        <!-- Labels eixo X -->
        <text
          v-for="(m, i) in mesesLabels"
          :key="'x'+i"
          :x="pontos[i]?.x ?? 0"
          :y="H - 2"
          text-anchor="middle"
          font-size="9"
          fill="#555"
          font-family="sans-serif"
        >
          {{ m }}
        </text>
      </svg>
    </div>

    <!-- ── Projeção e eficiência ── -->
    <div class="grid grid-cols-2 gap-3 md:gap-4">
      <!-- Custo por 100km -->
      <div class="bg-surface rounded-2xl border border-surface3 p-4 flex flex-col gap-1">
        <p class="font-body text-xs uppercase tracking-widest text-gray-500">Custo / 100km</p>
        <div class="flex flex-col gap-2 mt-1">
          <div class="flex justify-between">
            <span class="font-body text-xs text-gray-400">Atual</span>
            <span class="font-heading font-bold text-sm text-red-400">{{ custoPor100AtualFmt }}</span>
          </div>
          <div class="flex justify-between">
            <span class="font-body text-xs text-gray-400">Novo</span>
            <span class="font-heading font-bold text-sm text-primary">{{ custoPor100NovoFmt }}</span>
          </div>
        </div>
      </div>

      <!-- Projeção 5 anos -->
      <div class="bg-surface rounded-2xl border border-surface3 p-4 flex flex-col gap-1">
        <p class="font-body text-xs uppercase tracking-widest text-gray-500">Economia 5 anos</p>
        <span class="font-heading font-extrabold text-xl md:text-2xl leading-tight mt-1"
              :class="resultados.economiaPositiva ? 'text-primary' : 'text-red-400'">
          {{ economia5AnosFmt }}
        </span>
        <span class="font-body text-xs text-gray-600">projeção estimada</span>
      </div>
    </div>

    <!-- ── Detalhamento de consumo ── -->
    <div class="bg-surface rounded-2xl border border-surface3 p-5 md:p-6">
      <p class="font-body text-xs uppercase tracking-widest text-gray-500 mb-4">
        Parâmetros utilizados no cálculo
      </p>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3">
        <div class="flex justify-between items-center border-b border-surface3 pb-2">
          <span class="font-body text-xs text-gray-500">Km rodados / mês</span>
          <span class="font-heading font-bold text-sm text-off-white">{{ resultados.kmMensal ?? kmMensalExibido }} km</span>
        </div>
        <div class="flex justify-between items-center border-b border-surface3 pb-2">
          <span class="font-body text-xs text-gray-500">Consumo atual (médio)</span>
          <span class="font-heading font-bold text-sm text-off-white">{{ consumoAtualFmt }}</span>
        </div>
        <div class="flex justify-between items-center border-b border-surface3 pb-2">
          <span class="font-body text-xs text-gray-500">Preço combustível</span>
          <span class="font-heading font-bold text-sm text-off-white">{{ resultados.precoCombFmt ?? '—' }}</span>
        </div>
        <div class="flex justify-between items-center border-b border-surface3 pb-2">
          <span class="font-body text-xs text-gray-500">Preço energia</span>
          <span class="font-heading font-bold text-sm text-off-white">{{ resultados.precoEnergiaFmt ?? '—' }}</span>
        </div>
      </div>
    </div>

  </div>
</template>

<script setup>
import { computed } from 'vue'
import { formatarMoeda, formatarNumero } from '@/utils/custos.js'

const props = defineProps({
  resultados: { type: Object, required: true },
  modoVeiculo: { type: String, default: 'eletrico' },
})

const labelNovo = computed(() =>
  props.modoVeiculo === 'hibrido' ? 'Veículo híbrido' : 'Veículo elétrico'
)

// ── Barras de custo ───────────────────────────────────────────────────────────
const maiorCusto = computed(() =>
  Math.max(props.resultados.custoAtual, props.resultados.custoNovo, 0.01)
)
const barraAtualPct = computed(() =>
  Math.round((props.resultados.custoAtual / maiorCusto.value) * 100)
)
const barraNovoaPct = computed(() =>
  Math.round((props.resultados.custoNovo / maiorCusto.value) * 100)
)
const reducaoPercent = computed(() => {
  const a = props.resultados.custoAtual
  const n = props.resultados.custoNovo
  if (!a) return 0
  return Math.round(((a - n) / a) * 100)
})

// ── Custo / 100km ─────────────────────────────────────────────────────────────
const km = computed(() => props.resultados.kmMensal || 1500)
const custoPor100Atual = computed(() => (props.resultados.custoAtual / km.value) * 100)
const custoPor100Novo = computed(() => (props.resultados.custoNovo / km.value) * 100)
const custoPor100AtualFmt = computed(() => `R$ ${formatarNumero(custoPor100Atual.value, 2)}`)
const custoPor100NovoFmt = computed(() => `R$ ${formatarNumero(custoPor100Novo.value, 2)}`)

// ── Extras ────────────────────────────────────────────────────────────────────
const economia5AnosFmt = computed(() =>
  formatarMoeda(Math.abs(props.resultados.economiaMensal) * 60)
)
const consumoAtualFmt = computed(() => {
  const c = props.resultados.consumoAtual
  if (!c) return '—'
  return `${formatarNumero(c, 1)} km/L`
})
const kmMensalExibido = computed(() => props.resultados.kmMensal ?? 1500)

// ── Gráfico SVG acumulado ─────────────────────────────────────────────────────
const W = 400
const H = 130
const PAD = 32
const MESES = 12

const mesesLabels = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez']

const dadosMeses = computed(() => {
  const e = props.resultados.economiaMensal
  return Array.from({ length: MESES }, (_, i) => e * (i + 1))
})

const maxAbs = computed(() => {
  const vals = dadosMeses.value.map(Math.abs)
  return Math.max(...vals, 1)
})

const yZero = computed(() => {
  const min = Math.min(...dadosMeses.value, 0)
  const max = Math.max(...dadosMeses.value, 0)
  const range = max - min || 1
  const usable = H - 24 - 14 // top padding 24, bottom label 14
  return 24 + ((max - 0) / range) * usable
})

const pontos = computed(() => {
  const min = Math.min(...dadosMeses.value, 0)
  const max = Math.max(...dadosMeses.value, 0)
  const range = max - min || 1
  const usable = H - 24 - 14
  const xStep = (W - PAD - PAD / 2) / (MESES - 1)

  return dadosMeses.value.map((val, i) => ({
    x: PAD + i * xStep,
    y: 24 + ((max - val) / range) * usable,
  }))
})

const pathLinha = computed(() => {
  if (!pontos.value.length) return ''
  return pontos.value
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
    .join(' ')
})

const pathArea = computed(() => {
  if (!pontos.value.length) return ''
  const last = pontos.value[pontos.value.length - 1]
  const first = pontos.value[0]
  const yz = yZero.value
  return (
    `M ${first.x} ${yz} ` +
    pontos.value.map((p) => `L ${p.x} ${p.y}`).join(' ') +
    ` L ${last.x} ${yz} Z`
  )
})

const gridYs = computed(() => {
  const min = Math.min(...dadosMeses.value, 0)
  const max = Math.max(...dadosMeses.value, 0)
  const range = max - min || 1
  const usable = H - 24 - 14
  return [0.25, 0.5, 0.75].map((f) => 24 + (1 - f) * usable)
})
</script>
