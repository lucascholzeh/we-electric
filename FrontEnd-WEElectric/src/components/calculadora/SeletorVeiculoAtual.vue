<template>
  <div class="flex flex-col gap-4">

    <!-- ── 1. Marca ── -->
    <div>
      <label class="block text-mono-label text-gray-400 mb-2">Marca</label>
      <SelectMarcaCombustao
        :model-value="marcaSelecionada"
        :marcas="todasMarcas"
        :has-error="!!props.erro && !marcaSelecionada"
        placeholder="Selecione a marca do seu veículo"
        @update:model-value="selecionarMarca"
      />
    </div>

    <!-- ── 2. Modelo + Ano lado a lado ── -->
    <Transition name="slide-down">
      <div v-if="marcaSelecionada" class="flex gap-2 items-start">
        <!-- Modelo: dropdown digitável -->
        <div class="relative flex-1 min-w-0" @focusout="aoSairContainerModelo">
          <label class="block text-mono-label text-gray-400 mb-2">Modelo</label>
          <div class="relative">
            <button
              type="button"
              :aria-expanded="modeloAberto"
              aria-haspopup="listbox"
              class="w-full min-h-[48px] pl-4 pr-10 rounded-lg bg-surface2 border
                     text-left font-body text-sm
                     focus:outline-none focus:ring-2 focus:ring-primary/60 focus:border-primary/40
                     transition-colors duration-150 cursor-pointer"
              :class="[
                props.erro && marcaSelecionada && !grupoSelecionado ? 'border-red-500/60' : 'border-surface3 hover:border-surface-line',
                grupoSelecionado ? 'text-off-white' : 'text-gray-500',
              ]"
              @click="alternarDropdownModelo"
            >
              <span class="block truncate">
                {{ grupoSelecionado ? grupoSelecionado.nomeExibicao : placeholderModelo }}
              </span>
            </button>

            <button
              v-if="grupoSelecionado"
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

              <ul
                ref="modeloListaRef"
                role="listbox"
                class="overflow-y-auto"
                style="max-height: calc(6 * 2.75rem);"
              >
                <li v-if="carregandoAutoData"
                    class="px-4 py-3 font-body text-sm text-gray-500 text-center flex items-center justify-center gap-2">
                  <svg class="w-4 h-4 text-primary animate-spin shrink-0" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                  </svg>
                  Buscando na AutoData...
                </li>

                <li v-else-if="gruposFiltrados.length === 0 && modeloBusca.length >= 2"
                    class="px-4 py-3 font-body text-sm text-gray-500 text-center">
                  Nenhum modelo encontrado no banco.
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
                    :class="g.fonte === 'autodata' ? 'bg-orange-400/80' : badgeCorPorTipo(g.tipo)"
                    :title="g.fonte === 'autodata' ? 'AutoData (online)' : `Tipo: ${g.tipo}`"
                  />
                  <span class="truncate flex-1">{{ g.nomeExibicao }}</span>
                  <span
                    v-if="g.tipo && g.fonte !== 'autodata'"
                    class="shrink-0 text-mono-label tracking-wider opacity-70"
                    :class="textoCorPorTipo(g.tipo)"
                  >
                    {{ labelTipo(g.tipo) }}
                  </span>
                </li>
              </ul>

              <!-- Rodapé com contagem (quando há mais que 6 itens) -->
              <div
                v-if="!carregandoAutoData && gruposFiltrados.length > 6"
                class="px-3 py-2 bg-surface/40 border-t border-surface3/70 text-mono-label text-gray-500 text-center"
              >
                {{ gruposFiltrados.length }} modelos — role ou pesquise
              </div>
            </div>
          </Transition>
        </div>

        <!-- Ano -->
        <label class="relative shrink-0 w-[92px]">
          <span class="block text-mono-label text-gray-400 mb-2">Ano</span>
          <select
            v-model="anoSelecionado"
            :disabled="!grupoSelecionado"
            class="select-ano w-full min-h-[48px] pl-3 pr-8 rounded-lg bg-surface2 border border-surface3
                   text-off-white font-body text-sm
                   focus:outline-none focus:ring-2 focus:ring-primary/60 focus:border-primary/40
                   disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            @change="aoMudarAno"
          >
            <option value="" disabled>—</option>
            <option v-for="opt in anosDisponiveis" :key="opt.chave" :value="opt.chave">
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
  buscarModelosCombustao,
  selecionarVeiculoCombustao,
} from '@/services/veiculosService.js'

const props = defineProps({
  modelValue: { type: Object, default: null },
  // Pool completo de veículos do banco (já carregado pelo composable),
  // contendo combustão / elétrico / híbrido com `consumoKwh` e `consumoL`.
  veiculos: { type: Array, default: () => [] },
  erro: { type: String, default: '' },
})
const emit = defineEmits(['update:modelValue', 'limpar'])

// Canoniza nome de marca (Title Case com aliases)
const ALIASES_MARCA = {
  'caoa chery':  'CAOA Chery',
  'chery':       'Chery',
  'gwm':         'GWM',
  'byd':         'BYD',
  'bmw':         'BMW',
  'gac':         'GAC',
  'mini':        'MINI',
  'land-rover':  'Land Rover',
  'land rover':  'Land Rover',
}
function canonizar(marca) {
  if (!marca) return ''
  const key = marca.toLowerCase().trim()
  if (ALIASES_MARCA[key]) return ALIASES_MARCA[key]
  return marca
    .toLowerCase()
    .replace(/(?:^|\s|-)\S/g, (c) => c.toUpperCase())
    .trim()
}

// ── Marcas (derivadas dos veículos do banco) ─────────────────────────────────
const todasMarcas = computed(() => {
  const set = new Set()
  props.veiculos.forEach((v) => {
    const c = canonizar(v.marca)
    if (c) set.add(c)
  })
  return [...set].sort((a, b) => a.localeCompare(b, 'pt-BR'))
})

const marcaSelecionada = ref('')

function selecionarMarca(marca) {
  if (marca === marcaSelecionada.value) return
  marcaSelecionada.value = marca
  modelosAutoData.value = []
  grupoSelecionado.value = null
  anoSelecionado.value = ''
  modeloBusca.value = ''
  emit('update:modelValue', null)
}

// ── Modelos ───────────────────────────────────────────────────────────────────
const modeloBusca = ref('')
const modeloAberto = ref(false)
const foco = ref(0)

// Veículos do banco filtrados pela marca selecionada
const veiculosDaMarca = computed(() => {
  if (!marcaSelecionada.value) return []
  return props.veiculos.filter((v) => canonizar(v.marca) === marcaSelecionada.value)
})

// Remove o prefixo da marca do nome para uso como modelo "limpo"
function nomeSemMarca(v) {
  const nome = String(v.nome || '').trim()
  const marca = String(v.marca || '').trim()
  const padrao = new RegExp(`^${marca}\\s+`, 'i')
  return nome.replace(padrao, '').trim() || nome
}

function chaveGrupo(v) {
  return nomeSemMarca(v).toLowerCase()
}

// Agrupa veículos do banco por (modelo sem ano), preservando todos os anos no grupo
const gruposBanco = computed(() => {
  const mapa = new Map()
  for (const v of veiculosDaMarca.value) {
    const chave = chaveGrupo(v)
    if (!chave) continue
    if (!mapa.has(chave)) {
      mapa.set(chave, {
        chave,
        nomeExibicao: `${marcaSelecionada.value} ${nomeSemMarca(v)}`.trim(),
        tipo: v.combustivel,
        fonte: 'banco',
        registros: [],
      })
    }
    mapa.get(chave).registros.push(v)
  }
  return [...mapa.values()].sort((a, b) =>
    a.nomeExibicao.localeCompare(b.nomeExibicao, 'pt-BR'),
  )
})

// AutoData (fallback quando nada local encontra)
const modelosAutoData = ref([])
const carregandoAutoData = ref(false)

const gruposAutoData = computed(() => {
  const mapa = new Map()
  for (const r of modelosAutoData.value) {
    const chave = [r.modelo, r.versao].filter(Boolean).join(' ').toLowerCase()
    if (!chave) continue
    if (!mapa.has(chave)) {
      mapa.set(chave, {
        chave: `ad:${chave}`,
        nomeExibicao: `${r.marca || marcaSelecionada.value} ${[r.modelo, r.versao].filter(Boolean).join(' ')}`.trim(),
        tipo: 'combustao',
        fonte: 'autodata',
        registros: [],
      })
    }
    mapa.get(chave).registros.push(r)
  }
  return [...mapa.values()]
})

const gruposFiltrados = computed(() => {
  const q = modeloBusca.value.trim().toLowerCase()
  if (!q) return gruposBanco.value
  const locais = gruposBanco.value.filter((g) => g.nomeExibicao.toLowerCase().includes(q))
  if (locais.length > 0) return locais
  return gruposAutoData.value
})

const placeholderModelo = computed(() => 'Digite o nome do modelo...')

// ── Seleção ───────────────────────────────────────────────────────────────────
const grupoSelecionado = ref(null)
const anoSelecionado = ref('')
const confirmando = ref(false)
const erroSelecao = ref('')

const modeloBuscaRef = ref(null)
const modeloListaRef = ref(null)

let debounceTimer = null

// Helpers visuais para os badges por tipo (bg dot + texto)
function badgeCorPorTipo(tipo) {
  if (tipo === 'eletrico') return 'bg-primary/90'
  if (tipo === 'hibrido') return 'bg-yellow-300/90'
  return 'bg-orange-400/80'
}
function textoCorPorTipo(tipo) {
  if (tipo === 'eletrico') return 'text-primary/70'
  if (tipo === 'hibrido') return 'text-yellow-300/70'
  return 'text-orange-400/70'
}
function labelTipo(tipo) {
  if (tipo === 'eletrico') return 'ELÉT'
  if (tipo === 'hibrido') return 'HÍBR'
  return 'COMB'
}

// Anos disponíveis para o grupo selecionado
const anosDisponiveis = computed(() => {
  if (!grupoSelecionado.value) return []
  return [...grupoSelecionado.value.registros]
    .sort((a, b) => (b.ano ?? 0) - (a.ano ?? 0))
    .map((r) => ({
      chave: r.id != null ? `id:${r.id}` : (r.autodata_id || `r:${r.modelo}-${r.ano}`),
      label: r.ano || '—',
      registro: r,
    }))
})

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

  if (modeloBusca.value.trim().length < 2) {
    modelosAutoData.value = []
    return
  }

  // Verifica se já há match no banco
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
  carregandoAutoData.value = true
  try {
    const { modelos } = await buscarModelosCombustao(marcaSelecionada.value, modeloBusca.value)
    modelosAutoData.value = modelos.filter((m) => !m.consumo)
  } catch {
    modelosAutoData.value = []
  } finally {
    carregandoAutoData.value = false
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
    item?.scrollIntoView?.({ block: 'nearest' })
  })
}

function confirmarModelo() {
  const alvo = gruposFiltrados.value[foco.value]
  if (alvo) selecionarGrupo(alvo)
}

async function selecionarGrupo(grupo) {
  grupoSelecionado.value = grupo
  fecharModelo()
  modeloBusca.value = ''
  erroSelecao.value = ''

  const anos = anosDisponiveis.value
  if (anos.length === 0) {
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
    emit('update:modelValue', null)
    return
  }
  const registro = opt.registro

  // Banco: registro já tem `consumoKwh` ou `consumoL` + tudo pronto
  if (registro.id != null && registro.combustivel) {
    const completo = {
      ...registro,
      // Compat: alguns componentes esperam consumo_cidade/consumo_estrada
      // (vindos da API de combustão). Não temos no veículo da listagem geral,
      // então deixamos os campos derivados como aproximação.
      nomeExibicao: `${marcaSelecionada.value} ${nomeSemMarca(registro)}`.trim(),
    }
    emit('update:modelValue', completo)
    return
  }

  // AutoData: precisa confirmar (busca consumo + grava no banco)
  const autodataId = registro.autodata_id ?? String(registro.id)
  confirmando.value = true
  try {
    const completo = await selecionarVeiculoCombustao(autodataId)
    if (!completo) throw new Error('Sem dados')
    // Normalizar p/ shape do banco (consumo é o médio combustão)
    const normalizado = {
      id: `comb:${completo.id}`,
      nome: completo.nome,
      marca: completo.marca,
      combustivel: 'combustao',
      consumoKwh: null,
      consumoL: completo.consumo,
      consumo: completo.consumo,
      consumo_cidade: completo.consumo_cidade,
      consumo_estrada: completo.consumo_estrada,
      ano: completo.ano,
      autodata_id: completo.autodata_id,
      nomeExibicao: `${marcaSelecionada.value} ${nomeSemMarca({ nome: completo.nome, marca: completo.marca })}`.trim(),
    }
    emit('update:modelValue', normalizado)
  } catch {
    erroSelecao.value = 'Não foi possível obter dados de consumo para este veículo.'
    emit('update:modelValue', null)
  } finally {
    confirmando.value = false
  }
}

function limparModelo() {
  grupoSelecionado.value = null
  anoSelecionado.value = ''
  modeloBusca.value = ''
  modelosAutoData.value = []
  erroSelecao.value = ''
  clearTimeout(debounceTimer)
  emit('update:modelValue', null)
}

// Sync externo
watch(() => props.modelValue, (v) => {
  if (!v) {
    marcaSelecionada.value = ''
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
