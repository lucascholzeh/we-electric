<template>
  <div class="relative" @focusout="aoPerderFoco">
    <button
      ref="botaoRef"
      type="button"
      :aria-expanded="aberto"
      aria-haspopup="listbox"
      :disabled="disabled"
      class="w-full min-h-[48px] pl-4 pr-10 rounded-lg bg-surface2 border
             text-left font-body text-sm
             focus:outline-none focus:ring-2 focus:ring-primary/60 focus:border-primary/40
             transition-colors duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
      :class="[
        hasError ? 'border-red-500/60' : 'border-surface3 hover:border-surface-line',
        modelValue ? 'text-off-white' : 'text-gray-500',
      ]"
      @click="alternar"
    >
      <span class="block truncate">
        {{ modelValue || placeholder }}
      </span>
    </button>

    <svg
      class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 transition-transform duration-200"
      :class="{ 'rotate-180': aberto }"
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden="true"
    >
      <path fill-rule="evenodd"
        d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
        clip-rule="evenodd"/>
    </svg>

    <Transition name="dropdown">
      <div
        v-if="aberto"
        class="absolute z-40 mt-1 w-full bg-surface2 border border-surface3 rounded-lg shadow-xl overflow-hidden"
      >
        <!-- Campo de busca dentro do dropdown -->
        <div class="relative border-b border-surface3/70 bg-surface/40">
          <svg
            class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 pointer-events-none"
            fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2"
          >
            <path stroke-linecap="round" stroke-linejoin="round"
              d="M21 21l-4.35-4.35M11 18a7 7 0 100-14 7 7 0 000 14z"/>
          </svg>
          <input
            ref="buscaRef"
            v-model="busca"
            type="text"
            placeholder="Pesquisar marca..."
            autocomplete="off"
            class="w-full pl-9 pr-3 py-2.5 bg-transparent border-0 text-off-white text-sm
                   font-body placeholder-gray-500 focus:outline-none focus:ring-0"
            @keydown.down.prevent="moverFoco(1)"
            @keydown.up.prevent="moverFoco(-1)"
            @keydown.enter.prevent="confirmar"
            @keydown.escape.prevent="fechar"
          />
        </div>

        <!-- Lista limitada visualmente a 6 itens; resto via scroll -->
        <ul
          ref="listaRef"
          role="listbox"
          class="overflow-y-auto"
          style="max-height: calc(6 * 2.75rem);"
        >
          <li v-if="carregando" class="px-4 py-3 font-body text-sm text-gray-500 text-center flex items-center justify-center gap-2">
            <svg class="w-4 h-4 text-primary animate-spin shrink-0" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
            </svg>
            Carregando marcas...
          </li>

          <li v-else-if="filtradas.length === 0"
              class="px-4 py-3 font-body text-sm text-gray-500 text-center">
            Nenhuma marca corresponde a "{{ busca }}"
          </li>

          <li
            v-for="(marca, i) in filtradas"
            :key="marca"
            role="option"
            :aria-selected="modelValue === marca"
            class="px-4 cursor-pointer font-body text-sm flex items-center justify-between gap-2
                   transition-colors duration-100 border-b border-surface3/30 last:border-b-0"
            style="min-height: 2.75rem;"
            :class="[
              i === foco ? 'bg-surface3/70 text-primary' : 'text-off-white hover:bg-surface3/50',
              modelValue === marca ? 'text-primary font-medium' : '',
            ]"
            @mousedown.prevent="selecionar(marca)"
            @mouseenter="foco = i"
          >
            <span class="truncate">{{ marca }}</span>
            <svg
              v-if="modelValue === marca"
              class="w-4 h-4 text-primary shrink-0"
              fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2.5"
            >
              <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/>
            </svg>
          </li>
        </ul>

        <!-- Rodapé com contagem -->
        <div
          v-if="!carregando && filtradas.length > 6"
          class="px-3 py-2 bg-surface/40 border-t border-surface3/70 text-mono-label text-gray-500 text-center"
        >
          {{ filtradas.length }} marcas — role ou pesquise
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue'

const props = defineProps({
  modelValue: { type: String, default: '' },
  marcas: { type: Array, default: () => [] },
  carregando: { type: Boolean, default: false },
  placeholder: { type: String, default: 'Selecione a marca' },
  hasError: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false },
})

const emit = defineEmits(['update:modelValue', 'limpar'])

const aberto = ref(false)
const busca = ref('')
const foco = ref(-1)
const botaoRef = ref(null)
const buscaRef = ref(null)
const listaRef = ref(null)

const filtradas = computed(() => {
  const q = busca.value.trim().toLowerCase()
  if (!q) return props.marcas
  return props.marcas.filter((m) => m.toLowerCase().includes(q))
})

watch(filtradas, () => { foco.value = filtradas.value.length > 0 ? 0 : -1 })

async function alternar() {
  if (props.disabled) return
  aberto.value = !aberto.value
  if (aberto.value) {
    busca.value = ''
    foco.value = props.modelValue
      ? Math.max(0, props.marcas.indexOf(props.modelValue))
      : 0
    await nextTick()
    buscaRef.value?.focus()
    rolarParaFoco()
  }
}

function selecionar(marca) {
  emit('update:modelValue', marca)
  fechar()
}

function fechar() {
  aberto.value = false
  busca.value = ''
  foco.value = -1
}

function moverFoco(delta) {
  const total = filtradas.value.length
  if (!total) return
  if (foco.value < 0) {
    foco.value = delta > 0 ? 0 : total - 1
  } else {
    foco.value = (foco.value + delta + total) % total
  }
  rolarParaFoco()
}

function confirmar() {
  const alvo = filtradas.value[foco.value]
  if (alvo) selecionar(alvo)
}

function aoPerderFoco(event) {
  if (!event.currentTarget.contains(event.relatedTarget)) {
    fechar()
  }
}

function rolarParaFoco() {
  nextTick(() => {
    const ul = listaRef.value
    if (!ul) return
    const item = ul.children[foco.value]
    if (item && typeof item.scrollIntoView === 'function') {
      item.scrollIntoView({ block: 'nearest' })
    }
  })
}
</script>

<style scoped>
.dropdown-enter-active,
.dropdown-leave-active {
  transition: opacity 0.15s ease, transform 0.15s ease;
}
.dropdown-enter-from,
.dropdown-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}
</style>
