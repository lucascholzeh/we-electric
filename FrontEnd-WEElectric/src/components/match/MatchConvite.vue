<template>
  <!-- Convite flutuante do Match: card expandido ou pílula minimizada no canto -->
  <Transition name="convite" mode="out-in">
    <aside
      v-if="visivel && estado === 'aberto'"
      key="card"
      class="convite fixed z-40 right-4 bottom-4 md:right-6 md:bottom-6
             w-[min(calc(100vw-2rem),20rem)] sm:w-[26rem] overflow-hidden
             rounded-2xl bg-surface/95 backdrop-blur-md border border-surface3
             shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)]"
      aria-label="Convite para o Match"
      @keydown.esc="minimizar"
    >
      <!-- Fundo: mesh + grid blueprint -->
      <div class="absolute inset-0 bg-mesh-primary opacity-70 pointer-events-none" aria-hidden="true" />
      <div class="absolute inset-0 bg-blueprint opacity-60 pointer-events-none" aria-hidden="true" />

      <!-- Linha de energia percorrendo o topo -->
      <span class="absolute inset-x-0 top-0 h-px overflow-hidden" aria-hidden="true">
        <span class="block h-full w-full bg-gradient-to-r from-transparent via-primary to-transparent animate-sweep motion-reduce:animate-none" />
      </span>

      <div class="relative p-4 sm:p-5">
        <div class="flex items-start justify-between gap-3 mb-1 sm:mb-2">
          <p class="text-mono-label text-primary flex items-center gap-2 pt-1">
            <span class="relative flex w-2 h-2" aria-hidden="true">
              <span class="absolute inset-0 rounded-full bg-primary opacity-60 animate-ping motion-reduce:hidden" />
              <span class="relative w-2 h-2 rounded-full bg-primary" />
            </span>
            Match · 7 perguntas
          </p>

          <button
            type="button"
            class="-mt-2 -mr-2 w-11 h-11 shrink-0 inline-flex items-center justify-center rounded-full
                   text-gray-400 hover:text-off-white hover:bg-surface2 transition-colors duration-200
                   focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label="Minimizar convite do Match"
            @click="minimizar"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <path d="M2.5 7h9" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" />
            </svg>
          </button>
        </div>

        <!-- Mobile: versão compacta até o toque, para não cobrir a página -->
        <button
          v-if="!expandido"
          type="button"
          class="sm:hidden w-full min-h-[44px] flex items-center justify-between gap-3 text-left
                 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg"
          :aria-expanded="false"
          @click="expandido = true"
        >
          <span class="font-heading font-extrabold text-off-white text-base leading-tight tracking-[-0.02em]">
            Descubra seu novo<br />
            <span class="text-primary">veículo ideal</span>
          </span>
          <span
            class="shrink-0 w-9 h-9 rounded-full bg-primary text-dark inline-flex items-center justify-center font-heading font-bold"
            aria-hidden="true"
          >→</span>
        </button>

        <div :class="expandido ? 'block' : 'hidden sm:block'">
          <p class="font-heading font-extrabold text-off-white text-xl sm:text-[1.375rem] leading-[1.05] tracking-[-0.03em] mb-1">
            Descubra seu novo <span class="text-primary">veículo ideal</span>
          </p>
          <p class="font-body text-sm text-gray-400 leading-relaxed mb-3 sm:mb-4">
            O que mais pesa na sua escolha?
          </p>

          <!-- Primeira pergunta do Match já respondida aqui (pré-preenche ?prioridade=).
               Mobile: grade 2×2. Desktop: linha única para reduzir a altura do card. -->
          <ul class="grid grid-cols-2 gap-2 sm:flex sm:gap-1.5 mb-1 sm:mb-3">
            <li
              v-for="(opcao, i) in PRIORIDADES"
              :key="opcao.value"
              class="chip-entrada sm:flex-auto"
              :style="{ animationDelay: `${140 + i * 50}ms` }"
            >
              <router-link
                :to="{ name: 'match', query: { prioridade: opcao.value } }"
                class="flex items-center justify-center min-h-[44px] px-3 sm:px-2 rounded-xl
                       border border-surface-line bg-dark/40
                       font-body text-[13px] sm:text-[12px] font-medium text-gray-200 whitespace-nowrap
                       hover:border-primary hover:text-primary hover:bg-primary/5
                       active:scale-[0.97] transition duration-200
                       focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                @click="minimizar"
              >
                {{ opcao.label }}
              </router-link>
            </li>
          </ul>

          <router-link
            :to="{ name: 'match' }"
            class="group inline-flex items-center gap-2 min-h-[44px]
                   font-mono text-[11px] uppercase tracking-[0.18em] text-off-white/80
                   hover:text-primary transition-colors duration-200
                   focus:outline-none focus-visible:text-primary"
            @click="minimizar"
          >
            Fazer o Match completo
            <span class="inline-block transition-transform duration-200 group-hover:translate-x-1">→</span>
          </router-link>
        </div>
      </div>
    </aside>

    <button
      v-else-if="visivel && estado === 'minimizado'"
      key="pilula"
      type="button"
      class="convite group fixed z-40 right-4 bottom-4 md:right-6 md:bottom-6
             inline-flex items-center gap-2.5 h-12 pl-4 pr-5 rounded-full
             bg-surface/95 backdrop-blur-md border border-surface3 hover:border-primary/60
             shadow-[0_16px_40px_-16px_rgba(0,0,0,0.85)] transition-colors duration-200
             focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      aria-label="Match: abrir convite"
      :aria-expanded="false"
      @click="abrir"
    >
      <span class="relative flex w-2 h-2" aria-hidden="true">
        <span class="absolute inset-0 rounded-full bg-primary opacity-60 animate-ping motion-reduce:hidden" />
        <span class="relative w-2 h-2 rounded-full bg-primary" />
      </span>
      <span class="font-heading font-bold text-[13px] uppercase tracking-[0.1em] text-off-white group-hover:text-primary transition-colors duration-200">
        Match
      </span>
      <span class="hidden sm:inline font-mono text-[10px] uppercase tracking-[0.15em] text-gray-400">
        Top 3
      </span>
    </button>
  </Transition>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute } from 'vue-router'

const CHAVE_STORAGE = 'we_electric_match_convite'
const ATRASO_PRIMEIRA_EXIBICAO_MS = 2000
const ROTAS_OCULTAS = ['match', 'login', 'perfil', 'area-condutor']

const PRIORIDADES = [
  { value: 'economia', label: 'Economia' },
  { value: 'conforto', label: 'Conforto' },
  { value: 'performance', label: 'Performance' },
  { value: 'sustentabilidade', label: 'Sustentabilidade' },
]

function lerEstadoSalvo() {
  try {
    const salvo = sessionStorage.getItem(CHAVE_STORAGE)
    return salvo === 'aberto' || salvo === 'minimizado' ? salvo : null
  } catch {
    return null
  }
}

function salvarEstado(valor) {
  try {
    sessionStorage.setItem(CHAVE_STORAGE, valor)
  } catch {
    // storage indisponível (aba anônima, bloqueio) — segue só em memória
  }
}

// Estado no escopo do módulo: cada view monta o próprio DefaultLayout,
// então o convite é recriado a cada navegação e precisa lembrar onde parou.
// 'pendente' | 'aberto' | 'minimizado'
const estado = ref(lerEstadoSalvo() ?? 'pendente')

function definirEstado(valor) {
  estado.value = valor
  salvarEstado(valor)
}

// No mobile o convite entra compacto; só mostra as opções após o toque.
// No desktop (sm+) o card aparece sempre completo.
const expandido = ref(false)

const route = useRoute()
const visivel = computed(() => !ROTAS_OCULTAS.includes(route.name))

const exibir = () => definirEstado('aberto')
const minimizar = () => definirEstado('minimizado')

// Reabrir pela pílula é intenção explícita: já mostra as opções
function abrir() {
  expandido.value = true
  definirEstado('aberto')
}

let timerExibicao

onMounted(() => {
  if (estado.value !== 'pendente') return
  timerExibicao = setTimeout(exibir, ATRASO_PRIMEIRA_EXIBICAO_MS)
})

onUnmounted(() => clearTimeout(timerExibicao))
</script>

<style scoped>
.convite {
  transform-origin: bottom right;
  margin-bottom: env(safe-area-inset-bottom);
}

.convite-enter-active {
  transition: opacity 0.32s cubic-bezier(0.16, 1, 0.3, 1), transform 0.32s cubic-bezier(0.16, 1, 0.3, 1);
}
.convite-leave-active {
  transition: opacity 0.18s ease-in, transform 0.18s ease-in;
}
.convite-enter-from {
  opacity: 0;
  transform: translateY(16px) scale(0.96);
}
.convite-leave-to {
  opacity: 0;
  transform: translateY(8px) scale(0.98);
}

.chip-entrada {
  animation: chipEntrada 0.4s cubic-bezier(0.16, 1, 0.3, 1) both;
}
@keyframes chipEntrada {
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: translateY(0); }
}

@media (prefers-reduced-motion: reduce) {
  .convite-enter-active,
  .convite-leave-active {
    transition: opacity 0.15s linear;
  }
  .convite-enter-from,
  .convite-leave-to {
    transform: none;
  }
  .chip-entrada {
    animation: none;
  }
}
</style>
