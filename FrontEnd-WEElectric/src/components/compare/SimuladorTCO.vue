<template>
  <section
    class="bg-surface rounded-2xl border border-surface3 p-4 md:p-6 simulador-tco"
    aria-labelledby="tco-titulo"
  >
    <header class="mb-5 pl-3 border-l-2 border-primary/60">
      <h3
        id="tco-titulo"
        class="font-heading font-bold text-base md:text-lg text-off-white"
      >
        Gasto com combustível e energia
      </h3>
      <p class="font-body text-[11px] md:text-xs text-gray-500 mt-0.5">
        Quanto cada modelo consome em até 5 anos de uso. Ajuste a quilometragem
        para ver como muda na rotina real do cliente.
      </p>
    </header>

    <!-- ── CONTROLES ── -->
    <div class="bg-surface2/60 rounded-xl border border-surface3 p-4 mb-5 no-print">
      <!-- Slider km/mês -->
      <div class="mb-4">
        <div class="flex items-end justify-between mb-2 gap-2 flex-wrap">
          <label
            for="tco-km"
            class="font-body text-xs uppercase tracking-widest text-gray-400"
          >
            Quilometragem mensal
          </label>
          <div class="flex items-baseline gap-1">
            <span class="font-heading font-extrabold text-2xl md:text-3xl text-primary">
              {{ kmMensal.toLocaleString('pt-BR') }}
            </span>
            <span class="font-body text-xs text-gray-400">km/mês</span>
          </div>
        </div>
        <input
          id="tco-km"
          v-model.number="kmMensal"
          type="range"
          min="300"
          max="5000"
          step="100"
          class="w-full slider-tco"
          :style="{ '--pct': sliderPct + '%' }"
          aria-label="Quilometragem mensal estimada"
        />
        <div class="flex justify-between mt-1">
          <span class="font-body text-[10px] text-gray-600">300 km</span>
          <span class="font-body text-[10px] text-gray-600">5.000 km</span>
        </div>
      </div>

      <!-- Toggles -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <p class="font-body text-[10px] uppercase tracking-widest text-gray-500 mb-1.5">
            Energia (modelos elétricos)
          </p>
          <div class="inline-flex bg-surface rounded-lg border border-surface3 p-0.5 w-full">
            <button
              type="button"
              class="flex-1 px-3 py-1.5 rounded-md text-xs font-body font-semibold transition-colors duration-150 min-h-[36px]"
              :class="varianteEnergia === 'residencial'
                ? 'bg-primary text-dark'
                : 'text-gray-400 hover:text-off-white'"
              @click="varianteEnergia = 'residencial'"
            >
              Residencial
            </button>
            <button
              type="button"
              class="flex-1 px-3 py-1.5 rounded-md text-xs font-body font-semibold transition-colors duration-150 min-h-[36px]"
              :class="varianteEnergia === 'posto'
                ? 'bg-primary text-dark'
                : 'text-gray-400 hover:text-off-white'"
              @click="varianteEnergia = 'posto'"
            >
              Posto recarga
            </button>
          </div>
        </div>

        <div>
          <p class="font-body text-[10px] uppercase tracking-widest text-gray-500 mb-1.5">
            Cenário de uso
          </p>
          <div class="inline-flex bg-surface rounded-lg border border-surface3 p-0.5 w-full">
            <button
              v-for="opt in cenarioOpts"
              :key="opt.value"
              type="button"
              class="flex-1 px-2 py-1.5 rounded-md text-xs font-body font-semibold transition-colors duration-150 min-h-[36px]"
              :class="cenario === opt.value
                ? 'bg-primary text-dark'
                : 'text-gray-400 hover:text-off-white'"
              @click="cenario = opt.value"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>
      </div>

      <p class="font-body text-[10px] text-gray-600 mt-3 leading-relaxed">
        Apenas custo de uso (combustível ou energia recarregada).
        Preço de compra, manutenção e seguro não incluídos.
      </p>
    </div>

    <!-- ── GRÁFICO ── -->
    <div class="bg-surface2/40 rounded-xl border border-surface3 p-3 md:p-4 no-print-break">
      <!-- Header do gráfico com indicador de maior diferença -->
      <div
        v-if="maiorDiferenca"
        class="flex items-center justify-between gap-3 mb-3 flex-wrap"
      >
        <p class="font-body text-[10px] md:text-xs uppercase tracking-widest text-gray-500">
          Gasto acumulado em combustível/energia
        </p>
        <div
          class="inline-flex items-center gap-2 px-3 py-1.5 rounded-full
                 bg-primary/10 border border-primary/30"
        >
          <svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
            <path stroke-linecap="round" stroke-linejoin="round" d="M7 11l5-5m0 0l5 5m-5-5v12" />
            <path stroke-linecap="round" stroke-linejoin="round" d="M7 13l5 5m0 0l5-5" transform="translate(0 -2)" />
          </svg>
          <span class="font-body text-[10px] md:text-xs text-gray-400">
            Maior diferença:
          </span>
          <span class="font-heading font-bold text-xs md:text-sm text-primary">
            {{ formatarMoeda(maiorDiferenca.diferenca) }}
          </span>
          <span class="font-body text-[10px] md:text-xs text-gray-500">
            ({{ rotuloMes(maiorDiferenca.mes) }})
          </span>
        </div>
      </div>

      <div class="relative w-full" :style="`height: ${alturaGrafico}px;`">
        <svg
          :viewBox="`0 0 ${VW} ${VH}`"
          class="w-full h-full overflow-visible"
          preserveAspectRatio="none"
          @mouseleave="hoverMes = null"
        >
          <defs>
            <linearGradient
              v-for="ds in datasetsNoGrafico"
              :key="`grad-${ds.indice}`"
              :id="`tco-grad-${ds.indice}-${gradKey}`"
              x1="0" y1="0" x2="0" y2="1"
            >
              <stop offset="0%" :stop-color="ds.cor" stop-opacity="0.22"/>
              <stop offset="100%" :stop-color="ds.cor" stop-opacity="0.01"/>
            </linearGradient>
          </defs>

          <!-- Grid horizontal -->
          <line
            v-for="(gl, i) in gridLinhas"
            :key="`gl-${i}`"
            :x1="PL" :y1="gl.y" :x2="VW - PR" :y2="gl.y"
            stroke="#1f1f1f" stroke-width="1"
          />
          <text
            v-for="(gl, i) in gridLinhas"
            :key="`gll-${i}`"
            :x="PL - 6" :y="gl.y + 3"
            text-anchor="end"
            class="fill-gray-600"
            style="font-size: 10px; font-family: 'DM Sans', sans-serif;"
          >{{ gl.label }}</text>

          <!-- Marcos verticais (1, 3, 5 anos) -->
          <g v-for="m in marcos" :key="`mc-${m.mes}`">
            <line
              :x1="xParaMes(m.mes)" :y1="PT"
              :x2="xParaMes(m.mes)" :y2="VH - PB"
              stroke="#222" stroke-width="1" stroke-dasharray="3,3"
            />
            <text
              :x="xParaMes(m.mes)" :y="VH - 4"
              text-anchor="middle"
              class="fill-gray-500"
              style="font-size: 10px; font-family: 'DM Sans', sans-serif;"
            >{{ m.label }}</text>
          </g>

          <!-- Régua vertical: maior diferença entre curvas -->
          <g v-if="indicadorDiferenca" class="opacity-90">
            <line
              :x1="indicadorDiferenca.x" :y1="indicadorDiferenca.yMax"
              :x2="indicadorDiferenca.x" :y2="indicadorDiferenca.yMin"
              stroke="#8CC63F"
              stroke-width="1.5"
              stroke-dasharray="4,3"
            />
            <!-- Marcador topo (triângulo apontando para baixo) -->
            <polygon
              :points="`${indicadorDiferenca.x - 4},${indicadorDiferenca.yMax - 6}
                        ${indicadorDiferenca.x + 4},${indicadorDiferenca.yMax - 6}
                        ${indicadorDiferenca.x},${indicadorDiferenca.yMax}`"
              fill="#8CC63F"
            />
            <!-- Marcador base (triângulo apontando para cima) -->
            <polygon
              :points="`${indicadorDiferenca.x - 4},${indicadorDiferenca.yMin + 6}
                        ${indicadorDiferenca.x + 4},${indicadorDiferenca.yMin + 6}
                        ${indicadorDiferenca.x},${indicadorDiferenca.yMin}`"
              fill="#8CC63F"
            />
          </g>

          <!-- Áreas + linhas por dataset (somente com preço) -->
          <g v-for="ds in datasetsNoGrafico" :key="`ds-${ds.indice}`">
            <path
              :d="ds.pathArea"
              :fill="`url(#tco-grad-${ds.indice}-${gradKey})`"
              :opacity="opacidade(ds.indice)"
              class="transition-opacity duration-300"
            />
            <path
              :d="ds.pathLinha"
              fill="none"
              :stroke="ds.cor"
              :opacity="opacidade(ds.indice)"
              stroke-width="2.5"
              stroke-linecap="round"
              stroke-linejoin="round"
              class="transition-opacity duration-300"
            />
          </g>

          <!-- Linha vertical hover -->
          <line
            v-if="hoverMes !== null"
            :x1="xParaMes(hoverMes)" :y1="PT"
            :x2="xParaMes(hoverMes)" :y2="VH - PB"
            stroke="#444" stroke-width="1" stroke-dasharray="2,2"
          />
          <g v-if="hoverMes !== null">
            <circle
              v-for="ds in datasetsNoGrafico"
              :key="`hp-${ds.indice}`"
              :cx="xParaMes(hoverMes)"
              :cy="yParaValor(ds.serie[hoverMes])"
              r="5"
              :fill="ds.cor"
              stroke="#0a0a0a" stroke-width="2"
              :opacity="opacidade(ds.indice)"
            />
          </g>

          <!-- Áreas invisíveis para hover por mês -->
          <rect
            v-for="m in 61"
            :key="`hr-${m - 1}`"
            :x="xParaMes(m - 1) - hoverStep / 2"
            :y="PT"
            :width="hoverStep"
            :height="VH - PT - PB"
            fill="transparent"
            style="cursor: crosshair;"
            @mouseenter="hoverMes = m - 1"
          />
        </svg>
      </div>

      <!-- Tooltip card (mobile + desktop) -->
      <div
        v-if="hoverMes !== null && datasetsNoGrafico.length"
        class="mt-3 bg-surface rounded-lg border border-surface3 p-3
               flex flex-col gap-1.5"
      >
        <p class="font-body text-[10px] uppercase tracking-widest text-gray-500">
          {{ rotuloMes(hoverMes) }}
        </p>
        <div
          v-for="ds in datasetsNoGrafico"
          :key="`tt-${ds.indice}`"
          class="flex items-center justify-between gap-3"
        >
          <span class="flex items-center gap-2 min-w-0">
            <span class="w-2.5 h-2.5 rounded-full shrink-0" :style="{ background: ds.cor }"></span>
            <span class="font-body text-xs text-gray-300 truncate">
              {{ ds.modelo.marca }} {{ ds.modelo.modelo }}
            </span>
          </span>
          <span class="font-heading font-bold text-xs text-off-white shrink-0">
            {{ formatarMoeda(ds.serie[hoverMes]) }}
          </span>
        </div>
      </div>
    </div>

    <!-- ── LEGENDA / TOTAIS ── -->
    <div class="mt-5 grid grid-cols-1 gap-2" :class="legendaGridClass">
      <button
        v-for="(ds, i) in datasets"
        :key="`leg-${i}`"
        type="button"
        :disabled="ds.semDados"
        class="bg-surface2/60 border rounded-lg p-3 text-left
               flex flex-col gap-1 transition-all duration-200 min-h-[80px]
               disabled:cursor-not-allowed"
        :class="ds.semDados
          ? 'border-amber-400/40 opacity-70'
          : ehMaisEconomico(i)
            ? 'border-primary/50'
            : 'border-surface3'"
        @click="toggleVisivel(i)"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="flex items-center gap-2 min-w-0">
            <span
              class="w-3 h-3 rounded-full shrink-0"
              :class="ds.semDados ? 'border-2' : ''"
              :style="ds.semDados
                ? { borderColor: ds.cor, background: 'transparent' }
                : { background: ds.cor }"
            ></span>
            <span class="font-body text-xs md:text-sm text-off-white truncate">
              {{ ds.modelo.marca }} {{ ds.modelo.modelo }}
            </span>
          </span>
          <span
            v-if="ds.semDados"
            class="font-body text-[9px] uppercase tracking-wider text-amber-400 font-bold shrink-0"
          >
            Sem dados
          </span>
          <span
            v-else-if="ehMaisEconomico(i)"
            class="font-body text-[9px] uppercase tracking-wider text-primary font-bold shrink-0"
          >
            Mais econômico
          </span>
        </div>
        <div class="flex items-end justify-between gap-2 mt-0.5">
          <div class="flex flex-col min-w-0">
            <span
              v-if="ds.semDados"
              class="font-body text-xs text-amber-400 italic"
            >
              Sem consumo cadastrado
            </span>
            <template v-else>
              <span class="font-heading font-bold text-base md:text-lg text-off-white leading-tight">
                {{ formatarMoeda(ds.serie[60]) }}
              </span>
              <span class="font-body text-[10px] text-gray-500">
                em 5 anos · {{ formatarMoeda(ds.custoMes) }}/mês
              </span>
            </template>
          </div>
          <span
            v-if="!ds.semDados && !visiveis[i]"
            class="font-body text-[10px] uppercase text-gray-500 italic shrink-0"
          >Oculto</span>
        </div>
        <p
          v-if="!ds.semDados && visiveis[i] && ds.fallback"
          class="font-body text-[10px] text-gray-500 italic mt-0.5"
        >
          Sem consumo elétrico — usando combustão
        </p>
      </button>
    </div>
  </section>
</template>

<script setup>
import { computed, ref, onMounted, onBeforeUnmount } from 'vue'
import {
  custoMensal,
  formatarMoeda,
  combustivelExibido,
  ehHEV,
  MODELO_CORES,
} from '@/utils/custos.js'

const props = defineProps({
  modelos: { type: Array, required: true },
})

// ── Estado dos controles ──
const kmMensal = ref(1500)
const varianteEnergia = ref('residencial')
const cenario = ref('misto')

const cenarioOpts = [
  { value: 'cidade', label: 'Cidade' },
  { value: 'estrada', label: 'Estrada' },
  { value: 'misto', label: 'Misto' },
]

const visiveis = ref(props.modelos.map(() => true))

function toggleVisivel(i) {
  // Modelos sem dados de consumo não viram curva — botão desabilitado
  if (temConsumo(props.modelos[i]) === false) return
  const visiveisCount = visiveis.value.filter((v, idx) => v && temConsumo(props.modelos[idx])).length
  if (visiveis.value[i] && visiveisCount <= 1) return
  visiveis.value[i] = !visiveis.value[i]
}

function opacidade(i) {
  return visiveis.value[i] ? 1 : 0.08
}

const sliderPct = computed(() => {
  return ((kmMensal.value - 300) / (5000 - 300)) * 100
})

// ── Modelos sem dados de consumo (não conseguem entrar no gráfico) ──
function temConsumo(modelo) {
  const s = modelo?.specs || {}
  return [s.consumo_cidade, s.consumo_estrada, s.consumo_cidade_eletrico, s.consumo_estrada_eletrico]
    .some((v) => Number(v) > 0)
}

// ── Geometria do SVG ──
const VW = 600
const VH = 380
const PL = 70
const PR = 16
const PT = 28
const PB = 28

const larguraJanela = ref(typeof window !== 'undefined' ? window.innerWidth : 1024)
function atualizarLargura() {
  larguraJanela.value = window.innerWidth
}
onMounted(() => {
  if (typeof window !== 'undefined') window.addEventListener('resize', atualizarLargura)
})
onBeforeUnmount(() => {
  if (typeof window !== 'undefined') window.removeEventListener('resize', atualizarLargura)
})

const alturaGrafico = computed(() => (larguraJanela.value < 640 ? 320 : 420))

// ── Cálculo das séries ──
// Cada série mostra o custo APENAS de combustível/energia acumulado mês a mês,
// começando em 0 no mês 0. O preço de compra do veículo é deliberadamente
// excluído: ele dominaria a magnitude e esconderia o efeito do slider/toggles.
//
// HEVs (combustão pura com motor elétrico — sem recarga na tomada) e modelos
// a combustão sempre usam gasolina. Híbridos plug-in tentam a variante elétrica
// selecionada, com fallback automático para gasolina se faltar consumo elétrico.
function calcularSerie(modelo) {
  const cat = combustivelExibido(modelo)
  const semRecarga = modelo?.combustivel === 'combustao' || ehHEV(modelo)

  let cm = null
  let varianteUsada = null
  let fallback = false

  if (semRecarga) {
    cm = custoMensal(modelo, 'gasolina', kmMensal.value, cenario.value)
    varianteUsada = 'gasolina'
  } else {
    cm = custoMensal(modelo, varianteEnergia.value, kmMensal.value, cenario.value)
    varianteUsada = varianteEnergia.value
    if (cm == null && cat === 'hibrido') {
      cm = custoMensal(modelo, 'gasolina', kmMensal.value, cenario.value)
      varianteUsada = 'gasolina'
      fallback = true
    }
  }

  const custoMes = cm == null ? 0 : cm
  const serie = new Array(61)
  for (let mes = 0; mes <= 60; mes++) {
    serie[mes] = custoMes * mes
  }
  return { serie, custoMes, varianteUsada, fallback, semDados: cm == null }
}

// Eixo Y começa em 0 (todas as séries começam em 0 no mês 0) e termina em max + margem.
// Como já não há preço base "achatando" tudo, as curvas usam o gráfico inteiro.
const limitesY = computed(() => {
  const todos = []
  props.modelos.forEach((m, i) => {
    if (!visiveis.value[i]) return
    if (!temConsumo(m)) return
    const { serie } = calcularSerie(m)
    todos.push(...serie)
  })
  if (!todos.length) return { min: 0, max: 1 }

  const max = Math.max(...todos)
  return {
    min: 0,
    max: max * 1.05, // 5% de margem no topo
  }
})

const valMin = computed(() => limitesY.value.min)
const valMax = computed(() => limitesY.value.max)

function xParaMes(mes) {
  return PL + (mes / 60) * (VW - PL - PR)
}
function yParaValor(v) {
  const range = valMax.value - valMin.value
  if (range <= 0) return VH - PB
  return PT + ((valMax.value - v) / range) * (VH - PT - PB)
}

const hoverStep = computed(() => (VW - PL - PR) / 60)

function pathLinha(serie) {
  return serie
    .map((v, i) => `${i === 0 ? 'M' : 'L'} ${xParaMes(i).toFixed(1)} ${yParaValor(v).toFixed(1)}`)
    .join(' ')
}
function pathArea(serie) {
  const yBase = (VH - PB).toFixed(1)
  return (
    `M ${xParaMes(0).toFixed(1)} ${yBase} ` +
    serie
      .map((v, i) => `L ${xParaMes(i).toFixed(1)} ${yParaValor(v).toFixed(1)}`)
      .join(' ') +
    ` L ${xParaMes(60).toFixed(1)} ${yBase} Z`
  )
}

const datasets = computed(() =>
  props.modelos.map((m, i) => {
    const { serie, custoMes, varianteUsada, fallback, semDados } = calcularSerie(m)
    return {
      modelo: m,
      indice: i,
      cor: MODELO_CORES[i % MODELO_CORES.length],
      serie,
      custoMes,
      varianteUsada,
      fallback,
      semDados,
      pathLinha: pathLinha(serie),
      pathArea: pathArea(serie),
    }
  }),
)

// Apenas datasets com dados de consumo entram no SVG
const datasetsNoGrafico = computed(() =>
  datasets.value.filter((ds) => !ds.semDados),
)

const gridLinhas = computed(() => {
  const range = valMax.value - valMin.value
  if (range <= 0) return []
  return [0.0, 0.25, 0.5, 0.75, 1.0].map((f) => {
    const v = valMin.value + f * range
    return { y: yParaValor(v), label: abrevMoeda(v) }
  })
})

// Maior diferença entre as curvas em qualquer mês — útil quando modelos são parecidos
// porque o cliente vê concretamente "no auge, R$ X separa os modelos".
const maiorDiferenca = computed(() => {
  const ds = datasetsNoGrafico.value
  if (ds.length < 2) return null

  let melhorMes = 0
  let maxDiff = 0

  for (let mes = 0; mes <= 60; mes++) {
    const valores = ds.map((d) => d.serie[mes])
    const maxV = Math.max(...valores)
    const minV = Math.min(...valores)
    const diff = maxV - minV
    if (diff > maxDiff) {
      maxDiff = diff
      melhorMes = mes
    }
  }
  if (maxDiff <= 0) return null
  return { mes: melhorMes, diferenca: maxDiff }
})

// Régua vertical destacando a maior diferença diretamente no SVG.
const indicadorDiferenca = computed(() => {
  if (!maiorDiferenca.value) return null
  const { mes, diferenca } = maiorDiferenca.value
  const ds = datasetsNoGrafico.value
  if (ds.length < 2) return null

  const valores = ds.map((d) => d.serie[mes])
  const maxV = Math.max(...valores)
  const minV = Math.min(...valores)

  return {
    x: xParaMes(mes),
    yMax: yParaValor(maxV),  // posição visual mais alta (topo da régua)
    yMin: yParaValor(minV),  // posição visual mais baixa (base da régua)
    diferenca,
    mes,
  }
})

function abrevMoeda(v) {
  if (!Number.isFinite(v)) return '—'
  if (v >= 1_000_000) return `R$ ${(v / 1_000_000).toFixed(1)}M`
  if (v >= 1000) return `R$ ${(v / 1000).toFixed(0)}k`
  return `R$ ${Math.round(v)}`
}

const marcos = [
  { mes: 12, label: '1 ano' },
  { mes: 36, label: '3 anos' },
  { mes: 60, label: '5 anos' },
]

const hoverMes = ref(null)

function rotuloMes(mes) {
  if (mes === 0) return 'Hoje'
  const anos = Math.floor(mes / 12)
  const meses = mes % 12
  if (anos === 0) return `${mes} ${mes === 1 ? 'mês' : 'meses'}`
  if (meses === 0) return `${anos} ${anos === 1 ? 'ano' : 'anos'}`
  return `${anos}a ${meses}m`
}

const indiceMaisEconomico = computed(() => {
  let menor = null
  let idx = -1
  datasets.value.forEach((ds, i) => {
    if (!visiveis.value[i]) return
    if (ds.semDados) return
    const final = ds.serie[60]
    if (menor == null || final < menor) {
      menor = final
      idx = i
    }
  })
  return idx
})

function ehMaisEconomico(i) {
  return i === indiceMaisEconomico.value && visiveis.value[i]
}

const legendaGridClass = computed(() => {
  const n = props.modelos.length
  if (n === 2) return 'sm:grid-cols-2'
  return 'sm:grid-cols-2 lg:grid-cols-3'
})

const gradKey = Math.random().toString(36).slice(2, 8)
</script>

<style scoped>
.simulador-tco {
  --slider-track: #2a2a2a;
  --slider-thumb: #8CC63F;
}

.slider-tco {
  -webkit-appearance: none;
  appearance: none;
  width: 100%;
  height: 8px;
  border-radius: 999px;
  outline: none;
  background: linear-gradient(90deg, #8CC63F 0%, #8CC63F var(--pct, 25.5%), #2a2a2a var(--pct, 25.5%), #2a2a2a 100%);
  cursor: pointer;
}

.slider-tco::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: var(--slider-thumb);
  border: 3px solid #0a0a0a;
  box-shadow: 0 0 0 1px #8CC63F;
  cursor: grab;
}
.slider-tco::-webkit-slider-thumb:active {
  cursor: grabbing;
  transform: scale(1.1);
}
.slider-tco::-moz-range-thumb {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: var(--slider-thumb);
  border: 3px solid #0a0a0a;
  box-shadow: 0 0 0 1px #8CC63F;
  cursor: grab;
}

@media print {
  .simulador-tco {
    background: white !important;
    border-color: #e5e7eb !important;
  }
  .simulador-tco * {
    color: #111 !important;
  }
  .simulador-tco svg text {
    fill: #555 !important;
  }
  .simulador-tco .no-print {
    display: none !important;
  }
}
</style>
