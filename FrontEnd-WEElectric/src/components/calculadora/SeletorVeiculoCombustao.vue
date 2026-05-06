<template>
  <div class="flex flex-col gap-4">

    <!-- ── 1. Select digitável de marca ── -->
    <div class="relative">
      <label class="block font-body text-sm text-gray-300 mb-1.5">Marca</label>

      <div class="relative">
        <input
          ref="marcaInputRef"
          type="text"
          v-model="marcaBusca"
          placeholder="Ex: Volkswagen, Toyota, Fiat..."
          autocomplete="off"
          class="w-full px-4 py-3 rounded-lg bg-surface2 border font-body text-sm text-off-white
                 placeholder-gray-500 focus:outline-none focus:border-primary focus:ring-1
                 focus:ring-primary/30 transition-colors duration-200 min-h-[44px] box-border pr-10"
          :class="props.erro && !marcaSelecionada ? 'border-red-500/60' : 'border-surface3'"
          @input="onMarcaInput"
          @focus="marcaAberta = true"
          @keydown.down.prevent="moverFocoMarca(1)"
          @keydown.up.prevent="moverFocoMarca(-1)"
          @keydown.enter.prevent="confirmarMarca"
          @keydown.escape="marcaAberta = false"
          @blur="() => setTimeout(() => { marcaAberta = false }, 150)"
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
          @mousedown.prevent="limparMarca"
          class="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300
                 transition-colors p-1 rounded flex items-center justify-center min-w-[32px] min-h-[32px]"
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

    <!-- ── 2. Campo de modelo (aparece após selecionar marca) ── -->
    <Transition name="slide-down">
      <div v-if="marcaSelecionada" class="relative">
        <label class="block font-body text-sm text-gray-300 mb-1.5">
          Modelo
          <span class="text-gray-500 font-normal normal-case text-xs ml-1">— digite para buscar</span>
        </label>

        <div class="relative">
          <input
            ref="modeloInputRef"
            type="text"
            v-model="modeloBusca"
            :placeholder="placeholderModelo"
            autocomplete="off"
            class="w-full px-4 py-3 rounded-lg bg-surface2 border font-body text-sm text-off-white
                   placeholder-gray-500 focus:outline-none focus:border-primary focus:ring-1
                   focus:ring-primary/30 transition-colors duration-200 min-h-[44px] box-border pr-10"
            :class="props.erro && marcaSelecionada && !modeloSelecionado ? 'border-red-500/60' : 'border-surface3'"
            @input="onModeloInput"
            @focus="modeloAberto = modelosFiltrados.length > 0"
            @keydown.down.prevent="moverFocoModelo(1)"
            @keydown.up.prevent="moverFocoModelo(-1)"
            @keydown.enter.prevent="confirmarModelo"
            @keydown.escape="modeloAberto = false"
            @blur="() => setTimeout(() => { modeloAberto = false }, 150)"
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
            @mousedown.prevent="limparModelo"
            class="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300
                   transition-colors p-1 rounded flex items-center justify-center min-w-[32px] min-h-[32px]"
            aria-label="Limpar modelo"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
            </svg>
          </button>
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
              <span class="font-medium leading-snug">{{ nomeModelo(m) }}</span>
              <span class="text-xs text-gray-400 mt-0.5">
                <template v-if="m.ano">{{ m.ano }}</template>
                <template v-if="m.ano && (m.combustivel_tipo || m.consumo_cidade)"> · </template>
                <template v-if="m.combustivel_tipo">{{ m.combustivel_tipo }}</template>
                <template v-else-if="m.consumo_cidade">{{ m.consumo_cidade }} km/L</template>
              </span>
            </li>
          </ul>
          <div
            v-else-if="modeloAberto && !carregandoModelos && modeloBusca.length >= 2 && modelosFiltrados.length === 0"
            class="absolute z-50 w-full mt-1 bg-surface2 border border-surface3 rounded-lg
                   shadow-xl px-4 py-3 font-body text-sm text-gray-500 text-center"
          >
            Nenhum modelo encontrado para "{{ modeloBusca }}"
          </div>
        </Transition>

        <!-- Estado de confirmação -->
        <div v-if="confirmando" class="mt-2 flex items-center gap-2">
          <svg class="w-4 h-4 text-primary animate-spin shrink-0" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
          </svg>
          <span class="font-body text-xs text-gray-400">Buscando dados de consumo na AutoData...</span>
        </div>
        <p v-if="erroSelecao" class="font-body text-xs text-red-400 mt-1">{{ erroSelecao }}</p>
      </div>
    </Transition>

    <p v-if="props.erro" class="font-body text-xs text-red-400">{{ props.erro }}</p>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick } from 'vue'
import {
  listarMarcasCombustao,
  buscarModelosCombustao,
  selecionarVeiculoCombustao,
} from '@/services/veiculosService.js'

const props = defineProps({
  modelValue: { type: Object, default: null },
  erro: { type: String, default: '' },
})
const emit = defineEmits(['update:modelValue', 'limpar'])

// ── Marcas ────────────────────────────────────────────────────────────────────
const todasMarcas = ref([])
const carregandoMarcas = ref(false)
const marcaBusca = ref('')
const marcaSelecionada = ref('')
const marcaAberta = ref(false)
const indiceMarca = ref(-1)
const marcaInputRef = ref(null)

// Carrega marcas uma única vez ao montar
carregandoMarcas.value = true
listarMarcasCombustao()
  .then((m) => { todasMarcas.value = m })
  .catch(() => {})
  .finally(() => { carregandoMarcas.value = false })

const marcasFiltradas = computed(() => {
  const q = marcaBusca.value.toLowerCase().trim()
  if (!q) return todasMarcas.value
  return todasMarcas.value.filter((m) => m.toLowerCase().includes(q))
})

function onMarcaInput() {
  marcaSelecionada.value = ''
  marcaAberta.value = true
  indiceMarca.value = -1
  // Limpar seleção anterior de modelo ao trocar a marca
  limparModelo()
  emit('update:modelValue', null)
}

function moverFocoMarca(delta) {
  if (!marcasFiltradas.value.length) return
  indiceMarca.value = Math.max(-1, Math.min(marcasFiltradas.value.length - 1, indiceMarca.value + delta))
}

function confirmarMarca() {
  const alvo = marcasFiltradas.value[indiceMarca.value]
  if (alvo) selecionarMarca(alvo)
}

async function selecionarMarca(marca) {
  marcaSelecionada.value = marca
  marcaBusca.value = marca
  marcaAberta.value = false
  indiceMarca.value = -1
  await nextTick()
  modeloInputRef.value?.focus()
}

function limparMarca() {
  marcaSelecionada.value = ''
  marcaBusca.value = ''
  marcaAberta.value = false
  limparModelo()
  emit('update:modelValue', null)
  emit('limpar')
  marcaInputRef.value?.focus()
}

// ── Modelos ───────────────────────────────────────────────────────────────────
const modelosFiltrados = ref([])
const carregandoModelos = ref(false)
const modeloBusca = ref('')
const modeloSelecionado = ref(null)
const modeloAberto = ref(false)
const indiceModelo = ref(-1)
const modeloInputRef = ref(null)
const confirmando = ref(false)
const erroSelecao = ref('')

let debounceTimer = null

function nomeModelo(m) {
  // Vindo do banco: 'nome' = "Marca Modelo Versao", exibir só modelo/versao
  if (m.modelo) return [m.modelo, m.versao].filter(Boolean).join(' ').trim()
  // Vindo do banco sem campo modelo: 'nome' inclui a marca, remove ela
  const n = String(m.nome || '')
  const semMarca = n.startsWith(marcaSelecionada.value)
    ? n.slice(marcaSelecionada.value.length).trim()
    : n
  return semMarca || '—'
}

function onModeloInput() {
  modeloSelecionado.value = null
  modeloAberto.value = false
  indiceModelo.value = -1
  erroSelecao.value = ''
  emit('update:modelValue', null)

  clearTimeout(debounceTimer)
  if (modeloBusca.value.length < 2) {
    modelosFiltrados.value = []
    return
  }

  debounceTimer = setTimeout(async () => {
    carregandoModelos.value = true
    try {
      const { modelos } = await buscarModelosCombustao(marcaSelecionada.value, modeloBusca.value)
      modelosFiltrados.value = modelos
      modeloAberto.value = modelos.length > 0
      indiceModelo.value = -1
    } catch {
      modelosFiltrados.value = []
    } finally {
      carregandoModelos.value = false
    }
  }, 400)
}

function moverFocoModelo(delta) {
  if (!modelosFiltrados.value.length) return
  indiceModelo.value = Math.max(-1, Math.min(modelosFiltrados.value.length - 1, indiceModelo.value + delta))
}

function confirmarModelo() {
  const alvo = modelosFiltrados.value[indiceModelo.value]
  if (alvo) selecionarModelo(alvo)
}

async function selecionarModelo(item) {
  modeloAberto.value = false
  indiceModelo.value = -1
  erroSelecao.value = ''

  // Item vindo do banco já tem consumo — emitir direto
  if (item.consumo != null && !item.modelo) {
    modeloSelecionado.value = item
    modeloBusca.value = nomeModelo(item)
    emit('update:modelValue', item)
    return
  }

  // Item vindo da AutoData (tem .modelo) ou do banco sem consumo — confirmar via API
  const autodataId = item.autodata_id ?? String(item.id)
  modeloBusca.value = nomeModelo(item)
  confirmando.value = true
  try {
    const completo = await selecionarVeiculoCombustao(autodataId)
    if (!completo) throw new Error('Sem dados')
    modeloSelecionado.value = completo
    modeloBusca.value = nomeModelo(completo) || completo.nome || modeloBusca.value
    emit('update:modelValue', completo)
  } catch {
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
  modelosFiltrados.value = []
  modeloAberto.value = false
  erroSelecao.value = ''
  clearTimeout(debounceTimer)
}

// Placeholder dinâmico por marca
const EXEMPLOS_POR_MARCA = {
  'Audi':          'Ex: A3, Q3, Q5...',
  'Bmw':           'Ex: 320i, X1, X3...',
  'CAOA Chery':    'Ex: Tiggo 5x, Tiggo 7, Arrizo...',
  'Chevrolet':     'Ex: Onix, Tracker, Cruze...',
  'Citroen':       'Ex: C3, C4 Cactus, Aircross...',
  'Citroën':       'Ex: C3, C4 Cactus, Aircross...',
  'Fiat':          'Ex: Pulse, Argo, Cronos...',
  'Ford':          'Ex: Ranger, Territory, Bronco...',
  'Foton':         'Ex: Tunland, View C2...',
  'Gwm':           'Ex: Haval H6, Ora 03, Poer...',
  'Honda':         'Ex: City, Civic, HR-V...',
  'Hyundai':       'Ex: HB20, Creta, Tucson...',
  'Jac':           'Ex: T40, T50, T60...',
  'Jaguar':        'Ex: F-Pace, XE, XF...',
  'Jeep':          'Ex: Renegade, Compass, Commander...',
  'Kia':           'Ex: Stonic, Sportage, Carnival...',
  'Land Rover':    'Ex: Defender, Discovery, Range Rover...',
  'Mercedes-Benz': 'Ex: C 200, GLA, CLA...',
  'Mitsubishi':    'Ex: Outlander, Eclipse Cross, L200...',
  'Nissan':        'Ex: Kicks, Frontier, Sentra...',
  'Peugeot':       'Ex: 208, 2008, 3008...',
  'Ram':           'Ex: 1500, 2500, 700...',
  'Renault':       'Ex: Kwid, Duster, Sandero...',
  'Ssangyong':     'Ex: Actyon, Korando, Rexton...',
  'Toyota':        'Ex: Corolla, Hilux, Yaris...',
  'Troller':       'Ex: T4...',
  'Volkswagen':    'Ex: Polo, Virtus, Taos...',
  'Volvo':         'Ex: XC40, XC60, XC90...',
}
const placeholderModelo = computed(() => {
  return EXEMPLOS_POR_MARCA[marcaSelecionada.value] ?? 'Ex: digite o modelo...'
})

// Sync externo
watch(() => props.modelValue, (v) => {
  if (!v) {
    marcaSelecionada.value = ''
    marcaBusca.value = ''
    limparModelo()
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
