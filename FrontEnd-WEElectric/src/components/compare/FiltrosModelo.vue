<template>
  <div class="grid grid-cols-2 gap-2">
    <label class="min-w-0 relative">
      <span class="sr-only">Marca</span>
      <select
        :value="filtros.marca"
        @change="emitirFiltro('marca', $event.target.value)"
        class="select-custom w-full min-h-[44px] pl-2 pr-8 md:pl-3 md:pr-9 rounded-lg bg-surface2 border border-surface3
               text-off-white font-body text-xs md:text-sm
               focus:outline-none focus:ring-2 focus:ring-primary"
      >
        <option value="">Marca</option>
        <option v-for="m in marcas" :key="m.id" :value="m.nome">{{ m.nome }}</option>
      </select>
      <svg class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" viewBox="0 0 20 20" fill="currentColor">
        <path fill-rule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clip-rule="evenodd"/>
      </svg>
    </label>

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
