<template>
  <DefaultLayout>
    <!-- Hero editorial com laser beam -->
    <HeroEditorial />

    <!-- Índice editorial de módulos -->
    <FuncionalidadesIndice />

    <!-- Notícias -->
    <NewsSection />

    <!-- CTA final -->
    <section
      class="relative overflow-hidden bg-dark py-20 md:py-28 px-4 border-t border-surface3"
    >
      <div class="absolute inset-0 bg-mesh-primary opacity-50 pointer-events-none" aria-hidden="true" />
      <div
        class="absolute inset-0 opacity-[0.35] pointer-events-none"
        aria-hidden="true"
        style="background-image:
          linear-gradient(rgba(247,244,236,0.04) 1px, transparent 1px),
          linear-gradient(90deg, rgba(247,244,236,0.04) 1px, transparent 1px);
          background-size: 56px 56px;"
      />
      <div
        ref="ctaContent"
        :style="prefersReducedMotion ? {} : { opacity: 0 }"
        class="relative max-w-3xl mx-auto text-center"
      >
        <span class="text-mono-label text-primary mb-4 block">
          Comece agora
        </span>
        <h2
          class="font-heading font-extrabold text-off-white mb-5 leading-[0.95] tracking-[-0.04em]"
          style="font-size: clamp(1.85rem, 6.5vw, 4.5rem); overflow-wrap: break-word;"
        >
          Pronto para
          <span class="italic font-medium text-primary">ir elétrico?</span>
        </h2>
        <p class="font-body text-gray-400 text-base md:text-lg mb-10 leading-relaxed max-w-xl mx-auto">
          Use as ferramentas da plataforma e descubra qual modelo se encaixa
          no seu perfil — com dados reais, lado a lado.
        </p>
        <div class="flex flex-wrap items-center justify-center gap-3">
          <router-link
            to="/match"
            class="group inline-flex items-center gap-3 bg-primary text-dark font-heading font-bold text-sm uppercase tracking-[0.12em] px-7 py-4 rounded-full
                   hover:bg-primary-dark transition-all duration-200
                   focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:ring-offset-dark"
          >
            Fazer o Match
            <span class="inline-block transition-transform duration-200 group-hover:translate-x-1">→</span>
          </router-link>
          <router-link
            to="/compare-modelos"
            class="inline-flex items-center gap-2 border border-surface-line text-off-white font-body text-sm px-6 py-4 rounded-full
                   hover:border-primary hover:text-primary transition-colors duration-200"
          >
            Comparar modelos
          </router-link>
        </div>
      </div>
    </section>
  </DefaultLayout>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { animate } from 'motion/mini'
import { inView } from 'motion'
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import HeroEditorial from '@/components/home/HeroEditorial.vue'
import FuncionalidadesIndice from '@/components/home/FuncionalidadesIndice.vue'
import NewsSection from '@/components/NewsSection.vue'

const ctaContent = ref(null)
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

let cleanupCta

onMounted(() => {
  if (prefersReducedMotion || !ctaContent.value) return
  cleanupCta = inView(ctaContent.value, () => {
    animate(ctaContent.value, { opacity: [0, 1], y: [28, 0] }, {
      duration: 0.65,
      easing: [0.16, 1, 0.3, 1],
    })
  }, { amount: 0.4 })
})

onUnmounted(() => cleanupCta?.())
</script>
