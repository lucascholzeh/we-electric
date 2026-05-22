<template>
  <div class="flex flex-col gap-4">

    <!-- ── 1. Marca ── -->
    <div>
      <label class="block text-mono-label text-gray-400 mb-2">Marca</label>
      <SelectMarcaCombustao
        :model-value="marca"
        :marcas="marcas"
        :has-error="!!erro && !marca"
        placeholder="Selecione a marca do novo veículo"
        @update:model-value="aoSelecionarMarca"
      />
    </div>

    <!-- ── 2. Modelo + Ano (após marca) ── -->
    <Transition name="slide-down">
      <div v-if="marca" class="flex gap-2 items-start">
        <!-- Modelo: dropdown digitável -->
        <div class="relative flex-1 min-w-0" @focusout="aoSairContainerModelo">
          <label class="block text-mono-label text-gray-400 mb-2">Modelo</label>
          <div class="relative">
            <button
              type="button"
              :aria-expanded="modeloAberto"
              aria-haspopup="listbox"
              :disabled="modelos.length === 0"
              class="w-full min-h-[48px] pl-4 pr-10 rounded-lg bg-surface2 border
                     text-left font-body text-sm
                     focus:outline-none focus:ring-2 focus:ring-primary/60 focus:border-primary/40
                     transition-colors duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              :class="[
                erro && marca && !grupoSelecionado ? 'border-red-500/60' : 'border-surface3 hover:border-surface-line',
                grupoSelecionado ? 'text-off-white' : 'text-gray-500',
              ]"
              @click="alternarDropdownModelo"
            >
              <span class="block truncate">
                {{ grupoSelecionado ? grupoSelecionado.nomeExibicao : (modelos.length === 0 ? 'Sem modelos disponíveis' : 'Escolha um modelo') }}
              </span>
            </button>

            <button
              v-if="grupoSelecionado"
              type="button"
              @mousedown.prevent="limpar"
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
              viewBox="0 0 20 20" fill="currentColor"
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
                  ref="buscaRef"
                  v-model="busca"
                  type="text"
                  placeholder="Pesquisar modelo..."
                  autocomplete="off"
                  class="w-full pl-9 pr-3 py-2.5 bg-transparent border-0 text-off-white text-sm
                         font-body placeholder-gray-500 focus:outline-none focus:ring-0"
                  @keydown.down.prevent="moverFoco(1)"
                  @keydown.up.prevent="moverFoco(-1)"
                  @keydown.enter.prevent="confirmarFoco"
                  @keydown.escape.prevent="fecharDropdown"
                />
              </div>

              <ul
                ref="listaRef"
                role="listbox"
                class="overflow-y-auto"
                style="max-height: calc(6 * 2.75rem);"
              >
                <li v-if="gruposFiltrados.length === 0"
                    class="px-4 py-3 font-body text-sm text-gray-500 text-center">
                  Nenhum modelo encontrado.
                </li>
                <li
                  v-for="(g, i) in gruposFiltrados"
                  :key="g.chave"
                  role="option"
                  :aria-selected="i === foco"
                  class="px-4 cursor-pointer font-body text-sm flex items-center
                         transition-colors duration-100 border-b border-surface3/30 last:border-b-0"
                  style="min-height: 2.75rem;"
                  :class="i === foco ? 'bg-surface3/70 text-primary' : 'text-off-white hover:bg-surface3/50'"
                  @mousedown.prevent="selecionarGrupo(g)"
                  @mouseenter="foco = i"
                >
                  <span class="truncate flex-1">{{ g.nomeExibicao }}</span>
                </li>
              </ul>

              <!-- Rodapé com contagem (quando há mais que 6 itens) -->
              <div
                v-if="gruposFiltrados.length > 6"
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
            <option v-for="opt in anosDisponiveis" :key="opt.id" :value="opt.id">
              {{ opt.ano || '—' }}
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

    <p v-if="erro" class="font-body text-xs text-red-400">{{ erro }}</p>
    <p v-if="marca && modelos.length === 0" class="font-body text-xs text-gray-500 leading-relaxed">
      Não há modelos cadastrados para essa marca no modo selecionado.
    </p>
  </div>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import SelectMarcaCombustao from './SelectMarcaCombustao.vue'

const props = defineProps({
  marca: { type: String, default: '' },
  modeloId: { type: [String, Number], default: '' },
  marcas: { type: Array, default: () => [] },
  modelos: { type: Array, default: () => [] },
  erro: { type: String, default: '' },
})

const emit = defineEmits(['update:marca', 'update:modeloId'])

const modeloAberto = ref(false)
const busca = ref('')
const foco = ref(0)
const buscaRef = ref(null)
const listaRef = ref(null)
const grupoSelecionado = ref(null)
const anoSelecionado = ref('')

// Remove o prefixo da marca no início do nome ao exibir
function nomeSemMarca(modelo) {
  const nome = String(modelo.nome || '').trim()
  const marca = String(modelo.marca || '').trim()
  const padrao = new RegExp(`^${marca}\\s+`, 'i')
  return nome.replace(padrao, '').trim() || nome
}

// Chave do grupo: nome do modelo sem ano. Como o `nome` dos veículos elétricos
// já vem completo (ex: "AUDI A3 Sedan 2.0 TFSi"), usamos esse nome como chave.
function chaveModelo(m) {
  return nomeSemMarca(m).toLowerCase()
}

// Agrupa modelos pela chave: cada nome único vira UM grupo, com lista de
// registros (cada registro = um ano).
const grupos = computed(() => {
  const mapa = new Map()
  for (const m of props.modelos) {
    const chave = chaveModelo(m)
    if (!chave) continue
    if (!mapa.has(chave)) {
      mapa.set(chave, {
        chave,
        nomeExibicao: `${m.marca || props.marca} ${nomeSemMarca(m)}`.trim(),
        registros: [],
      })
    }
    mapa.get(chave).registros.push(m)
  }
  return [...mapa.values()].sort((a, b) =>
    a.nomeExibicao.localeCompare(b.nomeExibicao, 'pt-BR'),
  )
})

const gruposFiltrados = computed(() => {
  const q = busca.value.trim().toLowerCase()
  if (!q) return grupos.value
  return grupos.value.filter((g) => g.nomeExibicao.toLowerCase().includes(q))
})

const anosDisponiveis = computed(() => {
  if (!grupoSelecionado.value) return []
  return [...grupoSelecionado.value.registros].sort((a, b) => (b.ano ?? 0) - (a.ano ?? 0))
})

watch(gruposFiltrados, () => { foco.value = 0 })

watch(() => props.modeloId, (novoId) => {
  if (novoId == null || novoId === '') {
    grupoSelecionado.value = null
    anoSelecionado.value = ''
    return
  }
  // Encontra o registro e o grupo correspondente
  const reg = props.modelos.find((m) => m.id === novoId)
  if (!reg) return
  const chave = chaveModelo(reg)
  const g = grupos.value.find((x) => x.chave === chave)
  if (g) {
    grupoSelecionado.value = g
    anoSelecionado.value = novoId
  }
}, { immediate: true })

watch(() => props.marca, (nova, antiga) => {
  if (nova !== antiga) {
    grupoSelecionado.value = null
    anoSelecionado.value = ''
    busca.value = ''
  }
})

function aoSelecionarMarca(novaMarca) {
  emit('update:marca', novaMarca)
}

async function alternarDropdownModelo() {
  if (props.modelos.length === 0) return
  modeloAberto.value = !modeloAberto.value
  if (modeloAberto.value) {
    busca.value = ''
    foco.value = 0
    await nextTick()
    buscaRef.value?.focus()
  }
}

function fecharDropdown() {
  modeloAberto.value = false
  busca.value = ''
  foco.value = 0
}

function aoSairContainerModelo(event) {
  if (!event.currentTarget.contains(event.relatedTarget)) {
    fecharDropdown()
  }
}

function moverFoco(delta) {
  const total = gruposFiltrados.value.length
  if (!total) return
  foco.value = (foco.value + delta + total) % total
  nextTick(() => {
    const ul = listaRef.value
    if (!ul) return
    const item = ul.children[foco.value]
    item?.scrollIntoView?.({ block: 'nearest' })
  })
}

function confirmarFoco() {
  const alvo = gruposFiltrados.value[foco.value]
  if (alvo) selecionarGrupo(alvo)
}

function selecionarGrupo(g) {
  grupoSelecionado.value = g
  fecharDropdown()
  // Auto-seleciona o ano mais recente
  const anos = [...g.registros].sort((a, b) => (b.ano ?? 0) - (a.ano ?? 0))
  if (anos.length > 0) {
    anoSelecionado.value = anos[0].id
    emit('update:modeloId', anos[0].id)
  }
}

function aoMudarAno() {
  emit('update:modeloId', anoSelecionado.value)
}

function limpar() {
  grupoSelecionado.value = null
  anoSelecionado.value = ''
  busca.value = ''
  emit('update:modeloId', '')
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
