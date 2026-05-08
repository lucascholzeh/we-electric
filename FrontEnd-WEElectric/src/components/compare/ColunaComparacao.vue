<template>
  <article
    class="bg-surface rounded-2xl border border-surface3 p-3 md:p-6
           flex flex-col gap-3 min-w-0 overflow-visible"
  >
    <header class="flex items-start justify-between gap-2">
      <h2 class="font-heading font-bold text-base md:text-lg text-off-white">
        Modelo {{ indice + 1 }}
      </h2>
      <button
        v-if="podeRemover"
        type="button"
        aria-label="Remover coluna"
        class="min-w-[24px] min-h-[24px] px-2 rounded-lg
               text-gray-400 hover:text-red-400 hover:bg-surface2
               focus:outline-none focus:ring-2 focus:ring-primary"
        @click="$emit('remover')"
      >
        <svg width="25px" height="25px" viewBox="0 0 24 24" fill="none"
          xmlns="http://www.w3.org/2000/svg">
          <path d="M7.75732 7.75745L16.2426 16.2427" stroke="grey" stroke-width="1.6"
            stroke-linecap="round" class="my-path"></path>
          <path d="M16.2426 7.75745L7.75732 16.2427" stroke="grey" stroke-width="1.6"
            stroke-linecap="round" class="my-path"></path>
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
      <div
        class="aspect-video w-full rounded-lg overflow-hidden bg-surface2
               border border-surface3 flex items-center justify-center"
      >
        <img
          v-if="modeloDetalhe.imagem_url"
          :src="modeloDetalhe.imagem_url"
          :alt="`${modeloDetalhe.marca} ${modeloDetalhe.modelo}`"
          class="w-full h-full object-cover"
        />
        <span v-else class="font-body text-xs text-gray-500">Sem imagem</span>
      </div>

      <!-- Identidade resumida (nome + chips) -->
      <div class="flex flex-col gap-1.5">
        <h3 class="font-heading font-bold text-sm md:text-base text-off-white truncate">
          {{ modeloDetalhe.marca }} {{ modeloDetalhe.modelo }}
        </h3>
        <div class="flex flex-wrap gap-1.5">
          <span
            v-if="modeloDetalhe.ano"
            class="inline-flex items-center px-2 py-0.5 rounded-full
                   bg-surface2 border border-surface3
                   font-body text-[10px] text-gray-300"
          >
            {{ modeloDetalhe.ano }}
          </span>
          <span
            class="inline-flex items-center px-2 py-0.5 rounded-full
                   bg-primary/10 border border-primary/30
                   font-body text-[10px] uppercase tracking-wider text-primary font-bold"
          >
            {{ combustivelLabel(modeloDetalhe) }}
          </span>
        </div>
      </div>

      <!-- Aviso para combustão: dados limitados -->
      <p
        v-if="modeloDetalhe.combustivel === 'combustao'"
        class="font-body text-xs text-gray-500 bg-surface2/50 rounded-lg px-3 py-2"
      >
        Dados de consumo via AutoData. Especificações completas não disponíveis para veículos a combustão.
      </p>
    </template>
  </article>
</template>

<script setup>
import { ref } from 'vue'
import FiltrosModelo from './FiltrosModelo.vue'
import AutocompleteModelo from './AutocompleteModelo.vue'
import AutocompleteVeiculo from '@/components/AutocompleteVeiculo.vue'
import { buscarCombustao } from '@/services/veiculosService.js'
import { combustivelLabel } from '@/utils/custos.js'

defineProps({
  indice: { type: Number, required: true },
  coluna: { type: Object, required: true },
  marcas: { type: Array, default: () => [] },
  modeloDetalhe: { type: Object, default: null },
  podeRemover: { type: Boolean, default: false },
  mostrarDetalhes: { type: Boolean, default: false },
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
