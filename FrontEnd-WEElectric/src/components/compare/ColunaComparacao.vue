<template>
  <article
    class="relative bg-surface rounded-2xl border border-surface3 p-3 md:p-6
           flex flex-col gap-3 min-w-0
           transition-colors duration-200 hover:border-surface-line"
  >
    <!-- esquinas decorativas: pares de linhas (horizontal + vertical) sobre as bordas, sem se tocarem -->
    <!-- canto superior esquerdo -->
    <span
      aria-hidden="true"
      class="pointer-events-none absolute top-0 left-6 w-12 h-px bg-primary/50"
    />
    <span
      aria-hidden="true"
      class="pointer-events-none absolute top-6 left-0 w-px h-12 bg-primary/50"
    />
    <!-- canto inferior direito -->
    <span
      aria-hidden="true"
      class="pointer-events-none absolute bottom-0 right-6 w-12 h-px bg-primary/40"
    />
    <span
      aria-hidden="true"
      class="pointer-events-none absolute bottom-6 right-0 w-px h-12 bg-primary/40"
    />

    <header class="flex items-center justify-between gap-2 h-7">
      <div class="flex items-center gap-2.5 min-w-0">
        <span
          class="font-mono text-[10px] tracking-[0.22em] text-primary/80 uppercase"
        >
          {{ slotLabel }}
        </span>
        <span class="block w-1 h-1 rounded-full bg-primary/50" aria-hidden="true" />
        <span class="font-mono text-[10px] tracking-[0.22em] text-gray-500 uppercase">
          {{ String(indice + 1).padStart(2, '0') }}
        </span>
      </div>
      <button
        v-if="podeRemover"
        type="button"
        aria-label="Remover coluna"
        class="w-7 h-7 grid place-items-center rounded-md
               text-gray-500 hover:text-red-400 hover:bg-surface2
               focus:outline-none focus:ring-2 focus:ring-primary"
        @click="$emit('remover')"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none"
          xmlns="http://www.w3.org/2000/svg">
          <path d="M7.75732 7.75745L16.2426 16.2427" stroke="currentColor" stroke-width="2"
            stroke-linecap="round"></path>
          <path d="M16.2426 7.75745L7.75732 16.2427" stroke="currentColor" stroke-width="2"
            stroke-linecap="round"></path>
        </svg>
      </button>
    </header>

    <FiltrosModelo
      :filtros="coluna.filtros"
      :marcas="marcas"
      @update:filtro="aoAtualizarFiltro"
    />

    <!-- Combustão: autocomplete on-demand via AutoData -->
    <AutocompleteVeiculo
      v-if="coluna.filtros.combustivel === 'combustao'"
      :input-id="`autocomplete-combustao-${indice}`"
      placeholder="Ex: Fiat Uno, Toyota Corolla..."
      :model-value="combustaoSelecionado"
      :sugestoes="combustaoSugestoes"
      :carregando="carregandoBuscaCombustao"
      @buscar="buscarCombustaoDebounced"
      @update:model-value="aoSelecionarCombustao"
      @limpar="aoLimparCombustao"
    />

    <!-- Elétrico / Híbrido: autocomplete com lista pré-carregada -->
    <AutocompleteModelo
      v-else
      :modelos="coluna.modelos"
      :model-value="coluna.modeloId"
      @update:modelValue="aoSelecionarModelo"
    />

    <p v-if="coluna.erro" class="font-body text-sm text-red-400">
      {{ coluna.erro }}
    </p>

    <div
      v-if="coluna.carregandoDetalhe"
      class="font-body text-sm text-gray-400 py-6 text-center"
    >
      Carregando…
    </div>

    <template v-else-if="mostrarDetalhes && modeloDetalhe">
      <!-- Identity card: marca em destaque editorial -->
      <div class="relative rounded-xl bg-surface2 border border-surface-line p-4 md:p-5 overflow-hidden flex flex-col">
        <!-- Padrão geométrico decorativo -->
        <div
          class="absolute -top-6 -right-6 w-24 h-24 opacity-40 pointer-events-none"
          style="background-image: radial-gradient(rgba(163,230,53,0.4) 1px, transparent 1px);
                 background-size: 8px 8px;"
        />

        <!-- Tooltip de origem dos dados (apenas combustão / AutoData) -->
        <div
          v-if="modeloDetalhe.combustivel === 'combustao'"
          class="absolute top-2 right-2 group/info z-10"
        >
          <button
            type="button"
            aria-label="Origem dos dados"
            class="w-5 h-5 grid place-items-center rounded-full
                   text-gray-500 hover:text-primary
                   focus:outline-none focus:ring-2 focus:ring-primary/40"
          >
            <svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="16" x2="12" y2="12" />
              <line x1="12" y1="8" x2="12.01" y2="8" />
            </svg>
          </button>
          <div
            role="tooltip"
            class="pointer-events-none absolute right-0 top-full mt-1.5
                   w-56 px-3 py-2 rounded-md bg-dark border border-surface3
                   shadow-lg font-body text-[11px] text-gray-300 leading-relaxed
                   opacity-0 translate-y-1 transition-all duration-150
                   group-hover/info:opacity-100 group-hover/info:translate-y-0
                   group-focus-within/info:opacity-100 group-focus-within/info:translate-y-0
                   z-20"
          >
            Dados de consumo obtidos via AutoData. Especificações completas não disponíveis para veículos a combustão.
          </div>
        </div>

        <span class="block text-mono-label text-primary/70 mb-1.5 pr-6">
          {{ combustivelLabel(modeloDetalhe) }}
        </span>
        <h3 class="font-heading font-extrabold text-xl md:text-2xl text-off-white leading-[1.05] tracking-[-0.02em] truncate">
          {{ modeloDetalhe.marca }}
        </h3>
        <p class="font-mono text-[11px] md:text-[12px] text-gray-300 tracking-[0.05em] mt-0.5 truncate">
          {{ modeloDetalhe.modelo }}
          <span class="text-primary/70" v-if="modeloDetalhe.ano"> · {{ modeloDetalhe.ano }}</span>
        </p>
        <!-- Linha lateral -->
        <span
          aria-hidden="true"
          class="absolute left-0 top-4 bottom-4 w-[2px] bg-primary"
        />
      </div>
    </template>
  </article>
</template>

<script setup>
import { computed, ref } from 'vue'
import FiltrosModelo from './FiltrosModelo.vue'
import AutocompleteModelo from './AutocompleteModelo.vue'
import AutocompleteVeiculo from '@/components/AutocompleteVeiculo.vue'
import { buscarCombustao } from '@/services/veiculosService.js'
import { combustivelLabel } from '@/utils/custos.js'

const props = defineProps({
  indice: { type: Number, required: true },
  coluna: { type: Object, required: true },
  marcas: { type: Array, default: () => [] },
  modeloDetalhe: { type: Object, default: null },
  podeRemover: { type: Boolean, default: false },
  mostrarDetalhes: { type: Boolean, default: false },
})

const slotLabel = computed(() => {
  const map = ['Slot A', 'Slot B', 'Slot C']
  return map[props.indice] ?? `Slot ${props.indice + 1}`
})

const emit = defineEmits(['atualizar-filtro', 'selecionar-modelo', 'selecionar-combustao', 'remover'])

// Estado local para busca on-demand de combustão
const combustaoSelecionado = ref(null)
const combustaoSugestoes = ref([])
const carregandoBuscaCombustao = ref(false)

let debounceTimer = null
async function buscarCombustaoDebounced(q) {
  clearTimeout(debounceTimer)
  if (!q || q.length < 2) {
    combustaoSugestoes.value = []
    return
  }
  debounceTimer = setTimeout(async () => {
    carregandoBuscaCombustao.value = true
    try {
      combustaoSugestoes.value = await buscarCombustao(q)
    } catch {
      combustaoSugestoes.value = []
    } finally {
      carregandoBuscaCombustao.value = false
    }
  }, 400)
}

function aoSelecionarCombustao(veiculo) {
  combustaoSelecionado.value = veiculo
  combustaoSugestoes.value = []
  emit('selecionar-combustao', veiculo)
}

function aoLimparCombustao() {
  combustaoSelecionado.value = null
  combustaoSugestoes.value = []
  emit('selecionar-modelo', null)
}

function aoAtualizarFiltro(parciais) {
  // Resetar seleção de combustão ao mudar filtro
  if ('combustivel' in parciais) {
    combustaoSelecionado.value = null
    combustaoSugestoes.value = []
  }
  emit('atualizar-filtro', parciais)
}

function aoSelecionarModelo(id) {
  emit('selecionar-modelo', id)
}
</script>
