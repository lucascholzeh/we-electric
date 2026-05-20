<template>
  <div class="flex gap-2 items-start">
    <!-- Modelo -->
    <div class="relative flex-1 min-w-0" @focusout="aoPerderFoco">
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
        @input="aoDigitar"
        @keydown.down.prevent="navegar(1)"
        @keydown.up.prevent="navegar(-1)"
        @keydown.enter.prevent="confirmarSelecao"
        @keydown.esc.prevent="aberto = false"
      />
      <button
        v-if="modeloSelecionado"
        type="button"
        aria-label="Limpar seleção"
        class="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 flex items-center justify-center
               text-gray-400 hover:text-gray-200 focus:outline-none"
        @mousedown.prevent="limpar"
      >
        <svg viewBox="0 0 20 20" fill="currentColor" class="w-4 h-4">
          <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z"/>
        </svg>
      </button>
      <svg
        v-else
        class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 transition-transform"
        :class="{ 'rotate-180': aberto }"
        viewBox="0 0 20 20"
        fill="currentColor"
      >
        <path fill-rule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clip-rule="evenodd"/>
      </svg>

      <ul
        v-if="aberto && gruposFiltrados.length > 0"
        class="absolute z-30 mt-1 w-full overflow-y-auto
               bg-surface2 border border-surface3 rounded-lg shadow-lg"
        style="max-height: calc(10 * 2.75rem);"
        role="listbox"
      >
        <li
          v-for="(g, i) in gruposFiltrados"
          :key="g.chave"
          role="option"
          :aria-selected="i === indice"
          class="px-4 py-2.5 cursor-pointer font-body text-sm text-off-white
                 hover:bg-surface3 flex items-center min-w-0
                 border-b border-surface3/40 last:border-b-0"
          style="min-height: 2.75rem;"
          :class="{ 'bg-surface3': i === indice }"
          @mousedown.prevent="selecionarGrupo(g)"
        >
          <span class="min-w-0 break-words">
            <span class="text-primary font-semibold">{{ g.marca }}</span>
            <span class="text-gray-400"> — </span>
            <span>{{ g.modelo }}</span>
          </span>
        </li>
      </ul>

      <p
        v-else-if="aberto && !gruposFiltrados.length"
        class="absolute z-30 mt-1 w-full bg-surface2 border border-surface3
               rounded-lg px-4 py-3 font-body text-sm text-gray-400"
      >
        Nenhum modelo encontrado.
      </p>
    </div>

    <!-- Ano: sempre visível, bloqueado até modelo ser escolhido -->
    <label class="relative shrink-0 w-[88px]">
      <select
        v-model="anoSelecionado"
        :disabled="!modeloSelecionado"
        class="select-custom w-full min-h-[44px] pl-3 pr-8 rounded-lg bg-surface2 border border-surface3
               text-off-white font-body text-sm
               focus:outline-none focus:ring-2 focus:ring-primary
               disabled:opacity-40 disabled:cursor-not-allowed"
        @change="confirmarAno"
      >
        <option value="" disabled selected>Ano</option>
        <option
          v-for="ano in anosDisponiveis"
          :key="ano.id"
          :value="ano.id"
        >
          {{ ano.ano }}
        </option>
      </select>
      <svg
        class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400"
        viewBox="0 0 20 20"
        fill="currentColor"
      >
        <path fill-rule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clip-rule="evenodd"/>
      </svg>
    </label>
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
const modeloSelecionado = ref(null) // { marca, modelo, chave }
const anoSelecionado = ref('')

// Agrupa modelos por marca+modelo, eliminando duplicatas de ano no dropdown
const grupos = computed(() => {
  const mapa = new Map()
  for (const m of props.modelos) {
    const chave = `${m.marca}||${m.modelo}`
    if (!mapa.has(chave)) {
      mapa.set(chave, { chave, marca: m.marca, modelo: m.modelo })
    }
  }
  return [...mapa.values()]
})

const gruposFiltrados = computed(() => {
  const t = termo.value.trim().toLowerCase()
  if (!t) return grupos.value
  return grupos.value.filter((g) =>
    `${g.marca} ${g.modelo}`.toLowerCase().includes(t)
  )
})

// Anos disponíveis para o grupo selecionado, ordenados do mais recente
const anosDisponiveis = computed(() => {
  if (!modeloSelecionado.value) return []
  return props.modelos
    .filter(
      (m) =>
        m.marca === modeloSelecionado.value.marca &&
        m.modelo === modeloSelecionado.value.modelo
    )
    .sort((a, b) => (b.ano ?? 0) - (a.ano ?? 0))
})

watch(
  () => props.modelValue,
  (novoId) => {
    if (novoId == null) {
      termo.value = ''
      modeloSelecionado.value = null
      anoSelecionado.value = ''
      return
    }
    const sel = props.modelos.find((m) => m.id === novoId)
    if (sel) {
      termo.value = `${sel.marca} ${sel.modelo}`
      modeloSelecionado.value = { marca: sel.marca, modelo: sel.modelo, chave: `${sel.marca}||${sel.modelo}` }
      anoSelecionado.value = sel.id
    }
  },
  { immediate: true }
)

watch(gruposFiltrados, () => { indice.value = 0 })

function aoDigitar() {
  aberto.value = true
  // Se o usuário edita o campo após ter selecionado, limpa a seleção
  if (modeloSelecionado.value) {
    modeloSelecionado.value = null
    anoSelecionado.value = ''
    emit('update:modelValue', null)
  }
}

function navegar(delta) {
  aberto.value = true
  const total = gruposFiltrados.value.length
  if (!total) return
  indice.value = (indice.value + delta + total) % total
}

function confirmarSelecao() {
  const item = gruposFiltrados.value[indice.value]
  if (item) selecionarGrupo(item)
}

function selecionarGrupo(g) {
  modeloSelecionado.value = g
  termo.value = `${g.marca} ${g.modelo}`
  aberto.value = false
  indice.value = 0

  // Pega os anos disponíveis para este grupo
  const anos = props.modelos
    .filter((m) => m.marca === g.marca && m.modelo === g.modelo)
    .sort((a, b) => (b.ano ?? 0) - (a.ano ?? 0))

  if (anos.length === 1) {
    // Só um ano: seleciona direto
    anoSelecionado.value = anos[0].id
    emit('update:modelValue', anos[0].id)
  } else {
    // Múltiplos anos: pré-seleciona o mais recente mas aguarda confirmação via select
    anoSelecionado.value = anos[0]?.id ?? null
    emit('update:modelValue', anoSelecionado.value)
  }
}

function confirmarAno() {
  emit('update:modelValue', anoSelecionado.value)
}

function limpar() {
  termo.value = ''
  modeloSelecionado.value = null
  anoSelecionado.value = ''
  emit('update:modelValue', null)
}

function aoPerderFoco(event) {
  if (!event.currentTarget.contains(event.relatedTarget)) {
    aberto.value = false
  }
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
