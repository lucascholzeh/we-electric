<template>
  <div class="flex flex-col gap-6">

    <!-- ── Destaque principal ── -->
    <div
      class="rounded-2xl border p-5 md:p-7"
      :class="resultados.economiaPositiva
        ? 'bg-primary/5 border-primary/25'
        : 'bg-surface border-surface3'"
    >
      <p class="font-body text-xs uppercase tracking-widest mb-1 text-gray-500">
        {{ resultados.economiaPositiva ? 'Economia mensal estimada' : 'Diferença mensal' }}
      </p>
      <div class="flex items-end gap-3 flex-wrap">
        <span
          class="font-heading font-extrabold text-4xl md:text-5xl leading-none"
          :class="resultados.economiaPositiva ? 'text-primary' : 'text-gray-300'"
        >
          {{ resultados.economiaMensalFmt }}
        </span>
        <span class="font-body text-sm pb-1 text-gray-500">
          {{ resultados.economiaPositiva
            ? 'a favor do veículo elétrico'
            : 'o veículo atual é mais barato' }}
        </span>
      </div>
      <div class="mt-4 grid grid-cols-2 gap-4 pt-4 border-t border-surface3">
        <div>
          <p class="font-body text-xs text-gray-500 mb-0.5">Projeção 12 meses</p>
          <p class="font-heading font-bold text-base"
             :class="resultados.economiaPositiva ? 'text-primary' : 'text-gray-300'">
            {{ resultados.economiaAnualFmt }}
          </p>
        </div>
        <div>
          <p class="font-body text-xs text-gray-500 mb-0.5">Projeção 5 anos</p>
          <p class="font-heading font-bold text-base"
             :class="resultados.economiaPositiva ? 'text-primary' : 'text-gray-300'">
            {{ economia5AnosFmt }}
          </p>
        </div>
      </div>
    </div>

    <!-- ── Comparação de custo mensal ── -->
    <div class="bg-surface rounded-2xl border border-surface3 p-5 md:p-6">
      <p class="font-body text-xs uppercase tracking-widest text-gray-400 mb-4">
        Custo mensal estimado
      </p>

      <div class="flex flex-col gap-4">
        <!-- Atual (combustão) -->
        <div>
          <div class="flex justify-between items-center mb-2">
            <span class="font-body text-sm text-gray-200">Veículo atual</span>
            <span class="font-heading font-bold text-sm text-off-white">{{ resultados.custoAtualFmt }}</span>
          </div>
          <div class="h-3 w-full rounded-full bg-surface2 overflow-hidden">
            <div
              class="h-full rounded-full transition-all duration-700 ease-out"
              :style="{ width: barraAtualPct + '%', background: 'linear-gradient(90deg,#6b7280,#9ca3af)' }"
            />
          </div>
        </div>

        <!-- Novo -->
        <div>
          <div class="flex justify-between items-center mb-2">
            <span class="font-body text-sm text-gray-200">{{ labelNovo }}</span>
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

      <div v-if="reducaoPercent !== 0" class="mt-4 pt-3 border-t border-surface3 flex justify-between items-center">
        <span class="font-body text-xs text-gray-400">
          {{ resultados.economiaPositiva ? 'Redução de custo' : 'Custo extra' }}
        </span>
        <span class="font-heading font-bold text-sm"
              :class="resultados.economiaPositiva ? 'text-primary' : 'text-gray-300'">
          {{ Math.abs(reducaoPercent) }}%
          {{ resultados.economiaPositiva ? 'mais barato' : 'mais caro' }}
        </span>
      </div>
    </div>

    <!-- ── Gráfico acumulado ── -->
    <div class="bg-surface rounded-2xl border border-surface3 p-5 md:p-6">
      <p class="font-body text-xs uppercase tracking-widest text-gray-500 mb-1">
        Economia acumulada — 12 meses
      </p>
      <p class="font-body text-xs text-gray-600 mb-4">
        Valor acumulado mês a mês considerando a diferença de custo
      </p>

      <div class="relative w-full" style="height: 200px;">
        <svg
          :viewBox="`0 0 ${GW} ${GH}`"
          class="w-full h-full"
          aria-hidden="true"
        >
          <!-- Grid horizontal -->
          <line
            v-for="(gl, i) in gridLinhas"
            :key="'g' + i"
            :x1="GP" :y1="gl.y" :x2="GW - GP / 2" :y2="gl.y"
            stroke="#1e1e1e" stroke-width="1"
          />

          <!-- Labels grid esquerda -->
          <text
            v-for="(gl, i) in gridLinhas"
            :key="'gl' + i"
            :x="GP - 4"
            :y="gl.y + 3"
            text-anchor="end"
            font-size="9"
            fill="#555"
            font-family="sans-serif"
          >
            {{ gl.label }}
          </text>

          <!-- Linha zero -->
          <line
            :x1="GP" :y1="yZero" :x2="GW - GP / 2" :y2="yZero"
            stroke="#333" stroke-width="1.5"
          />

          <!-- Área preenchida -->
          <path
            :d="pathArea"
            :fill="resultados.economiaPositiva ? 'rgba(140,198,63,0.15)' : 'rgba(156,163,175,0.10)'"
          />

          <!-- Linha principal -->
          <path
            :d="pathLinha"
            fill="none"
            :stroke="resultados.economiaPositiva ? '#8CC63F' : '#9ca3af'"
            stroke-width="2.5"
            stroke-linecap="round"
            stroke-linejoin="round"
          />

          <!-- Pontos -->
          <circle
            v-for="(pt, i) in pontos"
            :key="'p' + i"
            :cx="pt.x"
            :cy="pt.y"
            r="3.5"
            :fill="resultados.economiaPositiva ? '#8CC63F' : '#9ca3af'"
          />

          <!-- Label do último ponto -->
          <g v-if="pontos.length">
            <rect
              :x="pontos[11].x - 28"
              :y="pontos[11].y - 22"
              width="56"
              height="16"
              rx="4"
              :fill="resultados.economiaPositiva ? 'rgba(140,198,63,0.2)' : 'rgba(156,163,175,0.15)'"
            />
            <text
              :x="pontos[11].x"
              :y="pontos[11].y - 11"
              text-anchor="middle"
              font-size="9"
              font-weight="700"
              :fill="resultados.economiaPositiva ? '#8CC63F' : '#9ca3af'"
              font-family="sans-serif"
            >
              {{ resultados.economiaAnualFmt }}
            </text>
          </g>

          <!-- Labels eixo X -->
          <text
            v-for="(m, i) in mesesLabels"
            :key="'x' + i"
            :x="pontos[i]?.x ?? 0"
            :y="GH - 2"
            text-anchor="middle"
            font-size="9"
            fill="#444"
            font-family="sans-serif"
          >
            {{ m }}
          </text>
        </svg>
      </div>
    </div>

    <!-- ── Comparativo anual ── -->
    <div class="bg-surface rounded-2xl border border-surface3 p-5 md:p-6">
      <p class="font-body text-xs uppercase tracking-widest text-gray-400 mb-4">
        Comparativo anual
      </p>

      <div class="flex flex-col gap-3">
        <div class="flex justify-between items-center py-2 border-b border-surface3">
          <span class="font-body text-sm text-gray-200">Gasto anual — veículo atual</span>
          <span class="font-heading font-bold text-sm text-off-white">{{ custoAnualAtualFmt }}</span>
        </div>
        <div class="flex justify-between items-center py-2 border-b border-surface3">
          <span class="font-body text-sm text-gray-200">Gasto anual — {{ labelNovo }}</span>
          <span class="font-heading font-bold text-sm text-primary">{{ custoAnualNovoFmt }}</span>
        </div>
        <div class="flex justify-between items-center pt-1">
          <span class="font-body text-sm font-semibold"
                :class="resultados.economiaPositiva ? 'text-primary' : 'text-gray-300'">
            {{ resultados.economiaPositiva ? 'Você economiza por ano' : 'Diferença anual' }}
          </span>
          <span class="font-heading font-extrabold text-lg"
                :class="resultados.economiaPositiva ? 'text-primary' : 'text-gray-300'">
            {{ resultados.economiaAnualFmt }}
          </span>
        </div>
      </div>
    </div>

    <!-- ── Custo por 100km e parâmetros ── -->
    <div class="grid grid-cols-2 gap-3 md:gap-4">
      <div class="bg-surface rounded-2xl border border-surface3 p-4 flex flex-col gap-2">
        <p class="font-body text-xs uppercase tracking-widest text-gray-400">Custo / 100km</p>
        <div class="flex flex-col gap-1.5 mt-1">
          <div class="flex justify-between items-center">
            <span class="font-body text-xs text-gray-300">Atual</span>
            <span class="font-heading font-bold text-sm text-off-white">{{ custoPor100AtualFmt }}</span>
          </div>
          <div class="flex justify-between items-center">
            <span class="font-body text-xs text-gray-300">Elétrico</span>
            <span class="font-heading font-bold text-sm text-primary">{{ custoPor100NovoFmt }}</span>
          </div>
        </div>
      </div>

      <div class="bg-surface rounded-2xl border border-surface3 p-4 flex flex-col gap-1">
        <p class="font-body text-xs uppercase tracking-widest text-gray-400">Parâmetros</p>
        <div class="flex flex-col gap-1.5 mt-1">
          <div class="flex justify-between items-center">
            <span class="font-body text-xs text-gray-300">km/mês</span>
            <span class="font-heading font-bold text-sm text-off-white">{{ resultados.kmMensal }}</span>
          </div>
          <div class="flex justify-between items-center">
            <span class="font-body text-xs text-gray-300">Consumo atual</span>
            <span class="font-heading font-bold text-sm text-off-white">{{ consumoAtualFmt }}</span>
          </div>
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

// ── Barras comparativas ───────────────────────────────────────────────────────
const maiorCusto = computed(() =>
  Math.max(props.resultados.custoAtual ?? 0, props.resultados.custoNovo ?? 0, 0.01)
)
const barraAtualPct = computed(() =>
  Math.min(100, Math.round(((props.resultados.custoAtual ?? 0) / maiorCusto.value) * 100))
)
const barraNovoaPct = computed(() =>
  Math.min(100, Math.round(((props.resultados.custoNovo ?? 0) / maiorCusto.value) * 100))
)
const reducaoPercent = computed(() => {
  const a = props.resultados.custoAtual ?? 0
  const n = props.resultados.custoNovo ?? 0
  if (!a) return 0
  return Math.round(((a - n) / a) * 100)
})

// ── Custo / 100km ─────────────────────────────────────────────────────────────
const km = computed(() => props.resultados.kmMensal || 1500)
const custoPor100Atual = computed(() => {
  const c = props.resultados.custoAtual ?? 0
  return km.value > 0 ? (c / km.value) * 100 : 0
})
const custoPor100Novo = computed(() => {
  const c = props.resultados.custoNovo ?? 0
  return km.value > 0 ? (c / km.value) * 100 : 0
})
const custoPor100AtualFmt = computed(() => `R$ ${formatarNumero(custoPor100Atual.value, 2)}`)
const custoPor100NovoFmt = computed(() => `R$ ${formatarNumero(custoPor100Novo.value, 2)}`)

// ── Extras ────────────────────────────────────────────────────────────────────
const economia5AnosFmt = computed(() =>
  formatarMoeda(Math.abs(props.resultados.economiaMensal ?? 0) * 60)
)
const consumoAtualFmt = computed(() => {
  const c = props.resultados.consumoAtual
  if (!c) return '—'
  return `${formatarNumero(Number(c), 1)} km/L`
})

// ── Gráfico SVG acumulado ─────────────────────────────────────────────────────
const GW = 480   // viewBox width
const GH = 200   // viewBox height
const GP = 40    // padding esquerdo (para labels) e direito/2

const MESES = 12
const mesesLabels = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez']

// Área utilizável: topo 20px (label último ponto), base 16px (label X)
const TOP_PAD = 28
const BOT_PAD = 16
const usableH = GH - TOP_PAD - BOT_PAD

const dadosMeses = computed(() => {
  const e = props.resultados.economiaMensal ?? 0
  return Array.from({ length: MESES }, (_, i) => e * (i + 1))
})

// Inclui sempre o zero para que a linha zero fique visível
const valMin = computed(() => Math.min(0, ...dadosMeses.value))
const valMax = computed(() => Math.max(0, ...dadosMeses.value))
const range = computed(() => valMax.value - valMin.value || 1)

function yFromVal(v) {
  // valMax → TOP_PAD (topo); valMin → TOP_PAD + usableH (base)
  return TOP_PAD + ((valMax.value - v) / range.value) * usableH
}

const yZero = computed(() => yFromVal(0))

const pontos = computed(() => {
  const xStep = (GW - GP - GP / 2) / (MESES - 1)
  return dadosMeses.value.map((val, i) => ({
    x: GP + i * xStep,
    y: yFromVal(val),
  }))
})

const pathLinha = computed(() => {
  if (!pontos.value.length) return ''
  return pontos.value.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
})

const pathArea = computed(() => {
  if (!pontos.value.length) return ''
  const yz = yZero.value
  const first = pontos.value[0]
  const last = pontos.value[pontos.value.length - 1]
  return (
    `M ${first.x.toFixed(1)} ${yz.toFixed(1)} ` +
    pontos.value.map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ') +
    ` L ${last.x.toFixed(1)} ${yz.toFixed(1)} Z`
  )
})

// Grid: 3 linhas horizontais com labels de valor
const gridLinhas = computed(() => {
  const steps = [0.25, 0.5, 0.75, 1.0]
  return steps.map((f) => {
    const v = valMin.value + f * range.value
    return {
      y: yFromVal(v),
      label: formatarMoeda(v).replace('R$ ', 'R$ '),
    }
  })
})
</script>
