<template>
  <DefaultLayout>
    <section
      class="relative min-h-[calc(100vh-80px)] md:min-h-[calc(100vh-96px)]
             bg-dark px-4 md:px-10 py-10 md:py-16 overflow-hidden"
    >
      <!-- Background mesh sutil -->
      <div class="absolute inset-0 bg-mesh-primary opacity-30 pointer-events-none" aria-hidden="true" />
      <div
        class="absolute inset-0 opacity-30 pointer-events-none"
        aria-hidden="true"
        style="background-image:
          linear-gradient(rgba(247,244,236,0.035) 1px, transparent 1px),
          linear-gradient(90deg, rgba(247,244,236,0.035) 1px, transparent 1px);
          background-size: 64px 64px;
          mask-image: radial-gradient(ellipse 80% 50% at 50% 0%, black 30%, transparent 80%);
          -webkit-mask-image: radial-gradient(ellipse 80% 50% at 50% 0%, black 30%, transparent 80%);"
      />

      <header class="relative max-w-6xl mx-auto mb-10 md:mb-14 text-center">
        <div class="flex items-center justify-center gap-2.5 mb-5">
          <span class="block w-8 h-px bg-primary" />
          <span class="text-mono-label text-primary">Compare · Análise lado a lado</span>
          <span class="block w-8 h-px bg-primary" />
        </div>
        <h1
          class="font-heading font-extrabold text-off-white leading-[1] tracking-[-0.035em] mb-4"
          style="font-size: clamp(1.85rem, 6.5vw, 4.5rem); overflow-wrap: break-word;"
        >
          Compare
          <span class="text-primary">modelos</span>
          lado a lado.
        </h1>
        <p class="font-body text-gray-400 text-base md:text-lg max-w-2xl mx-auto leading-relaxed">
          Coloque até 3 modelos em paralelo e veja consumo, custos e performance —
          com gráficos, simulador de custo total e vantagens em destaque.
        </p>
      </header>

      <p
        v-if="store.erroGeral"
        class="max-w-2xl mx-auto mb-4 font-body text-sm text-red-400 text-center"
      >
        {{ store.erroGeral }}
      </p>

      <div class="relative max-w-6xl mx-auto">
        <CatalogoFiltros :model-value="store.filtrosCatalogo" @update:model-value="store.atualizarCatalogo" />
        <div
          class="grid grid-cols-1 gap-3
                 md:flex md:gap-6 md:items-stretch"
        >
          <ColunaComparacao
            v-for="(coluna, idx) in colunasVisiveis"
            :key="idx"
            :indice="idx"
            :coluna="coluna"
            :marcas="store.marcas"
            :modelo-detalhe="store.detalheSelecionado(idx)"
            :pode-remover="idx >= 2"
            :mostrar-detalhes="store.comparacaoAtiva"
            class="md:flex-1 md:min-w-0"
            :class="{ 'hidden md:flex': idx >= 2 && !isDesktop }"
            @atualizar-filtro="(p) => store.atualizarFiltro(idx, p)"
            @selecionar-modelo="(id) => store.selecionarModelo(idx, id)"
            @selecionar-combustao="(v) => store.selecionarCombustaoColuna(idx, v)"
            @remover="store.removerColuna(idx)"
          />

        </div>

        <div
          v-if="store.comparacaoAtiva && modelosComparados.length === store.colunas.length"
          class="mt-8 space-y-6"
        >
          <SimuladorTCO :modelos="modelosComparados" />
          <DestaquesComparacao :modelos="modelosComparados" />

          <details class="bg-surface rounded-2xl border border-surface3 group">
            <summary
              class="flex items-center justify-between gap-3 cursor-pointer
                     px-4 md:px-6 py-4 list-none min-h-[56px]
                     focus:outline-none focus:ring-2 focus:ring-primary rounded-2xl"
            >
              <div class="flex items-center gap-3 min-w-0">
                <span
                  class="shrink-0 w-8 h-8 rounded-lg bg-surface2 border border-surface3
                         flex items-center justify-center"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M3 10h18M3 14h18M3 18h18M3 6h18" />
                  </svg>
                </span>
                <div class="min-w-0">
                  <p class="font-heading font-bold text-base md:text-lg text-off-white">
                    Tabela detalhada
                  </p>
                  <p class="font-body text-sm md:text-base text-gray-400 mt-0.5 leading-relaxed">
                    Consumo, custos por cenário e performance — todos os números.
                  </p>
                </div>
              </div>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                class="w-4 h-4 text-gray-400 transition-transform duration-200 group-open:rotate-180 shrink-0"
                fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"
              >
                <path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7" />
              </svg>
            </summary>
            <div class="px-4 md:px-6 pb-5 pt-1 space-y-5">
              <section
                class="bg-surface rounded-2xl border border-surface3 p-4 md:p-6"
              >
                <header class="mb-4 pl-3 border-l-2 border-primary/60">
                  <h4 class="font-heading font-bold text-lg md:text-xl text-off-white">
                    Especificações por modelo
                  </h4>
                  <p class="font-body text-sm md:text-base text-gray-400 mt-1 leading-relaxed">
                    Ficha completa de cada modelo lado a lado.
                  </p>
                </header>
                <div class="grid grid-cols-1 gap-4" :class="gridSpecsClass">
                  <div
                    v-for="m in modelosComparados"
                    :key="m.id"
                    class="bg-surface2/40 rounded-xl border border-surface3 p-3 md:p-4"
                  >
                    <h5 class="font-heading font-bold text-base md:text-lg text-off-white mb-2 truncate">
                      {{ m.marca }} {{ m.modelo }}
                    </h5>
                    <EspecificacoesLista :modelo="m" />
                  </div>
                </div>
              </section>

              <ComparacaoCustos :modelos="modelosComparados" />
            </div>
          </details>
        </div>

        <div class="flex justify-center gap-4 mt-6 flex-wrap">
          <button
            v-if="!store.comparacaoAtiva && store.colunas.length < 3"
            type="button"
            class="hidden md:inline-flex min-h-[44px] items-center gap-2 px-6 rounded-lg
                   border-2 border-dashed border-surface3 bg-surface2/30
                   text-primary font-heading font-bold text-sm md:text-base
                   hover:border-primary hover:bg-surface2/60 transition-colors
                   focus:outline-none focus:ring-2 focus:ring-primary"
            @click="store.adicionarColuna"
          >
            <span class="text-lg leading-none">+</span>
            Comparar mais um modelo
          </button>

          <button
            v-if="!store.comparacaoAtiva"
            type="button"
            :disabled="!store.todasColunasSelecionadas || store.carregandoComparacao"
            class="min-h-[44px] px-8 rounded-lg
                   bg-primary text-dark font-heading font-bold text-sm md:text-base
                   hover:bg-primary-dark transition-colors
                   focus:outline-none focus:ring-2 focus:ring-primary
                   disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-primary"
            @click="store.ativarComparacao"
          >
            Comparar
          </button>

          <button
            v-if="store.comparacaoAtiva"
            type="button"
            class="min-h-[44px] px-8 rounded-lg
                   border-2 border-primary text-primary font-heading font-bold text-sm md:text-base
                   hover:bg-primary hover:text-dark transition-colors
                   focus:outline-none focus:ring-2 focus:ring-primary"
            @click="store.recomecar"
          >
            Recomeçar
          </button>

          <button
            v-if="store.comparacaoAtiva"
            type="button"
            class="inline-flex items-center gap-2 min-h-[44px] px-6 rounded-lg
                   border border-surface3 bg-surface text-gray-300
                   font-body text-sm hover:border-primary/50 hover:text-primary
                   transition-colors duration-200 no-print"
            @click="exportarPDF"
          >
            <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3M3 17v3a1 1 0 001 1h16a1 1 0 001-1v-3M3 7V4a1 1 0 011-1h4l2 3h8a1 1 0 011 1v3" />
            </svg>
            Exportar PDF
          </button>
        </div>

        <p
          v-if="!store.comparacaoAtiva && !store.todasColunasSelecionadas"
          class="text-center font-body text-xs text-gray-500 mt-2"
        >
          Selecione um modelo em cada coluna para comparar.
        </p>
      </div>
    </section>
  </DefaultLayout>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import ColunaComparacao from '@/components/compare/ColunaComparacao.vue'
import ComparacaoCustos from '@/components/compare/ComparacaoCustos.vue'
import EspecificacoesLista from '@/components/compare/EspecificacoesLista.vue'
import SimuladorTCO from '@/components/compare/SimuladorTCO.vue'
import DestaquesComparacao from '@/components/compare/DestaquesComparacao.vue'
import { useModelosStore } from '@/stores/modelosStore.js'
import CatalogoFiltros from '@/components/shared/CatalogoFiltros.vue'

const store = useModelosStore()

const colunasVisiveis = computed(() => store.colunas)

const modelosComparados = computed(() =>
  store.colunas
    .map((_, idx) => store.detalheSelecionado(idx))
    .filter((m) => m != null)
)

const gridSpecsClass = computed(() => {
  const n = modelosComparados.value.length
  if (n === 2) return 'md:grid-cols-2'
  return 'md:grid-cols-2 lg:grid-cols-3'
})

const isDesktop = ref(false)
let mediaQuery = null
function aoMudar(e) { isDesktop.value = e.matches }

onMounted(async () => {
  mediaQuery = window.matchMedia('(min-width: 768px)')
  isDesktop.value = mediaQuery.matches
  mediaQuery.addEventListener('change', aoMudar)

  await store.carregarMarcas()
  store.colunas.forEach((_, idx) => store.carregarModelosColuna(idx))
})

onBeforeUnmount(() => {
  mediaQuery?.removeEventListener('change', aoMudar)
})

function exportarPDF() {
  window.print()
}
</script>

<style scoped>
.no-print {}

@media print {
  .no-print { display: none !important; }

  * {
    background: white !important;
    color: #111 !important;
    border-color: #e5e7eb !important;
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }

  .text-primary,
  [class*="text-primary"] { color: #5a9e1a !important; }

  /* Forçar abertura do acordeão no print */
  details { display: block !important; }
  details > summary { display: none !important; }
  details > div { display: block !important; }
}
</style>
