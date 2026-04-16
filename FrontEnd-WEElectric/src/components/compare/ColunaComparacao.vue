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

    <AutocompleteModelo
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

      <EspecificacoesLista :modelo="modeloDetalhe" />
    </template>
  </article>
</template>

<script setup>
import FiltrosModelo from './FiltrosModelo.vue'
import AutocompleteModelo from './AutocompleteModelo.vue'
import EspecificacoesLista from './EspecificacoesLista.vue'

defineProps({
  indice: { type: Number, required: true },
  coluna: { type: Object, required: true },
  marcas: { type: Array, default: () => [] },
  modeloDetalhe: { type: Object, default: null },
  podeRemover: { type: Boolean, default: false },
  mostrarDetalhes: { type: Boolean, default: false },
})

const emit = defineEmits(['atualizar-filtro', 'selecionar-modelo', 'remover'])

function aoAtualizarFiltro(parciais) {
  emit('atualizar-filtro', parciais)
}
function aoSelecionarModelo(id) {
  emit('selecionar-modelo', id)
}
</script>
