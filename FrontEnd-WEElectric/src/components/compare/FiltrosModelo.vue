<template>
  <div class="grid grid-cols-2 gap-2">
    <!-- Marca: dropdown customizado com limite de 10 itens visíveis -->
    <div class="min-w-0 relative" @focusout="aoPerderFocoMarca">
      <span class="sr-only">Marca</span>
      <button
        type="button"
        :aria-expanded="marcaAberto"
        aria-haspopup="listbox"
        class="w-full min-h-[44px] pl-2 pr-8 md:pl-3 md:pr-9 rounded-lg bg-surface2 border border-surface3
               text-off-white font-body text-xs md:text-sm text-left truncate
               focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
        :class="filtros.marca ? '' : 'text-gray-400'"
        @click="marcaAberto = !marcaAberto"
      >
        {{ filtros.marca || 'Marca' }}
      </button>
      <svg
        class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 transition-transform"
        :class="{ 'rotate-180': marcaAberto }"
        viewBox="0 0 20 20" fill="currentColor"
      >
        <path fill-rule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clip-rule="evenodd"/>
      </svg>

      <ul
        v-if="marcaAberto"
        role="listbox"
        class="absolute z-30 mt-1 w-full overflow-y-auto
               bg-surface2 border border-surface3 rounded-lg shadow-lg"
        style="max-height: calc(10 * 2.5rem);"
      >
        <li
          role="option"
          :aria-selected="filtros.marca === ''"
          class="px-3 cursor-pointer font-body text-xs md:text-sm text-gray-400
                 hover:bg-surface3 flex items-center"
          style="height: 2.5rem;"
          @mousedown.prevent="selecionarMarca('')"
        >
          Todas as marcas
        </li>
        <li
          v-for="m in marcas"
          :key="m.id"
          role="option"
          :aria-selected="filtros.marca === m.nome"
          :title="m.nome"
          class="px-3 cursor-pointer font-body text-xs md:text-sm text-off-white
                 hover:bg-surface3 flex items-center min-w-0"
          style="height: 2.5rem;"
          :class="{ 'bg-surface3 text-primary': filtros.marca === m.nome }"
          @mousedown.prevent="selecionarMarca(m.nome)"
        >
          <span class="truncate min-w-0">{{ m.nome }}</span>
        </li>
      </ul>
    </div>

    <label class="min-w-0 relative">
      <span class="sr-only">Tipo de combustível</span>
      <select
        :value="filtros.combustivel"
        @change="emitirFiltro('combustivel', $event.target.value)"
        class="select-custom w-full min-h-[44px] pl-2 pr-8 md:pl-3 md:pr-9 rounded-lg bg-surface2 border border-surface3
               text-off-white font-body text-xs md:text-sm
               focus:outline-none focus:ring-2 focus:ring-primary"
      >
        <option value="">{{ isDesktop ? 'Tipo combustível' : 'Tipo comb.' }}</option>
        <option value="eletrico">Elétrico</option>
        <option value="combustao">Combustão</option>
        <option value="hibrido">Híbrido</option>
      </select>
      <svg class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" viewBox="0 0 20 20" fill="currentColor">
        <path fill-rule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clip-rule="evenodd"/>
      </svg>
    </label>
  </div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'

defineProps({
  filtros: { type: Object, required: true },
  marcas: { type: Array, default: () => [] },
})

const emit = defineEmits(['update:filtro'])

const isDesktop = ref(false)
let mediaQuery = null
function aoMudar(e) { isDesktop.value = e.matches }

const marcaAberto = ref(false)

function selecionarMarca(nome) {
  emitirFiltro('marca', nome)
  marcaAberto.value = false
}

function aoPerderFocoMarca(event) {
  if (!event.currentTarget.contains(event.relatedTarget)) {
    marcaAberto.value = false
  }
}

onMounted(() => {
  mediaQuery = window.matchMedia('(min-width: 768px)')
  isDesktop.value = mediaQuery.matches
  mediaQuery.addEventListener('change', aoMudar)
})
onBeforeUnmount(() => {
  mediaQuery?.removeEventListener('change', aoMudar)
})

function emitirFiltro(campo, valor) {
  emit('update:filtro', { [campo]: valor })
}
</script>

<style scoped>
.select-custom {
  -webkit-appearance: none;
  -moz-appearance: none;
  appearance: none;
  cursor: pointer;
}
</style>
