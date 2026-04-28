<template>
  <div class="relative">
    <label
      v-if="label"
      :for="inputId"
      class="block font-body text-sm text-gray-300 mb-1.5"
    >
      {{ label }}
    </label>

    <div class="relative">
      <input
        :id="inputId"
        ref="inputRef"
        type="text"
        :value="busca"
        :placeholder="placeholder"
        autocomplete="off"
        class="w-full px-4 py-3 rounded-lg bg-surface2 border font-body text-sm text-off-white
               placeholder-gray-500 focus:outline-none focus:border-primary focus:ring-1
               focus:ring-primary/30 transition-colors duration-200 min-h-[44px] box-border"
        :class="erro ? 'border-red-500/60' : 'border-surface3'"
        @input="aoDigitar"
        @keydown.down.prevent="moverFoco(1)"
        @keydown.up.prevent="moverFoco(-1)"
        @keydown.enter.prevent="selecionarFocado"
        @keydown.escape="fechar"
        @blur="aoPerderFoco"
      />

      <!-- Spinner de carregamento -->
      <span
        v-if="carregando"
        class="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
      >
        <svg class="w-4 h-4 text-primary animate-spin" fill="none" viewBox="0 0 24 24">
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
          <path class="opacity-75" fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
      </span>

      <!-- Botão limpar quando há seleção -->
      <button
        v-else-if="modelValue"
        type="button"
        class="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300
               transition-colors p-1 -mr-1 rounded min-w-[44px] min-h-[44px]
               flex items-center justify-center"
        aria-label="Limpar seleção"
        @mousedown.prevent="limpar"
      >
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>

    <!-- Dropdown de sugestões -->
    <Transition name="dropdown">
      <ul
        v-if="aberto && (sugestoes.length > 0 || semResultados)"
        role="listbox"
        class="absolute z-50 w-full mt-1 bg-surface2 border border-surface3 rounded-lg
               shadow-xl overflow-hidden max-h-64 overflow-y-auto"
      >
        <li
          v-if="semResultados"
          class="px-4 py-3 font-body text-sm text-gray-500 text-center"
        >
          Nenhum veículo encontrado
        </li>

        <li
          v-for="(v, idx) in sugestoes"
          :key="v.id ?? idx"
          role="option"
          :aria-selected="idx === indiceFocado"
          class="flex flex-col px-4 py-3 cursor-pointer transition-colors duration-150 min-h-[44px]
                 justify-center border-b border-surface3/50 last:border-b-0"
          :class="idx === indiceFocado
            ? 'bg-primary/10 text-primary'
            : 'text-off-white hover:bg-surface3/60'"
          @mousedown.prevent="selecionar(v)"
        >
          <span class="font-body text-sm font-medium leading-snug">
            {{ v.nome }}
          </span>
          <span class="font-body text-xs text-gray-400 mt-0.5">
            <template v-if="v.ano">{{ v.ano }} · </template>
            <template v-if="v.consumo_cidade && v.consumo_estrada">
              {{ v.consumo_cidade }} km/L cidade · {{ v.consumo_estrada }} km/L estrada
            </template>
            <template v-else-if="v.consumo">
              {{ v.consumo }} km/L médio
            </template>
          </span>
        </li>
      </ul>
    </Transition>

    <!-- Seleção atual exibida abaixo do input -->
    <div
      v-if="modelValue && !aberto"
      class="mt-2 flex items-center gap-2 text-xs font-body text-primary"
    >
      <svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
      </svg>
      <span>{{ modelValue.nome }}</span>
    </div>

    <p v-if="erro" class="text-red-400 text-xs mt-1 font-body">{{ erro }}</p>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'

const props = defineProps({
  modelValue: { type: Object, default: null },
  sugestoes: { type: Array, default: () => [] },
  carregando: { type: Boolean, default: false },
  label: { type: String, default: '' },
  placeholder: { type: String, default: 'Digite marca ou modelo...' },
  erro: { type: String, default: '' },
  inputId: { type: String, default: 'autocomplete-veiculo' },
})

const emit = defineEmits(['update:modelValue', 'buscar', 'limpar'])

const busca = ref('')
const aberto = ref(false)
const indiceFocado = ref(-1)
const inputRef = ref(null)

const semResultados = computed(
  () => !props.carregando && busca.value.length >= 2 && props.sugestoes.length === 0,
)

watch(
  () => props.sugestoes,
  () => {
    indiceFocado.value = -1
    aberto.value = busca.value.length >= 2
  },
)

watch(
  () => props.modelValue,
  (v) => {
    if (!v) busca.value = ''
  },
)

function aoDigitar(e) {
  busca.value = e.target.value
  aberto.value = true
  indiceFocado.value = -1
  emit('buscar', busca.value)
}

function moverFoco(delta) {
  if (!aberto.value || !props.sugestoes.length) return
  indiceFocado.value = Math.max(-1, Math.min(props.sugestoes.length - 1, indiceFocado.value + delta))
}

function selecionarFocado() {
  if (indiceFocado.value >= 0 && props.sugestoes[indiceFocado.value]) {
    selecionar(props.sugestoes[indiceFocado.value])
  }
}

function selecionar(veiculo) {
  emit('update:modelValue', veiculo)
  busca.value = veiculo.nome
  aberto.value = false
  indiceFocado.value = -1
}

function limpar() {
  busca.value = ''
  aberto.value = false
  emit('update:modelValue', null)
  emit('limpar')
  inputRef.value?.focus()
}

function fechar() {
  aberto.value = false
  indiceFocado.value = -1
}

function aoPerderFoco() {
  setTimeout(fechar, 150)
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
  transform: translateY(-4px);
}
</style>
