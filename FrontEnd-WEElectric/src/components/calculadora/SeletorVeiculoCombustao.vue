<template>
  <div class="flex flex-col gap-4">

    <!-- ── 1. Select de marca (todas as marcas, dropdown limitado a 10 + busca) ── -->
    <div>
      <label class="block text-mono-label text-gray-400 mb-2">Marca</label>
      <SelectMarcaCombustao
        :model-value="marcaSelecionada"
        :marcas="todasMarcas"
        :carregando="carregandoMarcas"
        :has-error="!!props.erro && !marcaSelecionada"
        placeholder="Selecione a marca do seu veículo"
        @update:model-value="selecionarMarca"
      />
    </div>

    <!-- ── 2. Modelo + Ano lado a lado (após marca) ── -->
    <Transition name="slide-down">
      <div v-if="marcaSelecionada" class="flex gap-2 items-start">
        <!-- Modelo: dropdown digitável + busca AutoData de fallback -->
        <div class="relative flex-1 min-w-0" @focusout="aoSairContainerModelo">
          <label class="block text-mono-label text-gray-400 mb-2">Modelo</label>
          <div class="relative">
            <button
              ref="modeloBotaoRef"
              type="button"
              :aria-expanded="modeloAberto"
              aria-haspopup="listbox"
              class="w-full min-h-[48px] pl-4 pr-10 rounded-lg bg-surface2 border
                     text-left font-body text-sm
                     focus:outline-none focus:ring-2 focus:ring-primary/60 focus:border-primary/40
                     transition-colors duration-150 cursor-pointer"
              :class="[
                props.erro && marcaSelecionada && !modeloSelecionado ? 'border-red-500/60' : 'border-surface3 hover:border-surface-line',
                modeloSelecionado ? 'text-off-white' : 'text-gray-500',
              ]"
              @click="alternarDropdownModelo"
            >
              <span class="block truncate">
                {{ modeloSelecionado ? modeloSelecionado.nomeExibicao : placeholderModelo }}
              </span>
            </button>

            <button
              v-if="modeloSelecionado"
              type="button"
              @mousedown.prevent="limparModelo"
              class="absolute right-9 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300
                     transition-colors p-1 rounded flex items-center justify-center"
              aria-label="Limpar modelo"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/>
              </svg>
            </button>

            <svg
              class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 transition-transform duration-200"
              :class="{ 'rotate-180': modeloAberto }"
              viewBox="0 0 20 20"
              fill="currentColor"
              aria-hidden="true"
            >
              <path fill-rule="evenodd"
                d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
                clip-rule="evenodd"/>
            </svg>
          </div>

          <Transition name="dropdown">
            <div
              v-if="modeloAberto"
              class="absolute z-40 mt-1 w-full bg-surface2 border border-surface3 rounded-lg shadow-xl overflow-hidden"
            >
              <!-- Campo de busca -->
              <div class="relative border-b border-surface3/70 bg-surface/40">
                <svg
                  class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 pointer-events-none"
                  fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2"
                >
                  <path stroke-linecap="round" stroke-linejoin="round"
                    d="M21 21l-4.35-4.35M11 18a7 7 0 100-14 7 7 0 000 14z"/>
                </svg>
                <input
                  ref="modeloBuscaRef"
                  v-model="modeloBusca"
                  type="text"
                  :placeholder="placeholderModelo"
                  autocomplete="off"
                  class="w-full pl-9 pr-3 py-2.5 bg-transparent border-0 text-off-white text-sm
                         font-body placeholder-gray-500 focus:outline-none focus:ring-0"
                  @input="onModeloInput"
                  @keydown.down.prevent="moverFocoModelo(1)"
                  @keydown.up.prevent="moverFocoModelo(-1)"
                  @keydown.enter.prevent="confirmarModelo"
                  @keydown.escape.prevent="fecharModelo"
                />
              </div>

              <!-- Lista de modelos agrupados -->
              <ul
                ref="modeloListaRef"
                role="listbox"
                class="overflow-y-auto"
                style="max-height: calc(10 * 2.75rem);"
              >
                <li v-if="carregandoModelos"
                    class="px-4 py-3 font-body text-sm text-gray-500 text-center flex items-center justify-center gap-2">
                  <svg class="w-4 h-4 text-primary animate-spin shrink-0" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                  </svg>
                  Buscando modelos...
                </li>

                <li v-else-if="gruposFiltrados.length === 0 && modeloBusca.length >= 2"
                    class="px-4 py-3 font-body text-sm text-gray-500 text-center">
                  Nenhum modelo encontrado.
                  <button
                    type="button"
                    class="block w-full mt-2 text-primary hover:underline font-body text-sm"
                    @mousedown.prevent="buscarNaAutoData"
                  >
                    Buscar "{{ modeloBusca }}" na AutoData →
                  </button>
                </li>

                <li v-else-if="gruposFiltrados.length === 0"
                    class="px-4 py-3 font-body text-sm text-gray-500 text-center">
                  Digite ao menos 2 caracteres para buscar.
                </li>

                <li
                  v-for="(g, i) in gruposFiltrados"
                  :key="g.chave"
                  role="option"
                  :aria-selected="i === foco"
                  class="px-4 cursor-pointer font-body text-sm flex items-center gap-3
                         transition-colors duration-100 border-b border-surface3/30 last:border-b-0"
                  style="min-height: 2.75rem;"
                  :class="i === foco ? 'bg-surface3/70 text-primary' : 'text-off-white hover:bg-surface3/50'"
                  @mousedown.prevent="selecionarGrupo(g)"
                  @mouseenter="foco = i"
                >
                  <span
                    class="shrink-0 w-1.5 h-1.5 rounded-full"
                    :class="g.fonte === 'autodata' ? 'bg-orange-400/80' : 'bg-primary/80'"
                    :title="g.fonte === 'autodata' ? 'AutoData (online)' : 'Cache local'"
                  />
                  <span class="truncate flex-1">{{ g.nomeExibicao }}</span>
                </li>
              </ul>
            </div>
          </Transition>
        </div>

        <!-- Ano (estilo Compare) -->
        <label class="relative shrink-0 w-[92px]">
          <span class="block text-mono-label text-gray-400 mb-2">Ano</span>
          <select
            v-model="anoSelecionado"
            :disabled="!modeloSelecionadoBase"
            class="select-ano w-full min-h-[48px] pl-3 pr-8 rounded-lg bg-surface2 border border-surface3
                   text-off-white font-body text-sm
                   focus:outline-none focus:ring-2 focus:ring-primary/60 focus:border-primary/40
                   disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            @change="aoMudarAno"
          >
            <option value="" disabled>—</option>
            <option
              v-for="opt in anosDisponiveis"
              :key="opt.chave"
              :value="opt.chave"
            >
              {{ opt.label }}
            </option>
          </select>
          <svg
            class="pointer-events-none absolute right-2.5 bottom-3.5 w-3.5 h-3.5 text-gray-400"
            viewBox="0 0 20 20" fill="currentColor"
          >
            <path fill-rule="evenodd"
              d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
              clip-rule="evenodd"/>
          </svg>
        </label>
      </div>
    </Transition>

    <!-- Estado de confirmação (busca AutoData) -->
    <div v-if="confirmando" class="flex items-center gap-2">
      <svg class="w-3.5 h-3.5 text-primary animate-spin shrink-0" fill="none" viewBox="0 0 24 24">
        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/>
        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
      </svg>
      <span class="font-body text-xs text-gray-500">Buscando dados de consumo na AutoData...</span>
    </div>

    <p v-if="erroSelecao" class="font-body text-xs text-red-400">{{ erroSelecao }}</p>
    <p v-if="props.erro" class="font-body text-xs text-red-400">{{ props.erro }}</p>
  </div>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import SelectMarcaCombustao from './SelectMarcaCombustao.vue'
import {
  listarMarcasCombustao,
  listarModelosCombustaoBanco,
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
const marcaSelecionada = ref('')

async function carregarMarcas() {
  carregandoMarcas.value = true
  try {
    const m = await listarMarcasCombustao()
    todasMarcas.value = m
  } catch (e) {
    console.error('Erro ao carregar marcas:', e)
  } finally {
    carregandoMarcas.value = false
  }
}
carregarMarcas()

async function selecionarMarca(marca) {
  if (marca === marcaSelecionada.value) return
  marcaSelecionada.value = marca
  // Limpar seleção anterior de modelo/ano
  modelosBanco.value = []
  modeloSelecionadoBase.value = null
  modeloSelecionado.value = null
  anoSelecionado.value = ''
  modeloBusca.value = ''
  emit('update:modelValue', null)
  await nextTick()
  // Pré-popular dropdown com modelos do banco para essa marca
  preCarregarModelosBanco()
}

// ── Modelos ───────────────────────────────────────────────────────────────────
const modelosBanco = ref([])           // todos os registros (todos os anos) do banco para a marca
const modelosAutoData = ref([])        // resultados da última busca AutoData
const carregandoModelos = ref(false)
const modeloBusca = ref('')
const modeloAberto = ref(false)
const foco = ref(0)

// Modelo selecionado (grupo) — sem ano específico ainda
const modeloSelecionadoBase = ref(null)
// Modelo selecionado (com ano confirmado) — emitido para o pai
const modeloSelecionado = ref(null)
const anoSelecionado = ref('')

const confirmando = ref(false)
const erroSelecao = ref('')

const modeloBotaoRef = ref(null)
const modeloBuscaRef = ref(null)
const modeloListaRef = ref(null)

let debounceTimer = null

// Nome de exibição: usa `nome` do banco (já vem com prefixo) ou monta a partir de marca+modelo
function nomeExibicaoDe(registro) {
  if (registro.nome) return registro.nome
  const partes = [registro.marca || marcaSelecionada.value, registro.modelo, registro.versao]
    .filter(Boolean)
    .join(' ')
    .trim()
  return partes || '—'
}

// Chave estável para agrupar variações por modelo (sem o ano)
function chaveModelo(registro) {
  // Banco: usa `modelo_limpo` (já vem normalizado). AutoData: monta de modelo+versao.
  if (registro.modelo_limpo) return registro.modelo_limpo.toLowerCase()
  const k = [registro.modelo, registro.versao].filter(Boolean).join(' ').trim().toLowerCase()
  return k || nomeExibicaoDe(registro).toLowerCase()
}

// Agrupa modelos por chave — UMA entrada por modelo único (sem repetir por ano)
function agruparModelos(registros, fonte) {
  const mapa = new Map()
  for (const r of registros) {
    const chave = chaveModelo(r)
    if (!chave) continue
    if (!mapa.has(chave)) {
      mapa.set(chave, {
        chave,
        nomeExibicao: nomeExibicaoDe(r),
        fonte,
        registros: [],
      })
    }
    mapa.get(chave).registros.push(r)
  }
  return [...mapa.values()]
}

async function preCarregarModelosBanco() {
  if (!marcaSelecionada.value) return
  carregandoModelos.value = true
  try {
    const modelos = await listarModelosCombustaoBanco(marcaSelecionada.value, 100)
    modelosBanco.value = modelos
  } catch {
    modelosBanco.value = []
  } finally {
    carregandoModelos.value = false
  }
}

// Grupos baseados no que está disponível: prioriza banco; se busca não encontra, mostra AutoData
const gruposBanco = computed(() => agruparModelos(modelosBanco.value, 'banco'))
const gruposAutoData = computed(() => agruparModelos(modelosAutoData.value, 'autodata'))

const gruposFiltrados = computed(() => {
  const q = modeloBusca.value.trim().toLowerCase()
  if (!q) return gruposBanco.value
  // Filtra grupos do banco por substring no nome de exibição
  const locais = gruposBanco.value.filter((g) =>
    g.nomeExibicao.toLowerCase().includes(q),
  )
  if (locais.length > 0) return locais
  // Se nada local, mostra AutoData (atualizada via debounce em onModeloInput)
  return gruposAutoData.value
})

// Anos disponíveis para o grupo selecionado
const anosDisponiveis = computed(() => {
  if (!modeloSelecionadoBase.value) return []
  const registros = [...modeloSelecionadoBase.value.registros]
  registros.sort((a, b) => (b.ano ?? 0) - (a.ano ?? 0))
  return registros.map((r, i) => ({
    chave: r.autodata_id || `r${i}`,
    label: r.ano || '—',
    registro: r,
  }))
})

function placeholderModeloPorMarca() {
  const ex = {
    Audi: 'Ex: A3, Q3...',
    Bmw: 'Ex: 320i, X1...',
    Fiat: 'Ex: Pulse, Argo, Cronos...',
    Chevrolet: 'Ex: Onix, Tracker...',
    Toyota: 'Ex: Corolla, Hilux...',
    Volkswagen: 'Ex: Polo, T-Cross...',
    Hyundai: 'Ex: HB20, Creta...',
    Honda: 'Ex: City, Civic, HR-V...',
    Renault: 'Ex: Kwid, Duster...',
    Jeep: 'Ex: Renegade, Compass...',
    Ford: 'Ex: Ranger, Territory...',
    Kia: 'Ex: Stonic, Sportage...',
  }
  return ex[marcaSelecionada.value] ?? 'Digite o nome do modelo...'
}
const placeholderModelo = computed(() => placeholderModeloPorMarca())

async function alternarDropdownModelo() {
  modeloAberto.value = !modeloAberto.value
  if (modeloAberto.value) {
    foco.value = 0
    await nextTick()
    modeloBuscaRef.value?.focus()
  }
}

function fecharModelo() {
  modeloAberto.value = false
  foco.value = 0
}

function aoSairContainerModelo(event) {
  if (!event.currentTarget.contains(event.relatedTarget)) {
    fecharModelo()
  }
}

function onModeloInput() {
  foco.value = 0
  erroSelecao.value = ''
  clearTimeout(debounceTimer)

  // Sem texto ou só 1 char: mostra apenas o banco
  if (modeloBusca.value.trim().length < 2) {
    modelosAutoData.value = []
    return
  }

  // Verifica se banco já tem match local
  const q = modeloBusca.value.trim().toLowerCase()
  const localTem = gruposBanco.value.some((g) => g.nomeExibicao.toLowerCase().includes(q))
  if (localTem) {
    modelosAutoData.value = []
    return
  }

  // Sem match local: busca AutoData (debounce 400ms)
  debounceTimer = setTimeout(buscarNaAutoData, 400)
}

async function buscarNaAutoData() {
  if (modeloBusca.value.trim().length < 2 || !marcaSelecionada.value) return
  carregandoModelos.value = true
  try {
    const { modelos } = await buscarModelosCombustao(marcaSelecionada.value, modeloBusca.value)
    // Filtra para manter apenas itens da AutoData (sem consumo cadastrado),
    // já que os do banco já estão em modelosBanco.
    modelosAutoData.value = modelos.filter((m) => !m.consumo)
  } catch {
    modelosAutoData.value = []
  } finally {
    carregandoModelos.value = false
  }
}

function moverFocoModelo(delta) {
  const total = gruposFiltrados.value.length
  if (!total) return
  foco.value = (foco.value + delta + total) % total
  nextTick(() => {
    const ul = modeloListaRef.value
    if (!ul) return
    const item = ul.children[foco.value]
    if (item && typeof item.scrollIntoView === 'function') {
      item.scrollIntoView({ block: 'nearest' })
    }
  })
}

function confirmarModelo() {
  const alvo = gruposFiltrados.value[foco.value]
  if (alvo) selecionarGrupo(alvo)
}

async function selecionarGrupo(grupo) {
  modeloSelecionadoBase.value = grupo
  fecharModelo()
  modeloBusca.value = ''
  erroSelecao.value = ''

  // Se for grupo do banco com um único ano, seleciona automático.
  // Se múltiplos anos, pré-seleciona o mais recente.
  const anos = anosDisponiveis.value
  if (anos.length === 0) {
    modeloSelecionado.value = null
    anoSelecionado.value = ''
    emit('update:modelValue', null)
    return
  }
  anoSelecionado.value = anos[0].chave
  await aplicarAnoSelecionado()
}

function aoMudarAno() {
  aplicarAnoSelecionado()
}

async function aplicarAnoSelecionado() {
  const opt = anosDisponiveis.value.find((o) => o.chave === anoSelecionado.value)
  if (!opt) {
    modeloSelecionado.value = null
    emit('update:modelValue', null)
    return
  }
  const registro = opt.registro

  // Banco: já tem consumo → emitir direto
  if (registro.consumo != null && registro.id != null && !registro.modelo) {
    const completo = {
      ...registro,
      nomeExibicao: nomeExibicaoDe(registro),
    }
    modeloSelecionado.value = completo
    emit('update:modelValue', completo)
    return
  }

  // AutoData: precisa confirmar (busca consumo + grava no banco)
  const autodataId = registro.autodata_id ?? String(registro.id)
  confirmando.value = true
  try {
    const completo = await selecionarVeiculoCombustao(autodataId)
    if (!completo) throw new Error('Sem dados')
    completo.nomeExibicao = nomeExibicaoDe(completo)
    modeloSelecionado.value = completo
    emit('update:modelValue', completo)
  } catch {
    erroSelecao.value = 'Não foi possível obter dados de consumo para este veículo.'
    modeloSelecionado.value = null
    emit('update:modelValue', null)
  } finally {
    confirmando.value = false
  }
}

function limparModelo() {
  modeloSelecionadoBase.value = null
  modeloSelecionado.value = null
  anoSelecionado.value = ''
  modeloBusca.value = ''
  erroSelecao.value = ''
  modelosAutoData.value = []
  clearTimeout(debounceTimer)
  emit('update:modelValue', null)
}

// Sync externo
watch(() => props.modelValue, (v) => {
  if (!v) {
    marcaSelecionada.value = ''
    modelosBanco.value = []
    limparModelo()
  }
})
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
.slide-down-enter-active,
.slide-down-leave-active {
  transition: opacity 0.25s ease, transform 0.25s ease;
}
.slide-down-enter-from,
.slide-down-leave-to {
  opacity: 0;
  transform: translateY(-8px);
}
.select-ano {
  -webkit-appearance: none;
  -moz-appearance: none;
  appearance: none;
  cursor: pointer;
}
</style>
