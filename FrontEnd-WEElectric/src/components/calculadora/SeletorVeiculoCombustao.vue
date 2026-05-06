<template>
  <div class="flex flex-col gap-4">

    <!-- ── Select de marca ── -->
    <div class="relative" ref="marcaRef">
      <label class="block font-body text-sm text-gray-300 mb-1.5">Marca</label>

      <div class="relative">
        <input
          ref="marcaInputRef"
          type="text"
          v-model="marcaBusca"
          placeholder="Ex: Toyota, Volkswagen..."
          autocomplete="off"
          class="w-full px-4 py-3 rounded-lg bg-surface2 border font-body text-sm text-off-white
                 placeholder-gray-500 focus:outline-none focus:border-primary focus:ring-1
                 focus:ring-primary/30 transition-colors duration-200 min-h-[44px] box-border pr-10"
          :class="props.erro && !marcaSelecionada ? 'border-red-500/60' : 'border-surface3'"
          @input="aoDigitarMarca"
          @focus="abrirMarca"
          @keydown.down.prevent="moverFocoMarca(1)"
          @keydown.up.prevent="moverFocoMarca(-1)"
          @keydown.enter.prevent="confirmarMarca"
          @keydown.escape="fecharMarca"
          @blur="aoPerderFocoMarca"
        />

        <span v-if="carregandoMarcas"
              class="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
          <svg class="w-4 h-4 text-primary animate-spin" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
          </svg>
        </span>
        <button
          v-else-if="marcaSelecionada"
          type="button"
          class="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300
                 transition-colors p-1 rounded flex items-center justify-center min-w-[32px] min-h-[32px]"
          @mousedown.prevent="limparMarca"
          aria-label="Limpar marca"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
          </svg>
        </button>
        <span v-else class="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-gray-500">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"/>
          </svg>
        </span>
      </div>

      <!-- Dropdown marcas -->
      <Transition name="dropdown">
        <ul
          v-if="marcaAberta && marcasFiltradas.length > 0"
          class="absolute z-50 w-full mt-1 bg-surface2 border border-surface3 rounded-lg
                 shadow-xl overflow-hidden max-h-56 overflow-y-auto"
          role="listbox"
        >
          <li
            v-for="(m, i) in marcasFiltradas"
            :key="m"
            role="option"
            :aria-selected="i === indiceMarca"
            class="px-4 py-2.5 cursor-pointer font-body text-sm transition-colors duration-100
                   min-h-[44px] flex items-center border-b border-surface3/40 last:border-b-0"
            :class="i === indiceMarca
              ? 'bg-primary/10 text-primary'
              : 'text-off-white hover:bg-surface3/60'"
            @mousedown.prevent="selecionarMarca(m)"
          >
            {{ m }}
          </li>
        </ul>
      </Transition>
    </div>

    <!-- ── Select de modelo (só aparece após marca) ── -->
    <Transition name="slide-down">
      <div v-if="marcaSelecionada" class="relative" ref="modeloRef">
        <label class="block font-body text-sm text-gray-300 mb-1.5">Modelo</label>

        <div class="relative">
          <input
            ref="modeloInputRef"
            type="text"
            v-model="modeloBusca"
            :placeholder="carregandoModelos ? 'Carregando modelos...' : 'Ex: Corolla, Civic...'"
            :disabled="carregandoModelos"
            autocomplete="off"
            class="w-full px-4 py-3 rounded-lg bg-surface2 border font-body text-sm text-off-white
                   placeholder-gray-500 focus:outline-none focus:border-primary focus:ring-1
                   focus:ring-primary/30 transition-colors duration-200 min-h-[44px] box-border pr-10
                   disabled:opacity-50 disabled:cursor-not-allowed"
            :class="props.erro && marcaSelecionada && !modeloSelecionado ? 'border-red-500/60' : 'border-surface3'"
            @input="aoDigitarModelo"
            @focus="abrirModelo"
            @keydown.down.prevent="moverFocoModelo(1)"
            @keydown.up.prevent="moverFocoModelo(-1)"
            @keydown.enter.prevent="confirmarModelo"
            @keydown.escape="fecharModelo"
            @blur="aoPerderFocoModelo"
          />

          <span v-if="carregandoModelos"
                class="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
            <svg class="w-4 h-4 text-primary animate-spin" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
            </svg>
          </span>
          <button
            v-else-if="modeloSelecionado"
            type="button"
            class="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300
                   transition-colors p-1 rounded flex items-center justify-center min-w-[32px] min-h-[32px]"
            @mousedown.prevent="limparModelo"
            aria-label="Limpar modelo"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
            </svg>
          </button>
          <span v-else class="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-gray-500">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"/>
            </svg>
          </span>
        </div>

        <!-- Dropdown modelos -->
        <Transition name="dropdown">
          <ul
            v-if="modeloAberto && modelosFiltrados.length > 0"
            class="absolute z-50 w-full mt-1 bg-surface2 border border-surface3 rounded-lg
                   shadow-xl overflow-hidden max-h-64 overflow-y-auto"
            role="listbox"
          >
            <li
              v-for="(m, i) in modelosFiltrados"
              :key="m.id ?? i"
              role="option"
              :aria-selected="i === indiceModelo"
              class="flex flex-col px-4 py-3 cursor-pointer font-body text-sm transition-colors duration-100
                     border-b border-surface3/40 last:border-b-0 min-h-[44px] justify-center"
              :class="i === indiceModelo
                ? 'bg-primary/10 text-primary'
                : 'text-off-white hover:bg-surface3/60'"
              @mousedown.prevent="selecionarModelo(m)"
            >
              <span class="font-medium leading-snug">
                {{ nomeExibicao(m) }}
              </span>
              <span v-if="m.ano || m.combustivel_tipo" class="text-xs text-gray-400 mt-0.5">
                <template v-if="m.ano">{{ m.ano }}</template>
                <template v-if="m.ano && m.combustivel_tipo"> · </template>
                <template v-if="m.combustivel_tipo">{{ m.combustivel_tipo }}</template>
              </span>
            </li>
          </ul>
          <div
            v-else-if="modeloAberto && !carregandoModelos && modeloBusca.length >= 1 && modelosFiltrados.length === 0"
            class="absolute z-50 w-full mt-1 bg-surface2 border border-surface3 rounded-lg
                   shadow-xl px-4 py-3 font-body text-sm text-gray-500 text-center"
          >
            Nenhum modelo encontrado
          </div>
        </Transition>
      </div>
    </Transition>

    <!-- ── Confirmação + specs do selecionado ── -->
    <Transition name="slide-down">
      <div v-if="confirmando" class="flex items-center gap-2 py-2">
        <svg class="w-4 h-4 text-primary animate-spin shrink-0" fill="none" viewBox="0 0 24 24">
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/>
          <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
        </svg>
        <span class="font-body text-xs text-gray-400">Buscando dados de consumo...</span>
      </div>
      <div v-else-if="erroSelecao" class="font-body text-xs text-red-400 py-1">
        {{ erroSelecao }}
      </div>
    </Transition>

    <p v-if="props.erro" class="font-body text-xs text-red-400">{{ props.erro }}</p>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick } from 'vue'
import {
  listarMarcasCombustao,
  listarModelosCombustao,
  selecionarVeiculoCombustao,
} from '@/services/veiculosService.js'

const props = defineProps({
  modelValue: { type: Object, default: null },
  erro: { type: String, default: '' },
})
const emit = defineEmits(['update:modelValue', 'limpar'])

// ── Estado ────────────────────────────────────────────────────────────────────
const todasMarcas = ref([])
const carregandoMarcas = ref(false)

const marcaBusca = ref('')
const marcaSelecionada = ref('')
const marcaAberta = ref(false)
const indiceMarca = ref(-1)
const marcaInputRef = ref(null)

const todosModelos = ref([])
const carregandoModelos = ref(false)

const modeloBusca = ref('')
const modeloSelecionado = ref(null)
const modeloAberto = ref(false)
const indiceModelo = ref(-1)
const modeloInputRef = ref(null)

const confirmando = ref(false)
const erroSelecao = ref('')

// ── Carregar marcas na montagem ───────────────────────────────────────────────
carregandoMarcas.value = true
listarMarcasCombustao().then((marcas) => {
  todasMarcas.value = marcas
}).catch(() => {}).finally(() => {
  carregandoMarcas.value = false
})

// ── Computed filtrados ────────────────────────────────────────────────────────
const marcasFiltradas = computed(() => {
  const q = marcaBusca.value.toLowerCase().trim()
  if (!q) return todasMarcas.value
  return todasMarcas.value.filter((m) => m.toLowerCase().includes(q))
})

const modelosFiltrados = computed(() => {
  const q = modeloBusca.value.toLowerCase().trim()
  if (!q) return todosModelos.value
  return todosModelos.value.filter((m) => {
    const texto = `${m.modelo || ''} ${m.versao || ''} ${m.nome || ''}`.toLowerCase()
    return texto.includes(q)
  })
})

// ── Helpers ───────────────────────────────────────────────────────────────────
function nomeExibicao(m) {
  // modelos do banco já têm 'nome' = "Marca Modelo Versao"
  // modelos da AutoData têm 'modelo' e 'versao' separados
  if (m.nome && !m.modelo) return m.nome
  return [m.modelo, m.versao].filter(Boolean).join(' ').trim() || m.nome || '—'
}

// ── Marca ─────────────────────────────────────────────────────────────────────
function aoDigitarMarca() {
  marcaSelecionada.value = ''
  marcaAberta.value = true
  indiceMarca.value = -1
  // Recarrega marcas com filtro se ainda não temos lista local
  if (todasMarcas.value.length === 0) {
    carregandoMarcas.value = true
    listarMarcasCombustao(marcaBusca.value).then((m) => {
      todasMarcas.value = m
    }).catch(() => {}).finally(() => { carregandoMarcas.value = false })
  }
}

function abrirMarca() {
  marcaAberta.value = true
}

function fecharMarca() {
  marcaAberta.value = false
  indiceMarca.value = -1
}

function aoPerderFocoMarca() {
  setTimeout(fecharMarca, 150)
}

function moverFocoMarca(delta) {
  if (!marcaAberta.value || !marcasFiltradas.value.length) return
  indiceMarca.value = Math.max(-1, Math.min(marcasFiltradas.value.length - 1, indiceMarca.value + delta))
}

function confirmarMarca() {
  if (indiceMarca.value >= 0 && marcasFiltradas.value[indiceMarca.value]) {
    selecionarMarca(marcasFiltradas.value[indiceMarca.value])
  }
}

async function selecionarMarca(marca) {
  marcaSelecionada.value = marca
  marcaBusca.value = marca
  marcaAberta.value = false
  indiceMarca.value = -1
  modeloSelecionado.value = null
  modeloBusca.value = ''
  todosModelos.value = []
  erroSelecao.value = ''
  emit('update:modelValue', null)

  carregandoModelos.value = true
  try {
    const { modelos } = await listarModelosCombustao(marca)
    todosModelos.value = modelos
  } catch {
    todosModelos.value = []
  } finally {
    carregandoModelos.value = false
  }

  await nextTick()
  modeloInputRef.value?.focus()
}

function limparMarca() {
  marcaSelecionada.value = ''
  marcaBusca.value = ''
  modeloSelecionado.value = null
  modeloBusca.value = ''
  todosModelos.value = []
  erroSelecao.value = ''
  emit('update:modelValue', null)
  emit('limpar')
  marcaInputRef.value?.focus()
}

// ── Modelo ────────────────────────────────────────────────────────────────────
function aoDigitarModelo() {
  modeloSelecionado.value = null
  modeloAberto.value = true
  indiceModelo.value = -1
  emit('update:modelValue', null)
}

function abrirModelo() {
  modeloAberto.value = true
}

function fecharModelo() {
  modeloAberto.value = false
  indiceModelo.value = -1
}

function aoPerderFocoModelo() {
  setTimeout(fecharModelo, 150)
}

function moverFocoModelo(delta) {
  if (!modeloAberto.value || !modelosFiltrados.value.length) return
  indiceModelo.value = Math.max(-1, Math.min(modelosFiltrados.value.length - 1, indiceModelo.value + delta))
}

function confirmarModelo() {
  if (indiceModelo.value >= 0 && modelosFiltrados.value[indiceModelo.value]) {
    selecionarModelo(modelosFiltrados.value[indiceModelo.value])
  }
}

async function selecionarModelo(item) {
  modeloAberto.value = false
  indiceModelo.value = -1
  erroSelecao.value = ''

  // Modelo vindo do banco: já tem consumo, emitir direto
  if (!item.autodata_id && item.id && item.consumo != null) {
    modeloSelecionado.value = item
    modeloBusca.value = item.nome ?? nomeExibicao(item)
    emit('update:modelValue', item)
    return
  }

  // Modelo vindo da AutoData ou banco sem consumo: chamar /selecionar
  const autodataId = item.autodata_id ?? String(item.id)
  modeloBusca.value = nomeExibicao(item)
  confirmando.value = true
  try {
    const completo = await selecionarVeiculoCombustao(autodataId)
    if (!completo) throw new Error('Dados indisponíveis')
    modeloSelecionado.value = completo
    modeloBusca.value = completo.nome ?? nomeExibicao(item)
    emit('update:modelValue', completo)
  } catch (e) {
    erroSelecao.value = 'Não foi possível obter dados de consumo para este veículo.'
    modeloSelecionado.value = null
    modeloBusca.value = ''
  } finally {
    confirmando.value = false
  }
}

function limparModelo() {
  modeloSelecionado.value = null
  modeloBusca.value = ''
  erroSelecao.value = ''
  emit('update:modelValue', null)
  modeloInputRef.value?.focus()
}

// ── Sync externo (ex: limpar pelo pai) ───────────────────────────────────────
watch(() => props.modelValue, (v) => {
  if (!v) {
    marcaSelecionada.value = ''
    marcaBusca.value = ''
    modeloSelecionado.value = null
    modeloBusca.value = ''
    todosModelos.value = []
  }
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

.slide-down-enter-active,
.slide-down-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}
.slide-down-enter-from,
.slide-down-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}
</style>
