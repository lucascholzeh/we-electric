<template>
  <section
    ref="sectionEl"
    class="relative bg-surface py-20 md:py-28 px-4 md:px-10 border-y border-surface3"
    aria-label="Funcionalidades"
  >
    <div class="max-w-7xl mx-auto">
      <header ref="headerEl" :style="prefersReducedMotion ? {} : { opacity: 0 }" class="mb-12 md:mb-16 flex items-end justify-between gap-6 flex-wrap">
        <div>
          <p class="text-mono-label text-primary mb-3 flex items-center gap-2">
            <span class="block w-6 h-px bg-primary" />
            Módulos
          </p>
          <h2
            class="font-heading font-extrabold text-off-white leading-[0.95] tracking-[-0.035em] max-w-2xl"
            style="font-size: clamp(1.75rem, 6vw, 3.75rem); overflow-wrap: break-word;"
          >
            Três módulos.
            <span class="italic font-medium text-off-white/55">Uma decisão informada.</span>
          </h2>
        </div>
        <p class="font-body text-sm md:text-base text-gray-400 max-w-sm leading-relaxed">
          Cada módulo cobre um aspecto da escolha — perfil, comparação direta e prova de economia.
        </p>
      </header>

      <ol class="grid grid-cols-1 md:grid-cols-3 gap-px bg-surface3 rounded-3xl overflow-hidden">
        <li
          v-for="(card, i) in cards"
          :key="card.rota"
          :ref="el => { if (el) cardRefs[i] = el }"
          :style="prefersReducedMotion ? {} : { opacity: 0 }"
          class="relative bg-surface group"
        >
          <router-link
            :to="card.rota"
            class="block p-7 md:p-9 lg:p-10 h-full transition-colors duration-300 focus:outline-none focus:bg-surface2 hover:bg-surface2"
          >
            <!-- Número tipográfico -->
            <span
              class="font-heading font-extrabold text-4xl md:text-5xl
                     text-off-white/25 leading-none tracking-[-0.04em] block mb-6
                     group-hover:text-primary/50 transition-colors duration-300"
            >
              {{ String(i + 1).padStart(2, '0') }}
            </span>

            <p class="text-mono-label text-primary/80 text-sm md:text-base tracking-[0.22em] mb-3">{{ card.tag }}</p>

            <h3 class="font-heading font-extrabold text-2xl md:text-3xl text-off-white leading-tight tracking-[-0.02em] mb-3">
              {{ card.titulo }}
            </h3>

            <p class="font-body text-sm md:text-base text-gray-400 leading-relaxed mb-8 max-w-sm">
              {{ card.descricao }}
            </p>

            <!-- Lista de bullets -->
            <ul class="space-y-2 mb-10">
              <li
                v-for="b in card.bullets"
                :key="b"
                class="flex items-start gap-2.5 font-body text-[13px] text-gray-300"
              >
                <span class="mt-1.5 block w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
                {{ b }}
              </li>
            </ul>

            <span
              class="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em]
                     text-off-white/80 group-hover:text-primary transition-colors"
            >
              Abrir módulo
              <span class="inline-block transition-transform duration-200 group-hover:translate-x-1">→</span>
            </span>
          </router-link>

          <!-- Linha decorativa superior verde no hover -->
          <span
            aria-hidden="true"
            class="absolute top-0 left-0 right-0 h-[2px] bg-primary scale-x-0 origin-left transition-transform duration-300 group-hover:scale-x-100"
          />
        </li>
      </ol>
    </div>
  </section>
</template>

<script setup>
import { ref, onMounted, onBeforeUpdate, onUnmounted } from 'vue'
import { animate } from 'motion/mini'
import { inView } from 'motion'

const cards = [
  {
    tag: 'Recomendação',
    titulo: 'Match Inteligente',
    descricao: 'Responda 7 perguntas e veja o top 3 de modelos com justificativa por dimensão.',
    bullets: ['Pontuação em 5 dimensões', 'Justificativa detalhada', 'Radar + eficiência'],
    rota: '/match',
  },
  {
    tag: 'Decisão',
    titulo: 'Compare Modelos',
    descricao: 'Coloque 2 ou 3 modelos lado a lado: consumo, custo total e performance — tudo no mesmo painel.',
    bullets: ['Simulador TCO até 5 anos', 'Vantagens em destaque', 'Tabela detalhada'],
    rota: '/compare-modelos',
  },
  {
    tag: 'Prova',
    titulo: 'Calculadora',
    descricao: 'Simule quanto você economiza migrando do combustão atual para um EV/híbrido.',
    bullets: ['Veículo atual via AutoData', 'Economia mensal e anual', 'Gráfico comparativo'],
    rota: '/calculadora',
  },
]

const sectionEl = ref(null)
const headerEl = ref(null)
const cardRefs = ref([])

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

onBeforeUpdate(() => { cardRefs.value = [] })

let cleanupHeader
let cleanupCards

onMounted(() => {
  if (prefersReducedMotion) return

  if (headerEl.value) {
    cleanupHeader = inView(headerEl.value, () => {
      animate(headerEl.value, { opacity: [0, 1], y: [24, 0] }, {
        duration: 0.6,
        easing: [0.16, 1, 0.3, 1],
      })
    }, { amount: 0.3 })
  }

  if (cardRefs.value[0]) {
    cleanupCards = inView(cardRefs.value[0], () => {
      cardRefs.value.forEach((el, i) => {
        if (!el) return
        animate(el, { opacity: [0, 1], y: [32, 0] }, {
          duration: 0.55,
          delay: i * 0.12,
          easing: [0.16, 1, 0.3, 1],
        })
      })
    }, { amount: 0.2 })
  }
})

onUnmounted(() => {
  cleanupHeader?.()
  cleanupCards?.()
})
</script>
