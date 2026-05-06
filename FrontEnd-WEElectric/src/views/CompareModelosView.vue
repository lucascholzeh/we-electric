<template>
  <DefaultLayout>
    <section
      class="min-h-[calc(100vh-80px)] md:min-h-[calc(100vh-96px)]
             bg-dark px-4 md:px-10 py-8 md:py-12"
    >
      <header class="max-w-6xl mx-auto text-center mb-8">
        <span
          class="inline-block font-body text-[10px] md:text-xs uppercase tracking-[0.25em] text-primary mb-2"
        >
          Análise lado a lado
        </span>
        <h1 class="font-heading font-extrabold text-3xl sm:text-4xl md:text-6xl text-off-white mb-3 leading-tight">
          Compare Modelos
        </h1>
        <p class="font-body text-gray-400 text-base md:text-lg max-w-2xl mx-auto">
          Veja consumo, custos e performance dos veículos em cards visuais com gráficos comparativos.
        </p>
      </header>

      <p
        v-if="store.erroGeral"
        class="max-w-2xl mx-auto mb-4 font-body text-sm text-red-400 text-center"
      >
        {{ store.erroGeral }}
      </p>

      <div class="max-w-6xl mx-auto">
        <div
          class="grid grid-cols-2 gap-3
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

        <ComparacaoCustos
          v-if="store.comparacaoAtiva && modelosComparados.length === store.colunas.length"
          :modelos="modelosComparados"
        />

        <div class="flex justify-center gap-4 mt-6">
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
            :disabled="!store.todasColunasSelecionadas"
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
import { useModelosStore } from '@/stores/modelosStore.js'

const store = useModelosStore()

const colunasVisiveis = computed(() => store.colunas)

const modelosComparados = computed(() =>
  store.colunas
    .map((_, idx) => store.detalheSelecionado(idx))
    .filter((m) => m != null)
)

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
.no-print { }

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
}
</style>
