<template>
  <div class="relative" @focusout="aoPerderFoco">
    <button
      type="button"
      :disabled="disabled"
      :aria-expanded="aberto"
      aria-haspopup="listbox"
      class="w-full min-h-[44px] pl-4 pr-9 rounded-lg bg-surface2 border
             text-left font-body text-sm truncate
             focus:outline-none focus:ring-2 focus:ring-primary
             transition-colors duration-200 cursor-pointer
             disabled:opacity-40 disabled:cursor-not-allowed"
      :class="[
        hasError ? 'border-red-500/60' : 'border-surface3 hover:border-surface-line',
        modelValue ? 'text-off-white' : 'text-gray-400',
      ]"
      @click="!disabled && (aberto = !aberto)"
    >
      {{ labelAtual || placeholder }}
    </button>

    <svg
      class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 transition-transform duration-200"
      :class="{ 'rotate-180': aberto }"
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden="true"
    >
      <path fill-rule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clip-rule="evenodd"/>
    </svg>

    <ul
      v-if="aberto"
      role="listbox"
      class="absolute z-50 mt-1 w-full overflow-y-auto
             bg-surface2 border border-surface3 rounded-lg shadow-lg"
      style="max-height: calc(10 * 2.5rem);"
    >
      <li
        v-for="opcao in opcoes"
        :key="opcao.value"
        role="option"
        :aria-selected="modelValue === opcao.value"
        class="px-4 cursor-pointer font-body text-sm text-off-white
               hover:bg-surface3 flex items-center min-w-0"
        style="height: 2.5rem;"
        :class="{ 'bg-surface3 text-primary': modelValue === opcao.value }"
        @mousedown.prevent="selecionar(opcao.value)"
      >
        <span class="truncate">{{ opcao.label }}</span>
      </li>
    </ul>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'

const props = defineProps({
  modelValue: { type: [String, Number], default: '' },
  opcoes: { type: Array, required: true }, // [{ value: string|number, label: string }]
  placeholder: { type: String, default: 'Selecione' },
  hasError: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false },
})

const emit = defineEmits(['update:modelValue'])

const aberto = ref(false)

const labelAtual = computed(() => {
  const encontrada = props.opcoes.find((o) => o.value === props.modelValue)
  return encontrada?.label ?? ''
})

function selecionar(valor) {
  emit('update:modelValue', valor)
  aberto.value = false
}

function aoPerderFoco(event) {
  if (!event.currentTarget.contains(event.relatedTarget)) {
    aberto.value = false
  }
}
</script>
