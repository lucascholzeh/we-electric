<template>
  <section
    class="bg-surface rounded-2xl border border-surface3 p-4 md:p-6 vantagens-destaque"
    aria-labelledby="vantagens-titulo"
  >
    <header class="mb-4 pl-3 border-l-2 border-primary/60">
      <h3
        id="vantagens-titulo"
        class="font-heading font-bold text-base md:text-lg text-off-white"
      >
        Vantagens em destaque
      </h3>
      <p class="font-body text-[11px] md:text-xs text-gray-500 mt-0.5">
        O que cada modelo entrega de melhor que o concorrente.
      </p>
    </header>

    <div
      class="grid grid-cols-1 gap-3 md:gap-4"
      :class="gridClass"
    >
      <article
        v-for="(card, idx) in cards"
        :key="card.modelo.id"
        class="bg-surface2/50 rounded-xl p-4 md:p-5
               flex flex-col gap-3 transition-colors duration-200"
        :class="card.ehVencedorGeral
          ? 'border border-primary/40 border-l-[3px] border-l-primary'
          : 'border border-surface3'"
      >
        <!-- Header editorial: monograma + nome + chip -->
        <div class="flex items-center gap-4">
          <!-- Monograma tipográfico no lugar da foto -->
          <div
            class="shrink-0 w-14 h-14 md:w-16 md:h-16 rounded-lg border
                   grid place-items-center font-heading font-extrabold text-2xl md:text-3xl tracking-[-0.05em] leading-none"
            :style="{
              background: card.cor + '1a',
              borderColor: card.cor + '55',
              color: card.cor,
            }"
          >
            {{ monograma(card.modelo) }}
          </div>
          <div class="min-w-0 flex-1">
            <p
              class="font-mono text-[10px] uppercase tracking-[0.2em] mb-0.5"
              :style="{ color: card.cor }"
            >
              {{ combustivelLabel(card.modelo) }}
            </p>
            <h4 class="font-heading font-bold text-base md:text-lg text-off-white leading-tight truncate">
              {{ card.modelo.marca }}
              <span class="text-gray-400 font-medium"> {{ card.modelo.modelo }}</span>
            </h4>
            <p
              v-if="card.ehVencedorGeral"
              class="font-mono text-[10px] uppercase tracking-[0.2em] text-primary font-bold mt-1.5"
            >
              ◆ Vencedor geral
            </p>
          </div>
        </div>

        <!-- Lista de vantagens -->
        <ul v-if="card.vantagens.length" class="flex flex-col gap-2 mt-1">
          <li
            v-for="v in card.vantagens"
            :key="v.categoria.chave"
            class="flex items-start gap-2.5"
          >
            <span
              class="shrink-0 mt-0.5 w-6 h-6 rounded-md flex items-center justify-center"
              :style="{ background: card.cor + '1a' }"
            >
              <IconeCategoria
                :nome="v.categoria.icone"
                class="w-3.5 h-3.5"
                :style="{ color: card.cor }"
              />
            </span>
            <p class="font-body text-[12px] md:text-[13px] text-gray-200 leading-snug">
              <strong class="text-off-white">
                {{ v.categoria.formatarDiff(v.diferenca) }}
              </strong>
              <span class="text-gray-500">
                vs {{ v.segundoColocado.marca }} {{ v.segundoColocado.modelo }}
              </span>
            </p>
          </li>
        </ul>

        <p
          v-else
          class="font-body text-xs text-gray-500 italic mt-1 leading-relaxed"
        >
          Equilibrado nas categorias comparadas — nenhum diferencial absoluto frente
          aos outros modelos selecionados.
        </p>
      </article>
    </div>
  </section>
</template>

<script setup>
import { computed, h } from 'vue'
import { categoriasVencidas, vencedorGeral } from '@/utils/compareWinners.js'
import { combustivelLabel, MODELO_CORES } from '@/utils/custos.js'

const props = defineProps({
  modelos: { type: Array, required: true },
})

const indiceVencedorGeral = computed(() => {
  const v = vencedorGeral(props.modelos)
  return v ? v.indice : -1
})

const cards = computed(() =>
  props.modelos.map((m, i) => ({
    modelo: m,
    indice: i,
    cor: MODELO_CORES[i % MODELO_CORES.length],
    ehVencedorGeral: i === indiceVencedorGeral.value,
    vantagens: categoriasVencidas(i, props.modelos),
  })),
)

const gridClass = computed(() => {
  const n = props.modelos.length
  if (n === 2) return 'md:grid-cols-2'
  return 'md:grid-cols-2 lg:grid-cols-3'
})

function monograma(modelo) {
  const marca = (modelo?.marca || '').trim()
  if (!marca) return '··'
  const partes = marca.split(/\s+/).filter(Boolean)
  if (partes.length >= 2) {
    return (partes[0][0] + partes[1][0]).toUpperCase()
  }
  return marca.slice(0, 2).toUpperCase()
}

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
@media print {
  .vantagens-destaque {
    background: white !important;
    border-color: #e5e7eb !important;
  }
  .vantagens-destaque * {
    color: #111 !important;
  }
}
</style>
