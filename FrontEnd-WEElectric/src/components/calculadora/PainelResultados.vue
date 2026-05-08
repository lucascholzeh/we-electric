<template>
  <div class="flex flex-col gap-6 painel-resultados">

    <!-- ── Destaque principal ── -->
    <div
      class="rounded-2xl border p-5 md:p-7"
      :class="resultados.economiaPositiva
        ? 'bg-primary/5 border-primary/25'
        : 'bg-surface border-surface3'"
    >
      <p class="font-body text-xs uppercase tracking-widest mb-2 text-gray-500">
        {{ resultados.economiaPositiva ? 'Economia mensal estimada' : 'Diferença mensal' }}
      </p>
      <div class="flex items-end gap-3 flex-wrap">
        <span
          class="font-heading font-extrabold text-6xl md:text-7xl leading-none"
          :class="resultados.economiaPositiva ? 'text-primary' : 'text-gray-300'"
        >
          {{ resultados.economiaMensalFmt }}
        </span>
        <span class="font-body text-sm pb-2 text-gray-500">
          {{ resultados.economiaPositiva
            ? 'a favor do veículo elétrico'
            : 'o veículo atual é mais barato' }}
        </span>
      </div>
      <div class="mt-5 grid grid-cols-2 gap-4 pt-4 border-t border-surface3">
        <div>
          <p class="font-body text-xs text-gray-500 mb-0.5">Projeção 12 meses</p>
          <p class="font-heading font-bold text-base"
             :class="resultados.economiaPositiva ? 'text-primary' : 'text-gray-300'">
            {{ resultados.economiaAnualFmt }}
          </p>
        </div>
        <div>
          <p class="font-body text-xs text-gray-500 mb-0.5">Projeção 3 anos</p>
          <p class="font-heading font-bold text-base"
             :class="resultados.economiaPositiva ? 'text-primary' : 'text-gray-300'">
            {{ economia3AnosFmt }}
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

    <!-- ── Gráfico economia acumulada 36 meses ── -->
    <div class="bg-surface rounded-2xl border border-surface3 p-5 md:p-6 no-print-break">

      <!-- Cabeçalho com tooltip fixo -->
      <div class="flex items-start justify-between mb-4">
        <div>
          <p class="font-body text-xs uppercase tracking-widest text-gray-400">Economia acumulada</p>
          <p class="font-body text-xs text-gray-500 mt-0.5">Passe o mouse no gráfico</p>
        </div>
        <div class="bg-dark border border-surface3 rounded-xl px-3 py-2 text-right min-w-[100px] transition-all duration-150">
          <p class="font-body text-[10px] text-gray-500 mb-0.5">
            {{ tooltipMes ? tooltipMes.label : '3 anos' }}
          </p>
          <p class="font-heading font-extrabold text-sm"
             :class="resultados.economiaPositiva ? 'text-primary' : 'text-gray-300'">
            {{ tooltipMes ? tooltipMes.valorFmt : economia3AnosFmt }}
          </p>
        </div>
      </div>

      <!-- SVG -->
      <div class="relative w-full" style="height: 180px;">
        <svg
          :viewBox="`0 0 ${AW} ${AH}`"
          class="w-full h-full overflow-visible"
          @mouseleave="tooltipMes = null"
        >
          <defs>
            <linearGradient :id="gradId" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%"
                :stop-color="resultados.economiaPositiva ? '#8CC63F' : '#9ca3af'"
                stop-opacity="0.3"/>
              <stop offset="100%"
                :stop-color="resultados.economiaPositiva ? '#8CC63F' : '#9ca3af'"
                stop-opacity="0.02"/>
            </linearGradient>
          </defs>

          <!-- Grid horizontal -->
          <line
            v-for="(gl, i) in aGridLinhas"
            :key="'ag' + i"
            :x1="APL" :y1="gl.y" :x2="AW - APR" :y2="gl.y"
            stroke="#222" stroke-width="1"
          />
          <text
            v-for="(gl, i) in aGridLinhas"
            :key="'agl' + i"
            :x="APL - 4" :y="gl.y + 3"
            text-anchor="end" font-size="8" fill="#555" font-family="sans-serif"
          >{{ gl.label }}</text>

          <!-- Área preenchida -->
          <path :d="aPathArea" :fill="`url(#${gradId})`" />

          <!-- Linha principal -->
          <path
            :d="aPathLinha"
            fill="none"
            :stroke="resultados.economiaPositiva ? '#8CC63F' : '#9ca3af'"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          />

          <!-- Marcos: 6m, 1a, 2a, 3a -->
          <g v-for="m in aMarcosVisiveis" :key="'mc' + m.idx">
            <line
              :x1="aPontos[m.idx].x" :y1="aPontos[m.idx].y"
              :x2="aPontos[m.idx].x" :y2="aYZero"
              stroke="#333" stroke-width="1" stroke-dasharray="3,3"
            />
            <circle
              :cx="aPontos[m.idx].x" :cy="aPontos[m.idx].y"
              r="4"
              :fill="resultados.economiaPositiva ? '#8CC63F' : '#9ca3af'"
              stroke="#0d0d0d" stroke-width="2"
            />
            <rect
              :x="aPontos[m.idx].x - 22"
              :y="aPontos[m.idx].y - 20"
              width="44" height="14" rx="3"
              :fill="resultados.economiaPositiva ? 'rgba(140,198,63,0.18)' : 'rgba(156,163,175,0.15)'"
            />
            <text
              :x="aPontos[m.idx].x" :y="aPontos[m.idx].y - 9"
              text-anchor="middle" font-size="8" font-weight="700"
              :fill="resultados.economiaPositiva ? '#8CC63F' : '#9ca3af'"
              font-family="sans-serif"
            >{{ m.valorAbrev }}</text>
            <text
              :x="aPontos[m.idx].x" :y="AH - 1"
              text-anchor="middle" font-size="8" fill="#666" font-family="sans-serif"
            >{{ m.label }}</text>
          </g>

          <!-- Linha vertical hover -->
          <line
            v-if="aHoverIdx !== null"
            :x1="aPontos[aHoverIdx].x" :y1="ATP"
            :x2="aPontos[aHoverIdx].x" :y2="aYZero"
            stroke="#555" stroke-width="1" stroke-dasharray="2,2"
          />
          <circle
            v-if="aHoverIdx !== null"
            :cx="aPontos[aHoverIdx].x" :cy="aPontos[aHoverIdx].y"
            r="5"
            :fill="resultados.economiaPositiva ? '#8CC63F' : '#9ca3af'"
            stroke="#0d0d0d" stroke-width="2"
          />

          <!-- Áreas invisíveis de hover por ponto -->
          <rect
            v-for="(pt, i) in aPontos"
            :key="'hr' + i"
            :x="pt.x - aXStep / 2"
            :y="ATP"
            :width="aXStep"
            :height="AH - ATP - ABP"
            fill="transparent"
            style="cursor: crosshair;"
            @mouseenter="tooltipMes = { label: aLabels[i], valorFmt: formatarMoeda(aDados[i]) }"
          />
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

    <!-- ── Botão exportar PDF ── -->
    <div class="no-print">
      <button
        @click="exportarPDF"
        class="w-full flex items-center justify-center gap-2 min-h-[44px] rounded-xl border border-surface3 bg-surface text-gray-300 font-body text-sm hover:border-primary/50 hover:text-primary transition-colors duration-200"
      >
        <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
          <path stroke-linecap="round" stroke-linejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3M3 17v3a1 1 0 001 1h16a1 1 0 001-1v-3M3 7V4a1 1 0 011-1h4l2 3h8a1 1 0 011 1v3" />
        </svg>
        Exportar PDF
      </button>
    </div>

    <!-- ── Cabeçalho visível apenas no print ── -->
    <div class="print-only print-header">
      <p class="print-brand">WE Electric</p>
      <p class="print-subtitle">Simulação de Economia — Veículo Elétrico</p>
    </div>

  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { formatarMoeda, formatarNumero } from '@/utils/custos.js'

const props = defineProps({
  resultados: { type: Object, required: true },
  modoVeiculo: { type: String, default: 'eletrico' },
})

const labelNovo = computed(() =>
  props.modoVeiculo === 'hibrido' ? 'Veículo híbrido' : 'Veículo elétrico'
)

// ── Barras comparativas de custo mensal ───────────────────────────────────────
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

// ── Comparativo anual ─────────────────────────────────────────────────────────
const custoAnualAtualFmt = computed(() => formatarMoeda((props.resultados.custoAtual ?? 0) * 12))
const custoAnualNovoFmt = computed(() => formatarMoeda((props.resultados.custoNovo ?? 0) * 12))

// ── Projeções ─────────────────────────────────────────────────────────────────
const economia3AnosFmt = computed(() =>
  formatarMoeda(Math.abs(props.resultados.economiaMensal ?? 0) * 36)
)
const consumoAtualFmt = computed(() => {
  const c = props.resultados.consumoAtual
  if (!c) return '—'
  return `${formatarNumero(Number(c), 1)} km/L`
})

// ── Exportar PDF ──────────────────────────────────────────────────────────────
function exportarPDF() {
  window.print()
}

// ── Gráfico economia acumulada 36 meses ───────────────────────────────────────
const AW = 480
const AH = 160
const APL = 36   // padding esquerdo (labels Y)
const APR = 8    // padding direito
const ATP = 24   // padding topo (espaço badges)
const ABP = 14   // padding base (labels X)
const aUsableH = AH - ATP - ABP

const gradId = 'areaGrad'

const aDados = computed(() => {
  const e = props.resultados.economiaMensal ?? 0
  return Array.from({ length: 36 }, (_, i) => e * (i + 1))
})

const aLabels = computed(() => {
  const nomes = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez']
  return Array.from({ length: 36 }, (_, i) => `${nomes[i % 12]}/A${Math.floor(i / 12) + 1}`)
})

const aValMax = computed(() => Math.max(0, ...aDados.value))
const aValMin = computed(() => Math.min(0, ...aDados.value))
const aRange  = computed(() => aValMax.value - aValMin.value || 1)

function aYFromVal(v) {
  return ATP + ((aValMax.value - v) / aRange.value) * aUsableH
}

const aYZero = computed(() => aYFromVal(0))
const aXStep  = computed(() => (AW - APL - APR) / 35)

const aPontos = computed(() =>
  aDados.value.map((val, i) => ({
    x: APL + i * aXStep.value,
    y: aYFromVal(val),
  }))
)

const aPathLinha = computed(() =>
  aPontos.value.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
)

const aPathArea = computed(() => {
  const yz  = aYZero.value
  const pts = aPontos.value
  return (
    `M ${pts[0].x.toFixed(1)} ${yz.toFixed(1)} ` +
    pts.map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ') +
    ` L ${pts[35].x.toFixed(1)} ${yz.toFixed(1)} Z`
  )
})

const aGridLinhas = computed(() =>
  [0.33, 0.66, 1.0].map((f) => {
    const v = aValMin.value + f * aRange.value
    return { y: aYFromVal(v), label: formatarMoeda(v) }
  })
)

function abrevMoeda(v) {
  if (!Number.isFinite(v)) return '—'
  const abs  = Math.abs(v)
  const sinal = v < 0 ? '-' : ''
  if (abs >= 1000) return `${sinal}R$${(abs / 1000).toFixed(1)}k`
  return `${sinal}R$${Math.round(abs)}`
}

const aMarcosVisiveis = computed(() =>
  [
    { idx: 5,  label: '6 meses' },
    { idx: 11, label: '1 ano'   },
    { idx: 23, label: '2 anos'  },
    { idx: 35, label: '3 anos'  },
  ].map((m) => ({ ...m, valorAbrev: abrevMoeda(aDados.value[m.idx]) }))
)

const tooltipMes = ref(null)
const aHoverIdx = computed(() => {
  if (!tooltipMes.value) return null
  return aLabels.value.indexOf(tooltipMes.value.label)
})
</script>

<style scoped>
/* ── Print ── */
.print-only { display: none; }

@media print {
  .no-print { display: none !important; }
  .print-only { display: block !important; }

  .painel-resultados,
  .painel-resultados * {
    background: white !important;
    color: #111 !important;
    border-color: #e5e7eb !important;
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }

  .text-primary,
  [class*="text-primary"] {
    color: #5a9e1a !important;
  }

  .text-gray-300,
  .text-gray-500,
  .text-gray-400 {
    color: #555 !important;
  }

  .print-header {
    margin-bottom: 16px;
    padding-bottom: 12px;
    border-bottom: 2px solid #5a9e1a !important;
  }
  .print-brand {
    font-size: 20px;
    font-weight: 800;
    color: #5a9e1a !important;
    margin: 0;
  }
  .print-subtitle {
    font-size: 12px;
    color: #555 !important;
    margin: 2px 0 0;
  }

  .no-print-break {
    break-inside: avoid;
  }
}
</style>
