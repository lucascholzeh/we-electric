<template>
  <div
    class="relative w-full h-full flex-shrink-0 overflow-hidden"
    :style="{
      backgroundImage: `url(${slide.image})`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
    }"
  >
    <!-- Overlay escuro -->
    <div
      class="absolute inset-0"
      style="background: linear-gradient(to right, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.55) 50%, rgba(0,0,0,0.15) 100%)"
    />

    <!-- Overlay blueprint editorial -->
    <div
      class="absolute inset-0 pointer-events-none"
      style="
        background-image:
          linear-gradient(rgba(247,244,236,0.04) 1px, transparent 1px),
          linear-gradient(90deg, rgba(247,244,236,0.04) 1px, transparent 1px);
        background-size: 64px 64px;
        opacity: 0.35;
      "
    />

    <!-- Linha verde no topo -->
    <div class="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-primary/60 via-primary/20 to-transparent" />

    <!-- Conteúdo -->
    <div class="absolute inset-0 flex items-center">
      <div class="px-8 md:px-16 lg:px-24 max-w-2xl">

        <span
          ref="badgeEl"
          :style="prefersReducedMotion ? {} : { opacity: 0 }"
          class="inline-flex items-center gap-2 font-mono text-[10px] tracking-[0.22em] uppercase
                 border border-primary/35 bg-surface/60 backdrop-blur-sm text-primary
                 px-3 py-1.5 rounded-full mb-6"
        >
          <span class="block w-1.5 h-1.5 rounded-full bg-primary animate-pulse-soft shrink-0" />
          {{ slide.tag }}
        </span>

        <h2
          ref="titleEl"
          :style="prefersReducedMotion ? {} : { opacity: 0 }"
          class="font-heading font-extrabold text-off-white leading-[0.95] tracking-[-0.03em] mb-5 block"
          style="font-size: clamp(1.8rem, 5.5vw, 5rem); overflow-wrap: break-word;"
        >
          {{ slide.title }}
        </h2>

        <p
          ref="descEl"
          :style="prefersReducedMotion ? {} : { opacity: 0 }"
          class="font-body text-base md:text-lg text-gray-300 mb-8 leading-relaxed max-w-lg"
        >
          {{ slide.description }}
        </p>

        <router-link
          ref="ctaEl"
          :to="slide.route"
          :style="prefersReducedMotion ? {} : { opacity: 0 }"
          class="inline-flex items-center gap-3 bg-primary text-dark font-heading font-bold
                 text-sm uppercase tracking-[0.12em] px-7 py-4 rounded-full
                 hover:bg-primary-dark transition-colors duration-200
                 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:ring-offset-black"
        >
          Explorar
          <span>→</span>
        </router-link>
      </div>
    </div>

    <!-- Contador editorial -->
    <div class="absolute bottom-8 left-8 md:left-16 lg:left-24 flex items-center gap-3">
      <span class="block w-8 h-px bg-primary/50" />
      <span class="font-mono text-[10px] tracking-[0.2em] text-off-white/40 uppercase">
        {{ String(slideIndex + 1).padStart(2, '0') }} / {{ String(totalSlides).padStart(2, '0') }}
      </span>
    </div>
  </div>
</template>

<script setup>
import { ref, watch } from 'vue'
import { animate } from 'motion/mini'

const props = defineProps({
  slide: { type: Object, required: true },
  isActive: { type: Boolean, default: false },
  slideIndex: { type: Number, default: 0 },
  totalSlides: { type: Number, default: 1 },
})

const badgeEl = ref(null)
const titleEl = ref(null)
const descEl = ref(null)
const ctaEl = ref(null)

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

let animControls = []

watch(() => props.isActive, (active) => {
  animControls.forEach(c => c?.stop?.())
  animControls = []

  if (!active || prefersReducedMotion) return

  const targets = [badgeEl, titleEl, descEl, ctaEl]
  targets.forEach((r, i) => {
    const el = r.value?.$el ?? r.value
    if (!el) return
    const ctrl = animate(
      el,
      { opacity: [0, 1], y: [16, 0] },
      { duration: 0.5, delay: i * 0.1, easing: [0.16, 1, 0.3, 1] }
    )
    animControls.push(ctrl)
  })
}, { immediate: true })
</script>
