<template>
  <section
    class="simulador-tco bg-surface rounded-2xl border border-surface3 overflow-hidden"
    aria-labelledby="tco-titulo"
  >

    <!-- ── CABEÇALHO ── -->
    <div class="relative px-4 md:px-6 pt-5 pb-4 overflow-hidden">
      <div class="absolute inset-0 bg-gradient-to-br from-primary/[0.07] via-transparent to-transparent pointer-events-none" />
      <div class="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-primary/50 to-transparent" />

      <span class="text-mono-label text-primary/70 mb-2 block">Análise de custos</span>
      <h3
        id="tco-titulo"
        class="font-heading font-extrabold text-xl md:text-2xl text-off-white leading-tight"
      >
        Combustível &amp; Energia
      </h3>
    </div>

    <div class="px-4 md:px-6 pb-5 md:pb-6 space-y-4">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-gray-300">
        <label>Hipótese: combustível (R$/L)<input v-model="precoCombustivel" inputmode="decimal" class="block w-full min-h-[44px] bg-surface2 border border-surface3 rounded-lg px-3" /></label>
        <label>Hipótese: energia (R$/kWh)<input v-model="precoEnergia" inputmode="decimal" class="block w-full min-h-[44px] bg-surface2 border border-surface3 rounded-lg px-3" /></label>
        <label>Percentual elétrico PHEV<input v-model="percentualEletrico" type="number" min="0" max="100" class="block w-full min-h-[44px] bg-surface2 border border-surface3 rounded-lg px-3" /></label>
        <label>Combustível da simulação (flex)<select v-model="combustivelCalculo" class="block w-full min-h-[44px] bg-surface2 border border-surface3 rounded-lg px-3"><option value="">Usar declarado</option><option value="gasoline">Gasolina</option><option value="ethanol">Etanol</option><option value="diesel">Diesel</option></select></label>
      </div>
      <p v-if="!datasetsNoGrafico.length" role="status" class="text-sm text-gray-400">Custo indisponível: faltam consumos compatíveis para este cenário ou os ciclos não são comparáveis.</p>
      <p class="text-xs text-gray-400">Hipóteses de tarifas e de distância constante; projeção apenas de combustível/energia. Compra e retorno do investimento exigem preço vigente. Misto sem combinado: 50% cidade e 50% estrada por distância.</p>

      <!-- ── HERO ECONOMIA ── -->
      <div
        v-if="opcoesBase.length >= 2"
        class="relative rounded-xl border border-primary/20 overflow-hidden no-print"
        style="background: linear-gradient(135deg, rgba(163,230,53,0.11) 0%, rgba(163,230,53,0.02) 60%, transparent 100%);"
      >
        <div class="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-primary/45 to-transparent" />
        <div class="absolute right-0 top-0 bottom-0 w-32 bg-gradient-to-l from-primary/[0.06] to-transparent pointer-events-none" />

        <div class="p-4 md:p-5">
          <!-- Seletor de modelo base — só exibido com 3+ modelos -->
          <template v-if="opcoesBase.length >= 3">
            <p class="text-mono-label text-primary/70 mb-3">Comparar a partir de</p>
            <div
              role="tablist"
              aria-label="Modelo de referência para comparação"
              class="flex gap-2 mb-4 w-full"
            >
              <button
                v-for="opt in opcoesBase"
                :key="opt.indice"
                type="button"
                role="tab"
                :aria-selected="opt.indice === indiceSelecionado"
                class="flex-1 min-w-0 inline-flex items-center justify-center gap-2 px-3 py-2.5 min-h-[44px] rounded-lg
                       font-body text-sm md:text-base font-semibold transition-all duration-150
                       border focus:outline-none focus:ring-2 focus:ring-primary/60"
                :class="opt.indice === indiceSelecionado
                  ? 'bg-surface border-primary/70 text-off-white shadow-[0_0_0_1px_rgba(140,198,63,0.35)]'
                  : 'bg-surface/40 border-surface3 text-gray-400 hover:border-primary/40 hover:text-off-white/90'"
                @click="selecionarBase(opt.indice)"
              >
                <span
                  class="w-2.5 h-2.5 rounded-full shrink-0"
                  :style="{ background: MODELO_CORES[opt.indice % MODELO_CORES.length] }"
                />
                <span class="truncate">
                  {{ opt.modelo.marca }} {{ opt.modelo.modelo }}
                </span>
                <span
                  v-if="opt.ehMaisEconomico"
                  class="font-heading font-bold text-xs text-primary shrink-0"
                  aria-label="Modelo mais econômico"
                >★</span>
              </button>
            </div>
          </template>

          <!-- ┌──────────────────────────────────────────────────────────┐ -->
          <!-- │  BLOCO 1 — QUEM ECONOMIZA (sujeito + valor ancorado)     │ -->
          <!-- └──────────────────────────────────────────────────────────┘ -->
          <div v-if="economiaTotal5Anos != null && datasetSelecionado">
            <!-- Label estrutural: diz exatamente o que esse bloco significa -->
            <p class="text-mono-label text-primary/70 mb-2">
              {{ economiaTotal5Anos >= 0 ? 'Economia em 5 anos' : 'Gasto extra em 5 anos' }}
            </p>

            <!-- Identidade do modelo: nome em destaque + bolinha como ancoragem -->
            <div class="flex items-center gap-2 mb-1 min-w-0">
              <span
                class="w-2.5 h-2.5 rounded-full shrink-0"
                :style="{ background: MODELO_CORES[datasetSelecionado.indice % MODELO_CORES.length] }"
                aria-hidden="true"
              />
              <span
                class="font-heading font-bold text-sm md:text-base text-off-white/90 truncate"
                :title="`${datasetSelecionado.modelo.marca} ${datasetSelecionado.modelo.modelo}`"
              >
                {{ datasetSelecionado.modelo.marca }} {{ datasetSelecionado.modelo.modelo }}
              </span>
            </div>

            <!-- Número grande: ancorado visualmente sob o nome -->
            <p
              class="font-heading font-black text-4xl md:text-5xl leading-none font-mono-feature mb-3"
              :class="economiaTotal5Anos >= 0 ? 'text-primary' : 'text-red-400'"
            >
              {{ formatarMoedaInteira(Math.abs(economiaExibida)) }}
            </p>

            <!-- Decomposição mensal/anual: tabular, monospace -->
            <div
              v-if="economiaMensal != null"
              class="flex items-baseline gap-3 flex-wrap font-mono-feature"
            >
              <div class="flex items-baseline gap-1">
                <span class="font-heading font-bold text-sm md:text-base text-off-white/75 tabular-nums">
                  {{ formatarMoedaInteira(Math.abs(economiaMensal)) }}
                </span>
                <span class="font-body text-xs text-gray-500">/mês</span>
              </div>
              <span class="text-surface3 text-xs select-none" aria-hidden="true">·</span>
              <div v-if="economiaAnual != null" class="flex items-baseline gap-1">
                <span class="font-heading font-bold text-sm md:text-base text-off-white/75 tabular-nums">
                  {{ formatarMoedaInteira(Math.abs(economiaAnual)) }}
                </span>
                <span class="font-body text-xs text-gray-500">/ano</span>
              </div>
            </div>
          </div>

          <!-- Divisor editorial: traço fino, primary suave -->
          <div
            v-if="economiaTotal5Anos != null && referenciaHero"
            class="my-4 h-px bg-gradient-to-r from-primary/30 via-surface-line to-transparent"
            aria-hidden="true"
          />

          <!-- ┌──────────────────────────────────────────────────────────┐ -->
          <!-- │  BLOCO 2 — Custo total dos dois lado a lado              │ -->
          <!-- │  (mostra os custos absolutos para deixar claro que a     │ -->
          <!-- │   economia é apenas a DIFERENÇA entre eles)              │ -->
          <!-- └──────────────────────────────────────────────────────────┘ -->
          <div
            v-if="economiaTotal5Anos != null && referenciaHero && datasetSelecionado"
          >
            <p class="text-mono-label text-gray-500 mb-2.5">
              Custo total de combustível · 5 anos
            </p>
            <div class="grid grid-cols-[1fr_auto_1fr] items-stretch gap-2 md:gap-3">
              <!-- Lado A: modelo base (selecionado) -->
              <div class="bg-surface/50 rounded-lg border border-surface-line p-2.5 md:p-3 min-w-0">
                <div class="flex items-center gap-1.5 mb-1.5 min-w-0">
                  <span
                    class="w-1.5 h-1.5 rounded-full shrink-0"
                    :style="{ background: MODELO_CORES[datasetSelecionado.indice % MODELO_CORES.length] }"
                    aria-hidden="true"
                  />
                  <span
                    class="font-body text-[11px] md:text-xs text-gray-400 truncate"
                    :title="`${datasetSelecionado.modelo.marca} ${datasetSelecionado.modelo.modelo}`"
                  >
                    {{ datasetSelecionado.modelo.marca }} {{ datasetSelecionado.modelo.modelo }}
                  </span>
                </div>
                <p class="font-heading font-bold text-base md:text-lg tabular-nums font-mono-feature text-off-white">
                  {{ formatarMoedaInteira(datasetSelecionado.serie[60]) }}
                </p>
              </div>

              <!-- Separador central com a diferença em destaque -->
              <div class="flex flex-col items-center justify-center px-1">
                <span class="text-mono-label text-gray-500 mb-0.5 leading-none">dif.</span>
                <span
                  class="font-heading font-black text-sm md:text-base tabular-nums font-mono-feature leading-none"
                  :class="economiaTotal5Anos >= 0 ? 'text-primary' : 'text-red-400'"
                  :title="`Diferença entre os dois modelos em 5 anos`"
                >
                  {{ economiaTotal5Anos >= 0 ? '−' : '+' }}{{ formatarMoedaInteira(Math.abs(economiaTotal5Anos)) }}
                </span>
              </div>

              <!-- Lado B: modelo de referência (oponente) -->
              <div class="bg-surface/50 rounded-lg border border-surface-line p-2.5 md:p-3 min-w-0 text-right">
                <div class="flex items-center justify-end gap-1.5 mb-1.5 min-w-0">
                  <span
                    class="font-body text-[11px] md:text-xs text-gray-400 truncate"
                    :title="`${referenciaHero.modelo.marca} ${referenciaHero.modelo.modelo}`"
                  >
                    {{ referenciaHero.modelo.marca }} {{ referenciaHero.modelo.modelo }}
                  </span>
                  <span
                    class="w-1.5 h-1.5 rounded-full shrink-0"
                    :style="{ background: MODELO_CORES[referenciaHero.indice % MODELO_CORES.length] }"
                    aria-hidden="true"
                  />
                </div>
                <p class="font-heading font-bold text-base md:text-lg tabular-nums font-mono-feature text-off-white">
                  {{ formatarMoedaInteira(referenciaHero.custo5Anos) }}
                </p>
              </div>
            </div>
          </div>

          <!-- ┌──────────────────────────────────────────────────────────┐ -->
          <!-- │  BLOCO 3 (só 3+ modelos) — Demais comparativos           │ -->
          <!-- └──────────────────────────────────────────────────────────┘ -->
          <div
            v-if="comparacoes.length >= 2 && datasetSelecionado"
            class="mt-4 pt-4 border-t border-surface-line"
          >
            <p class="text-mono-label text-gray-500 mb-3">Demais comparativos · 5 anos</p>
            <ul class="space-y-2.5">
              <li
                v-for="item in comparacoes"
                :key="item.indice"
                class="flex items-center justify-between gap-3 min-w-0"
              >
                <!-- Nome do outro modelo, com cor ancorada -->
                <div class="flex items-center gap-2 min-w-0">
                  <span
                    class="w-1.5 h-1.5 rounded-full shrink-0"
                    :style="{ background: MODELO_CORES[item.indice % MODELO_CORES.length] }"
                    aria-hidden="true"
                  />
                  <span
                    class="font-body text-sm font-semibold text-off-white/80 truncate"
                    :title="`${item.modelo.marca} ${item.modelo.modelo}`"
                  >
                    {{ item.modelo.marca }} {{ item.modelo.modelo }}
                  </span>
                </div>
                <!-- Custo + diferença vs base, lado direito -->
                <div class="flex items-baseline gap-2 shrink-0 font-mono-feature">
                  <span class="font-body text-xs text-gray-500 tabular-nums">
                    {{ formatarMoedaInteira(item.custo5Anos) }}
                  </span>
                  <!-- economia5Anos = custo(item) - custo(base).
                       Positivo: item custa MAIS que base ⇒ outro é pior. -->
                  <span
                    v-if="item.economia5Anos > 0"
                    class="font-heading font-bold text-xs text-red-400 tabular-nums"
                    :title="`${item.modelo.marca} ${item.modelo.modelo} custa ${formatarMoedaInteira(item.economia5Anos)} a mais que ${datasetSelecionado.modelo.marca} ${datasetSelecionado.modelo.modelo}`"
                  >
                    +{{ formatarMoedaInteira(item.economia5Anos) }}
                  </span>
                  <span
                    v-else-if="item.economia5Anos < 0"
                    class="font-heading font-bold text-xs text-primary tabular-nums"
                    :title="`${item.modelo.marca} ${item.modelo.modelo} custa ${formatarMoedaInteira(Math.abs(item.economia5Anos))} a menos que ${datasetSelecionado.modelo.marca} ${datasetSelecionado.modelo.modelo}`"
                  >
                    −{{ formatarMoedaInteira(Math.abs(item.economia5Anos)) }}
                  </span>
                  <span v-else class="font-body text-xs text-gray-500">—</span>
                </div>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <!-- ── CONTROLES ── -->
      <div class="bg-surface2/40 rounded-xl border border-surface3 p-4 no-print">

        <div class="mb-4">
          <div class="flex items-end justify-between mb-2 gap-2 flex-wrap">
            <label
              for="tco-km"
              class="text-mono-label text-gray-400"
            >
              Quilometragem mensal
            </label>
            <div class="flex items-baseline gap-1">
              <span class="font-heading font-extrabold text-2xl md:text-3xl text-primary font-mono-feature">
                {{ kmMensal.toLocaleString('pt-BR') }}
              </span>
              <span class="font-body text-sm text-gray-400">km/mês</span>
            </div>
          </div>
          <p class="font-body text-xs italic text-gray-500 leading-snug mb-3">
            Ajuste o slider para simular a rotina do cliente.
          </p>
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
          <div class="flex justify-between mt-1.5">
            <span class="font-body text-xs text-gray-500">300 km</span>
            <span class="font-body text-xs text-gray-500">5.000 km</span>
          </div>
          
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <p class="text-mono-label text-gray-400 mb-2">Energia (elétricos)</p>
            <div class="inline-flex bg-surface rounded-lg border border-surface3 p-0.5 w-full">
              <button
                type="button"
                class="flex-1 px-3 py-1.5 rounded-md text-sm font-body font-semibold transition-colors duration-150 min-h-[40px]"
                :class="varianteEnergia === 'residencial' ? 'bg-primary text-dark' : 'text-gray-400 hover:text-off-white'"
                @click="varianteEnergia = 'residencial'"
              >Residencial</button>
              <button
                type="button"
                class="flex-1 px-3 py-1.5 rounded-md text-sm font-body font-semibold transition-colors duration-150 min-h-[40px]"
                :class="varianteEnergia === 'posto' ? 'bg-primary text-dark' : 'text-gray-400 hover:text-off-white'"
                @click="varianteEnergia = 'posto'"
              >Posto recarga</button>
            </div>
          </div>

          <div>
            <p class="text-mono-label text-gray-400 mb-2">Cenário de uso</p>
            <div class="inline-flex bg-surface rounded-lg border border-surface3 p-0.5 w-full">
              <button
                v-for="opt in cenarioOpts"
                :key="opt.value"
                type="button"
                class="flex-1 px-2 py-1.5 rounded-md text-sm font-body font-semibold transition-colors duration-150 min-h-[40px]"
                :class="cenario === opt.value ? 'bg-primary text-dark' : 'text-gray-400 hover:text-off-white'"
                @click="cenario = opt.value"
              >{{ opt.label }}</button>
            </div>
          </div>
        </div>
      </div>

      <!-- ── GRÁFICO 4 GRUPOS ── -->
      <div class="bg-surface2/30 rounded-xl border border-surface3 p-4 md:p-5 no-print-break">
        <p class="text-mono-label text-gray-400 mb-4 md:mb-5">
          Gasto acumulado · combustível / energia
        </p>

        <div v-if="datasetsNoGrafico.length >= 1" class="grid grid-cols-4 gap-1 md:gap-3">
          <div
            v-for="grupo in grupos"
            :key="grupo.chave"
            class="flex flex-col"
          >
            <!-- Área das barras -->
            <div
              class="relative flex items-end justify-center gap-1 md:gap-1.5"
              :style="{ height: CHART_H + 'px' }"
            >
              <!-- Linhas de grade horizontais sutis -->
              <div class="absolute inset-0 flex flex-col justify-between pointer-events-none">
                <div v-for="n in 4" :key="n" class="border-t border-surface3/25 w-full" />
                <div />
              </div>

              <!-- Barra por modelo -->
              <div
                v-for="m in grupo.modelos"
                :key="m.indice"
                class="flex flex-col items-center justify-end h-full"
                style="width: 40%"
              >
                <!-- Valor acima da barra -->
                <span
                  class="font-heading font-bold tabular-nums leading-none mb-1 block text-center"
                  :style="{
                    color: m.valor != null ? MODELO_CORES[m.indice % MODELO_CORES.length] : '#4b5563',
                    fontSize: valorFontSize(grupo.chave),
                  }"
                >{{ m.valor != null ? abrevMoeda(m.valor) : '—' }}</span>

                <!-- Barra -->
                <div
                  class="w-full rounded-t-[3px] md:rounded-t-[4px]"
                  :style="{
                    height: m.barHeightPx + 'px',
                    background: m.valor != null
                      ? `linear-gradient(180deg, ${MODELO_CORES[m.indice % MODELO_CORES.length]}bb 0%, ${MODELO_CORES[m.indice % MODELO_CORES.length]} 100%)`
                      : 'transparent',
                    transition: 'height 0.65s cubic-bezier(0.25, 1, 0.5, 1)',
                  }"
                />
              </div>
            </div>

            <!-- Linha de base -->
            <div class="border-t border-surface3/60" />

            <!-- Label do grupo -->
            <div class="pt-2.5 text-center">
              <span class="font-body font-semibold uppercase tracking-wide text-gray-400 text-xs md:text-sm">
                {{ grupo.label }}
              </span>
            </div>
          </div>
        </div>

        <!-- Estado sem dados -->
        <div v-else class="py-8 text-center">
          <p class="font-body text-sm text-gray-500">Sem dados de consumo para calcular.</p>
        </div>

        <!-- Legenda -->
        <div
          v-if="datasetsNoGrafico.length"
          class="mt-4 md:mt-5 pt-4 border-t border-surface3/40
                 flex items-center justify-center gap-3 md:gap-5 flex-wrap"
        >
          <div
            v-for="ds in datasetsNoGrafico"
            :key="ds.indice"
            class="flex items-center gap-2 min-w-0"
          >
            <span
              class="w-2.5 h-2.5 rounded-full shrink-0"
              :style="{ background: MODELO_CORES[ds.indice % MODELO_CORES.length] }"
            />
            <span class="font-body text-sm text-gray-300 truncate">
              {{ ds.modelo.marca }} {{ ds.modelo.modelo }}
            </span>
            <span class="font-body text-sm text-gray-500 shrink-0">
              · {{ combustivelLabel(ds.modelo) }}
            </span>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import {
  custoMensal,
  combustivelExibido,
  ehHEV,
  MODELO_CORES,
  combustivelLabel,
} from '@/utils/custos.js'
import { operatingCost } from '@/utils/catalogoDomain.js'

const props = defineProps({
  modelos: { type: Array, required: true },
})

// ── Controles ──
const kmMensal = ref(1500)
const varianteEnergia = ref('residencial')
const cenario = ref('misto')
const precoCombustivel = ref('6.50'), precoEnergia = ref('0.85'), percentualEletrico = ref(''), combustivelCalculo = ref('')
watch(varianteEnergia, (value) => { precoEnergia.value = value === 'posto' ? '2.20' : '0.85' })

const cenarioOpts = [
  { value: 'cidade', label: 'Cidade' },
  { value: 'estrada', label: 'Estrada' },
  { value: 'misto', label: 'Misto' },
]

const sliderPct = computed(() => ((kmMensal.value - 300) / (5000 - 300)) * 100)

// ── Dados de consumo ──
function temConsumo(modelo) {
  const s = modelo?.specs || {}
  return [s.consumo_cidade, s.consumo_estrada, s.consumo_cidade_eletrico, s.consumo_estrada_eletrico]
    .some((v) => Number(v) > 0)
}

function calcularSerie(modelo) {
  if (modelo.catalogo) {
    const cost = operatingCost(modelo, { km: kmMensal.value, scenario: cenario.value,
      fuelPrice: Number(precoCombustivel.value.replace(',', '.')), energyPrice: Number(precoEnergia.value.replace(',', '.')),
      electricShare: percentualEletrico.value, fuel: combustivelCalculo.value || undefined })
    const serie = Array.from({ length: 61 }, (_, mes) => cost.value == null ? null : cost.value * mes)
    return { serie, custoMes: cost.value, fallback: false, semDados: cost.value == null, cycle: cost.cycle }
  }
  const semRecarga = modelo?.combustivel === 'combustao' || ehHEV(modelo)
  let cm = null
  let fallback = false

  if (semRecarga) {
    cm = custoMensal(modelo, 'gasolina', kmMensal.value, cenario.value)
  } else {
    cm = custoMensal(modelo, varianteEnergia.value, kmMensal.value, cenario.value)
    if (cm == null && combustivelExibido(modelo) === 'hibrido') {
      cm = custoMensal(modelo, 'gasolina', kmMensal.value, cenario.value)
      fallback = true
    }
  }

  const custoMes = cm ?? 0
  const serie = Array.from({ length: 61 }, (_, mes) => custoMes * mes)
  return { serie, custoMes, fallback, semDados: cm == null }
}

const datasets = computed(() =>
  props.modelos.map((m, i) => {
    const { serie, custoMes, fallback, semDados, cycle } = calcularSerie(m)
    return { modelo: m, indice: i, cor: MODELO_CORES[i % MODELO_CORES.length], serie, custoMes, fallback, semDados, cycle }
  }),
)

const datasetsNoGrafico = computed(() => {
  const valid = datasets.value.filter((d) => !d.semDados)
  return valid.every((d) => !d.modelo.catalogo || d.cycle === valid[0]?.cycle) ? valid : []
})

// ── Hero economia (pivotado pelo modelo selecionado) ──
// O usuário escolhe o modelo BASE; todos os outros são comparados contra ele.
// Auto-seleciona o mais econômico sempre que mudam os modelos/parâmetros.
const indiceSelecionado = ref(null)
const selecaoManual = ref(false)

const indiceMaisEconomico = computed(() => {
  const ds = datasetsNoGrafico.value
  if (!ds.length) return -1
  return ds.reduce((a, b) => (a.serie[60] < b.serie[60] ? a : b)).indice
})

// Mantém a seleção sincronizada: quando recalcula, se o usuário não escolheu
// manualmente ou se o selecionado saiu da lista, volta para o mais econômico.
watch(
  [indiceMaisEconomico, datasetsNoGrafico],
  ([maisEcon, ds]) => {
    const indicesValidos = ds.map((d) => d.indice)
    if (!selecaoManual.value || !indicesValidos.includes(indiceSelecionado.value)) {
      indiceSelecionado.value = maisEcon >= 0 ? maisEcon : null
      selecaoManual.value = false
    }
  },
  { immediate: true },
)

function selecionarBase(indice) {
  indiceSelecionado.value = indice
  selecaoManual.value = true
}

const opcoesBase = computed(() =>
  datasetsNoGrafico.value.map((d) => ({
    indice: d.indice,
    modelo: d.modelo,
    ehMaisEconomico: d.indice === indiceMaisEconomico.value,
  })),
)

const datasetSelecionado = computed(() =>
  datasetsNoGrafico.value.find((d) => d.indice === indiceSelecionado.value) || null,
)

// Comparações: cada outro modelo vs o selecionado.
// economia > 0 → o outro custa MAIS (selecionado economiza).
// economia < 0 → o outro custa MENOS (selecionado gasta mais).
const comparacoes = computed(() => {
  const base = datasetSelecionado.value
  if (!base) return []
  return datasetsNoGrafico.value
    .filter((d) => d.indice !== base.indice)
    .map((d) => ({
      indice: d.indice,
      modelo: d.modelo,
      custo5Anos: d.serie[60],
      custoMes: d.custoMes,
      economia5Anos: d.serie[60] - base.serie[60],
      economiaMes: d.custoMes - base.custoMes,
    }))
})

// Hero: economia máxima do selecionado vs o mais caro dos demais.
// Quando o selecionado já é o mais caro, vira "gasto extra" (valor negativo).
// referenciaHero = o "outro" modelo que aparece como contraponto no hero (o mais caro dos demais).
const referenciaHero = computed(() => {
  const cmps = comparacoes.value
  if (!cmps.length) return null
  return cmps.reduce((a, b) => (a.economia5Anos > b.economia5Anos ? a : b))
})

const economiaTotal5Anos = computed(() => {
  const ref = referenciaHero.value
  if (!ref || ref.economia5Anos === 0) return null
  return ref.economia5Anos
})

const economiaMensal = computed(() => {
  const ref = referenciaHero.value
  if (!ref || ref.economiaMes === 0) return null
  return ref.economiaMes
})

const economiaAnual = computed(() => (economiaMensal.value ? economiaMensal.value * 12 : null))

// Animação de contagem no número principal
const economiaExibida = ref(0)
let animRaf = null

watch(
  economiaTotal5Anos,
  (nova) => {
    if (nova == null) { economiaExibida.value = 0; return }
    const inicio = economiaExibida.value
    const fim = nova
    if (inicio === fim) return
    const dur = 600
    const t0 = performance.now()
    cancelAnimationFrame(animRaf)
    function tick(now) {
      const progress = Math.min((now - t0) / dur, 1)
      const ease = 1 - Math.pow(1 - progress, 3)
      economiaExibida.value = Math.round(inicio + (fim - inicio) * ease)
      if (progress < 1) animRaf = requestAnimationFrame(tick)
    }
    animRaf = requestAnimationFrame(tick)
  },
  { immediate: true },
)

onBeforeUnmount(() => cancelAnimationFrame(animRaf))

// ── Gráfico 4 grupos ──
const CHART_H = 180
const BAR_AREA_H = CHART_H - 36 // espaço para o label de valor acima da barra

const HORIZONTES = [
  { chave: 'mes',   label: 'Por mês', mult: 1  },
  { chave: '1ano',  label: '1 ano',   mult: 12 },
  { chave: '3anos', label: '3 anos',  mult: 36 },
  { chave: '5anos', label: '5 anos',  mult: 60 },
]

const KM_MAX = 5000

const grupos = computed(() => {
  const ds = datasetsNoGrafico.value

  // Custo/mês teórico no slider máximo (5000 km), por modelo — define o teto fixo do gráfico.
  // Como custoMensal escala linear com km, basta a razão KM_MAX / kmAtual.
  const fatorTeto = kmMensal.value > 0 ? KM_MAX / kmMensal.value : 1
  const custosMesMax = ds.map((d) => (d.semDados ? 0 : d.custoMes * fatorTeto))
  const maiorCustoMesMax = Math.max(1, ...custosMesMax)

  return HORIZONTES.map((h) => {
    // Escala fixa por grupo: maior custo possível naquele horizonte com km=5000.
    const maxGrupo = maiorCustoMesMax * h.mult
    return {
      ...h,
      modelos: ds.map((d) => {
        const valor = d.semDados ? null : d.custoMes * h.mult
        return {
          indice: d.indice,
          valor,
          barHeightPx: valor != null ? Math.max(4, (valor / maxGrupo) * BAR_AREA_H) : 0,
        }
      }),
    }
  })
})

function valorFontSize(chave) {
  return chave === '5anos' ? '11px' : '12px'
}

function formatarMoedaInteira(valor) {
  if (!Number.isFinite(valor) || valor === 0) return 'R$ 0'
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(valor)
}

function abrevMoeda(v) {
  if (v == null || !Number.isFinite(v)) return '—'
  if (v >= 1_000_000) return `R$${(v / 1_000_000).toFixed(1)}M`
  if (v >= 10000) return `R$${(v / 1000).toFixed(0)}k`
  if (v >= 1000) return `R$${(v / 1000).toFixed(1)}k`
  return `R$${Math.round(v)}`
}
</script>

<style scoped>
.simulador-tco {
  --slider-track: #323A29;
  --slider-thumb: #A3E635;
}

.slider-tco {
  -webkit-appearance: none;
  appearance: none;
  width: 100%;
  height: 8px;
  border-radius: 999px;
  outline: none;
  background: linear-gradient(90deg, #A3E635 0%, #A3E635 var(--pct, 25.5%), #323A29 var(--pct, 25.5%), #323A29 100%);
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
  box-shadow: 0 0 0 1px #A3E635;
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
  box-shadow: 0 0 0 1px #A3E635;
  cursor: grab;
}

@media print {
  .simulador-tco {
    background: white !important;
    border-color: #e5e7eb !important;
  }
  .simulador-tco * { color: #111 !important; }
  .no-print { display: none !important; }
}
</style>
