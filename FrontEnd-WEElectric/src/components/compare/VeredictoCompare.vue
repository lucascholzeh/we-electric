<template>
  <section
    v-if="vencedor"
    class="bg-gradient-to-br from-primary/10 via-surface to-surface
           rounded-2xl border border-primary/30 p-5 md:p-7
           animate-fade-in veredicto-compare"
    aria-labelledby="veredicto-titulo"
  >
    <div class="flex flex-col lg:flex-row gap-5 lg:gap-6">

      <!-- ── ESQUERDA: Vencedor geral ── -->
      <div class="flex-1 lg:max-w-[40%] flex items-start gap-4">
        <div
          class="shrink-0 w-12 h-12 md:w-14 md:h-14 rounded-xl
                 bg-primary/15 border border-primary/40
                 flex items-center justify-center"
        >
          <svg xmlns="http://www.w3.org/2000/svg" class="w-7 h-7 md:w-8 md:h-8 text-primary" fill="currentColor" viewBox="0 0 24 24">
            <path d="M5 3a1 1 0 0 0-1 1v2a4 4 0 0 0 3 3.87V11a5 5 0 0 0 4 4.9V18H8a1 1 0 1 0 0 2h8a1 1 0 1 0 0-2h-3v-2.1A5 5 0 0 0 17 11V9.87A4 4 0 0 0 20 6V4a1 1 0 0 0-1-1H5zm1 3V5h2v2.83A2 2 0 0 1 6 6zm12 0a2 2 0 0 1-2 1.83V5h2v1z"/>
          </svg>
        </div>
        <div class="min-w-0">
          <p
            id="veredicto-titulo"
            class="font-body text-[10px] md:text-xs uppercase tracking-widest text-primary font-bold mb-1"
          >
            Vencedor geral
          </p>
          <h2
            class="font-heading font-extrabold text-off-white leading-tight veredicto-nome"
          >
            {{ vencedor.modelo.marca }} {{ vencedor.modelo.modelo }}
          </h2>
          <div class="mt-2 flex items-center flex-wrap gap-2">
            <span
              class="inline-flex items-center gap-1 px-2 py-0.5 rounded
                     bg-primary/10 border border-primary/30
                     font-body text-[10px] uppercase tracking-wider text-primary font-bold"
            >
              {{ combustivelLabel(vencedor.modelo) }}
            </span>
            <span class="font-body text-[11px] md:text-xs text-gray-400">
              vence em {{ vencedor.vitorias }} de
              {{ vencedor.totalCategorias }} categoria{{ vencedor.totalCategorias === 1 ? '' : 's' }}
            </span>
          </div>
        </div>
      </div>

      <!-- ── CENTRO: Mini-grid 2x2 de troféus ── -->
      <div
        v-if="trofeus.length"
        class="flex-1 lg:max-w-[35%] grid grid-cols-2 gap-2 md:gap-3
               lg:border-l lg:border-r lg:border-surface3 lg:px-5"
      >
        <div
          v-for="t in trofeus"
          :key="t.categoria.chave"
          class="bg-surface2/60 border border-surface3 rounded-lg p-2.5 md:p-3
                 flex flex-col gap-0.5"
        >
          <p class="font-body text-[9px] md:text-[10px] uppercase tracking-wider text-gray-500 font-bold flex items-center gap-1">
            <IconeCategoria :nome="t.categoria.icone" class="w-3 h-3 text-primary" />
            {{ t.categoria.label }}
          </p>
          <p class="font-heading font-bold text-xs md:text-sm text-off-white truncate">
            {{ t.vencedor.marca }} {{ t.vencedor.modelo }}
          </p>
          <p class="font-body text-[10px] md:text-[11px] text-primary font-semibold">
            {{ t.categoria.formatarDiff(t.diferenca) }}
          </p>
        </div>
      </div>

      <!-- ── DIREITA: Insight comercial ── -->
      <div class="flex-1 lg:max-w-[25%] flex items-center">
        <p class="font-body text-sm md:text-base text-gray-200 leading-relaxed">
          <span v-if="insight">{{ insight }}</span>
          <span v-else class="text-gray-500">
            Compare os modelos lado a lado nas categorias acima.
          </span>
        </p>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, h } from 'vue'
import {
  vencedorGeral,
  todosVencedores,
  insightComercial,
} from '@/utils/compareWinners.js'
import { combustivelLabel } from '@/utils/custos.js'

const props = defineProps({
  modelos: { type: Array, required: true },
})

const vencedor = computed(() => vencedorGeral(props.modelos))
const trofeus = computed(() => {
  // Mostra os 4 mais relevantes para venda: economia, autonomia, potencia, aceleracao
  const ordemPrioridade = ['economia', 'autonomia', 'potencia', 'aceleracao', 'espaco']
  const todos = todosVencedores(props.modelos)
  return ordemPrioridade
    .map((chave) => todos.find((t) => t.categoria.chave === chave))
    .filter(Boolean)
    .slice(0, 4)
})
const insight = computed(() => insightComercial(vencedor.value, props.modelos))

// Ícones SVG inline pequenos para cada categoria
const ICONES = {
  estrada: 'M2 12h20M5 12V7m14 5V7M8 12v5m8-5v5',
  raio: 'M13 2 4 14h7l-1 8 9-12h-7z',
  'raio-cheio': 'M13 2 4 14h7l-1 8 9-12h-7z',
  foguete: 'M5 13l4 4L19 7l-2-2-8 8-2-2-2 2zM4 20h6',
  caixa: 'M3 7l9-4 9 4M3 7v10l9 4 9-4V7M3 7l9 4 9-4M12 11v10',
}
const IconeCategoria = (categoriaProps) =>
  h('svg', {
    xmlns: 'http://www.w3.org/2000/svg',
    fill: 'none',
    viewBox: '0 0 24 24',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    ...categoriaProps,
  }, [h('path', { d: ICONES[categoriaProps.nome] || ICONES.raio })])
IconeCategoria.props = ['nome']
</script>

<style scoped>
.veredicto-nome {
  font-size: clamp(1.25rem, 5vw, 2.25rem);
}

@media print {
  .veredicto-compare {
    background: white !important;
    border-color: #5a9e1a !important;
  }
  .veredicto-compare * {
    color: #111 !important;
  }
  .veredicto-compare .text-primary,
  .veredicto-compare [class*="text-primary"] {
    color: #5a9e1a !important;
  }
}
</style>
