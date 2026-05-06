<template>
  <div class="relative">
    <label class="block font-body text-sm text-gray-300 mb-1.5">Buscar veículo</label>

    <div class="relative">
      <input
        ref="inputRef"
        type="text"
        v-model="busca"
        placeholder="Ex: Volkswagen Golf, Toyota Corolla..."
        autocomplete="off"
        class="w-full px-4 py-3 rounded-lg bg-surface2 border font-body text-sm text-off-white
               placeholder-gray-500 focus:outline-none focus:border-primary focus:ring-1
               focus:ring-primary/30 transition-colors duration-200 min-h-[44px] box-border pr-10"
        :class="props.erro ? 'border-red-500/60' : 'border-surface3'"
        @input="aoDigitar"
        @keydown.down.prevent="moverFoco(1)"
        @keydown.up.prevent="moverFoco(-1)"
        @keydown.enter.prevent="confirmarFocado"
        @keydown.escape="fechar"
        @blur="aoPerderFoco"
      />

      <span v-if="carregando" class="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
        <svg class="w-4 h-4 text-primary animate-spin" fill="none" viewBox="0 0 24 24">
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/>
          <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
        </svg>
      </span>
      <button
        v-else-if="props.modelValue"
        type="button"
        class="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300
               transition-colors p-1 rounded flex items-center justify-center min-w-[32px] min-h-[32px]"
        @mousedown.prevent="limpar"
        aria-label="Limpar"
      >
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
        </svg>
      </button>
    </div>

    <!-- Dropdown -->
    <Transition name="dropdown">
      <ul
        v-if="aberto && (sugestoes.length > 0 || semResultados)"
        class="absolute z-50 w-full mt-1 bg-surface2 border border-surface3 rounded-lg
               shadow-xl overflow-hidden max-h-64 overflow-y-auto"
        role="listbox"
      >
        <li
          v-if="semResultados"
          class="px-4 py-3 font-body text-sm text-gray-500 text-center"
        >
          Nenhum veículo encontrado
        </li>

        <li
          v-for="(v, i) in sugestoes"
          :key="v.id ?? i"
          role="option"
          :aria-selected="i === indiceFocado"
          class="flex flex-col px-4 py-3 cursor-pointer transition-colors duration-100
                 border-b border-surface3/40 last:border-b-0 min-h-[44px] justify-center"
          :class="i === indiceFocado
            ? 'bg-primary/10 text-primary'
            : 'text-off-white hover:bg-surface3/60'"
          @mousedown.prevent="selecionar(v)"
        >
          <span class="font-body text-sm font-medium leading-snug">{{ v.nome }}</span>
          <span class="font-body text-xs text-gray-400 mt-0.5">
            <template v-if="v.ano">{{ v.ano }} · </template>
            <template v-if="v.consumo_cidade && v.consumo_estrada">
              {{ v.consumo_cidade }} km/L cidade · {{ v.consumo_estrada }} km/L estrada
            </template>
            <template v-else-if="v.consumo">
              {{ v.consumo }} km/L (médio)
            </template>
          </span>
        </li>
      </ul>
    </Transition>

    <!-- Confirmação selecionada -->
    <div
      v-if="props.modelValue && !aberto"
      class="mt-2 flex items-center gap-2 text-xs font-body text-primary"
    >
      <svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/>
      </svg>
      <span>{{ props.modelValue.nome }}</span>
    </div>

    <p v-if="props.erro" class="font-body text-xs text-red-400 mt-1">{{ props.erro }}</p>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { buscarCombustao } from '@/services/veiculosService.js'

const props = defineProps({
  modelValue: { type: Object, default: null },
  erro: { type: String, default: '' },
})
const emit = defineEmits(['update:modelValue', 'limpar'])

const busca = ref('')
const sugestoes = ref([])
const carregando = ref(false)
const aberto = ref(false)
const indiceFocado = ref(-1)
const inputRef = ref(null)

let debounceTimer = null

const semResultados = computed(
  () => !carregando.value && busca.value.length >= 2 && sugestoes.value.length === 0
)

function aoDigitar() {
  aberto.value = true
  indiceFocado.value = -1
  emit('update:modelValue', null)

  clearTimeout(debounceTimer)
  if (busca.value.length < 2) {
    sugestoes.value = []
    return
  }
  debounceTimer = setTimeout(async () => {
    carregando.value = true
    try {
      sugestoes.value = await buscarCombustao(busca.value)
    } catch {
      sugestoes.value = []
    } finally {
      carregando.value = false
    }
  }, 400)
}

function moverFoco(delta) {
  if (!aberto.value || !sugestoes.value.length) return
  indiceFocado.value = Math.max(-1, Math.min(sugestoes.value.length - 1, indiceFocado.value + delta))
}

function confirmarFocado() {
  if (indiceFocado.value >= 0 && sugestoes.value[indiceFocado.value]) {
    selecionar(sugestoes.value[indiceFocado.value])
  }
}

function selecionar(veiculo) {
  busca.value = veiculo.nome
  aberto.value = false
  indiceFocado.value = -1
  emit('update:modelValue', veiculo)
}

function fechar() {
  aberto.value = false
  indiceFocado.value = -1
}

function aoPerderFoco() {
  setTimeout(fechar, 150)
}

function limpar() {
  busca.value = ''
  sugestoes.value = []
  aberto.value = false
  emit('update:modelValue', null)
  emit('limpar')
  inputRef.value?.focus()
}

watch(() => props.modelValue, (v) => {
  if (!v) busca.value = ''
})
</script>

<style scoped>
.dropdown-enter-active,
.dropdown-leave-active {
  transition: opacity 0.12s ease, transform 0.12s ease;
}
.dropdown-enter-from,
.dropdown-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
