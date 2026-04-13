<template>
  <!-- Slide individual do carrossel — só renderiza, sem estado próprio -->
  <div
    class="relative w-full h-full flex-shrink-0 overflow-hidden"
    :style="{
      backgroundImage: `url(${slide.image})`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
    }"
  >
    <!-- Overlay escuro pra dar contraste no texto -->
    <div
      class="absolute inset-0"
      style="background: linear-gradient(to right, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.45) 55%, rgba(0,0,0,0.12) 100%)"
    />

    <!-- Conteúdo alinhado à esquerda -->
    <div class="absolute inset-0 flex items-center">
      <div class="px-8 md:px-16 lg:px-24 max-w-2xl animate-fade-in">

        <span
          class="inline-block bg-primary text-dark text-xs font-heading font-bold
                 uppercase tracking-widest px-3 py-1 rounded-full mb-5"
        >
          {{ slide.tag }}
        </span>

        <h2
          class="font-heading font-extrabold text-2xl sm:text-3xl md:text-5xl lg:text-6xl
                 text-off-white leading-tight mb-5"
        >
          {{ slide.title }}
        </h2>

        <p class="font-body text-base md:text-lg text-gray-300 mb-8 leading-relaxed max-w-lg">
          {{ slide.description }}
        </p>

        <router-link
          :to="slide.route"
          class="inline-flex items-center gap-2 bg-primary text-dark font-heading font-bold
                 text-sm uppercase tracking-wider px-7 py-3.5 rounded-xl
                 hover:bg-primary-dark transition-colors duration-200
                 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:ring-offset-black"
        >
          Saiba mais
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 5l7 7-7 7" />
          </svg>
        </router-link>
      </div>
    </div>
  </div>
</template>

<script setup>
// slide: { tag, title, description, route, image }
defineProps({
  slide: {
    type: Object,
    required: true,
  },
})
</script>
