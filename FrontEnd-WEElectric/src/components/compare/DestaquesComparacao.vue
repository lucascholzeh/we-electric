<template>
  <section
    class="bg-surface rounded-2xl border border-surface3 p-4 md:p-6"
    aria-labelledby="destaques-titulo"
  >
    <header class="mb-5 pl-3 border-l-2 border-primary/60">
      <h3
        id="destaques-titulo"
        class="font-heading font-bold text-lg md:text-xl text-off-white"
      >
        Destaques por categoria
      </h3>
      <p class="font-body text-sm md:text-base text-gray-400 mt-1 leading-relaxed">
        Onde cada modelo se destaca — dados comparados diretamente por métrica.
      </p>
    </header>

    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
      <article
        v-for="cat in categoriasVisiveis"
        :key="cat.chave"
        class="group bg-surface2/50 rounded-xl border border-surface3/70 p-4
               hover:border-primary/25 transition-colors duration-200"
      >
        <!-- Metric header -->
        <div class="flex items-center gap-2.5 mb-4">
          <span
            class="w-8 h-8 rounded-lg bg-primary/10 border border-primary/15
                   flex items-center justify-center shrink-0"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              class="w-4 h-4 text-primary"
              :fill="cat.icone === 'raio-cheio' ? 'currentColor' : 'none'"
              viewBox="0 0 24 24"
              stroke="currentColor"
              stroke-width="2"
            >
              <path stroke-linecap="round" stroke-linejoin="round" :d="ICONES[cat.icone]" />
            </svg>
          </span>
          <span class="font-heading font-semibold text-sm text-off-white tracking-tight">
            {{ cat.label }}
          </span>
        </div>

        <!-- Model rows -->
        <div class="space-y-3.5">
          <div v-for="(modelo, i) in modelos" :key="modelo.id ?? i">
            <div class="flex items-center justify-between gap-2 mb-1.5">
              <span
                class="font-body text-sm text-gray-300 truncate min-w-0 max-w-[58%]"
                :title="`${modelo.marca} ${modelo.modelo}`"
              >
                {{ modelo.marca }} {{ modelo.modelo }}
              </span>
              <span
                class="font-mono-feature font-bold text-sm shrink-0"
                :style="{ color: cat.getter(modelo) != null ? MODELO_CORES[i % MODELO_CORES.length] : '#4b5563' }"
              >
                {{ valorFormatado(cat, modelo) }}
              </span>
            </div>
            <div class="h-2 bg-surface3/50 rounded-full overflow-hidden">
              <div
                class="h-full rounded-full"
                :style="{
                  width: porcentagem(cat, i) + '%',
                  background: cat.getter(modelo) != null
                    ? `linear-gradient(90deg, ${MODELO_CORES[i % MODELO_CORES.length]}55, ${MODELO_CORES[i % MODELO_CORES.length]})`
                    : 'transparent',
                  transition: 'width 0.65s cubic-bezier(0.25, 1, 0.5, 1)',
                }"
              />
            </div>
          </div>
        </div>

        <!-- Difference annotation -->
        <div
          v-if="diferencaTexto(cat)"
          class="mt-4 pt-3 border-t border-surface3/40"
        >
          <p class="font-body text-xs text-gray-500 italic leading-relaxed">
            {{ diferencaTexto(cat) }}
          </p>
        </div>
      </article>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { MODELO_CORES } from '@/utils/custos.js'
import { CATEGORIAS, categoriaComparavel } from '@/utils/compareWinners.js'

const props = defineProps({
  modelos: { type: Array, required: true },
})

const ICONES = {
  estrada:
    'M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7',
  raio: 'M13 10V3L4 14h7v7l9-11h-7z',
  'raio-cheio': 'M13 10V3L4 14h7v7l9-11h-7z',
  foguete:
    'M15.59 14.37a6 6 0 01-5.84 7.38v-4.82m5.84-2.56a14.98 14.98 0 006.16-12.12A14.98 14.98 0 009.631 8.41m5.96 5.96a14.926 14.926 0 01-5.841 2.58m-.119-8.54a6 6 0 00-7.381 5.84h4.82m2.56-5.84a14.98 14.98 0 00-2.58 5.84m2.699 2.7c-.103.021-.207.041-.311.06a15.09 15.09 0 01-2.448-2.448 14.9 14.9 0 01.06-.312m-2.24 2.39a4.493 4.493 0 00-1.757 4.306 4.493 4.493 0 004.306-1.758M16.5 9a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0z',
  caixa: 'M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4',
}

// Only render categories where at least one model has data
const categoriasVisiveis = computed(() =>
  CATEGORIAS.filter((cat) => categoriaComparavel(props.modelos, cat)),
)

function valorFormatado(cat, modelo) {
  const val = cat.getter(modelo)
  return val != null ? cat.formatarValor(val) : '—'
}

// "Goodness" scale: longer bar = better performance in this category.
// For lower-is-better metrics (cost, acceleration): inverted so best model = 100%.
// For higher-is-better metrics: proportional to max value.
function porcentagem(cat, idx) {
  const val = cat.getter(props.modelos[idx])
  if (val == null) return 0

  const todos = props.modelos.map((m) => cat.getter(m)).filter((v) => v != null)
  if (!todos.length) return 0

  const maxVal = Math.max(...todos)
  const minVal = Math.min(...todos)

  if (todos.length === 1 || maxVal === minVal) return 100

  return cat.menorMelhor
    ? Math.max(4, (minVal / val) * 100)
    : Math.max(4, (val / maxVal) * 100)
}

function diferencaTexto(cat) {
  const comDados = props.modelos.map((m) => cat.getter(m)).filter((v) => v != null)
  if (comDados.length < 2) return null

  const melhor = cat.menorMelhor ? Math.min(...comDados) : Math.max(...comDados)
  const pior = cat.menorMelhor ? Math.max(...comDados) : Math.min(...comDados)
  const diff = Math.abs(melhor - pior)

  if (diff === 0) return 'Valores equivalentes nesta categoria'
  return `Diferença de ${cat.formatarDiff(diff)}`
}
</script>
