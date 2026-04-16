<template>
  <div class="relative" @focusout="aoPerderFoco">
    <input
      ref="inputRef"
      type="text"
      v-model="termo"
      :placeholder="placeholder"
      autocomplete="off"
      role="combobox"
      :aria-expanded="aberto"
      aria-autocomplete="list"
      class="w-full min-h-[44px] pl-4 pr-9 rounded-lg bg-surface2 border border-surface3
             text-off-white font-body text-base placeholder-gray-500
             focus:outline-none focus:ring-2 focus:ring-primary"
      @focus="aberto = true"
      @input="aberto = true"
      @keydown.down.prevent="navegar(1)"
      @keydown.up.prevent="navegar(-1)"
      @keydown.enter.prevent="confirmarSelecao"
      @keydown.esc.prevent="aberto = false"
    />
    <svg
      class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 transition-transform"
      :class="{ 'rotate-180': aberto }"
      viewBox="0 0 20 20"
      fill="currentColor"
    >
      <path fill-rule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clip-rule="evenodd"/>
    </svg>

    <ul
      v-if="aberto && modelosFiltrados.length > 0"
      class="absolute z-20 mt-1 w-full max-h-60 overflow-auto
             bg-surface2 border border-surface3 rounded-lg shadow-lg"
      role="listbox"
    >
      <li
        v-for="(m, i) in modelosFiltrados"
        :key="m.id"
        role="option"
        :aria-selected="i === indice"
        class="px-4 py-3 cursor-pointer font-body text-sm text-off-white
               hover:bg-surface3"
        :class="{ 'bg-surface3': i === indice }"
        @mousedown.prevent="selecionar(m)"
      >
        <span class="text-primary font-semibold">{{ m.marca }}</span>
        <span class="text-gray-400"> — </span>
        <span>{{ m.modelo }}</span>
        <span class="text-gray-500 text-xs"> ({{ m.ano }})</span>
      </li>
    </ul>

    <p
      v-else-if="aberto && !modelosFiltrados.length"
      class="absolute z-20 mt-1 w-full bg-surface2 border border-surface3
             rounded-lg px-4 py-3 font-body text-sm text-gray-400"
    >
      Nenhum modelo encontrado.
    </p>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'

const props = defineProps({
  modelos: { type: Array, default: () => [] },
  modelValue: { type: [Number, null], default: null },
  placeholder: { type: String, default: 'Selecione ou digite um modelo' },
})
const emit = defineEmits(['update:modelValue'])

const termo = ref('')
const aberto = ref(false)
const indice = ref(0)
const inputRef = ref(null)

const modelosFiltrados = computed(() => {
  const t = termo.value.trim().toLowerCase()
  if (!t) return props.modelos
  return props.modelos.filter((m) =>
    `${m.marca} ${m.modelo}`.toLowerCase().includes(t)
  )
})

watch(
  () => props.modelValue,
  (novoId) => {
    if (novoId == null) {
      termo.value = ''
      return
    }
    const sel = props.modelos.find((m) => m.id === novoId)
    if (sel) termo.value = `${sel.marca} ${sel.modelo}`
  },
  { immediate: true }
)

watch(modelosFiltrados, () => { indice.value = 0 })

function navegar(delta) {
  aberto.value = true
  const total = modelosFiltrados.value.length
  if (!total) return
  indice.value = (indice.value + delta + total) % total
}

function confirmarSelecao() {
  const item = modelosFiltrados.value[indice.value]
  if (item) selecionar(item)
}

function selecionar(m) {
  emit('update:modelValue', m.id)
  termo.value = `${m.marca} ${m.modelo}`
  aberto.value = false
}

function aoPerderFoco(event) {
  if (!event.currentTarget.contains(event.relatedTarget)) {
    aberto.value = false
  }
}
</script>
