<template>
  <!-- Card de destaque da semana (notícia principal) -->
  <a
    :href="artigo.url"
    target="_blank"
    rel="noopener noreferrer"
    class="relative rounded-2xl overflow-hidden border border-surface3
           bg-surface2 group cursor-pointer block"
  >
    <div class="relative h-64 md:h-80 overflow-hidden">
      <img
        :src="artigo.image"
        :alt="artigo.title"
        class="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
        loading="lazy"
      />
      <div class="absolute inset-0 bg-gradient-to-t from-surface2 via-black/30 to-transparent" />

      <span
        class="absolute top-4 left-4 bg-primary text-dark text-xs font-heading font-bold
               uppercase tracking-widest px-3 py-1 rounded-full"
      >
        Destaque da Semana
      </span>
    </div>

    <div class="p-6 md:p-8">
      <p class="text-xs text-gray-400 font-body mb-2 uppercase tracking-wider">
        {{ artigo.categoria }} · {{ artigo.data }}
      </p>
      <h3 class="font-heading font-bold text-2xl md:text-3xl text-off-white mb-3 leading-tight">
        {{ artigo.title }}
      </h3>
      <p class="font-body text-gray-300 text-base leading-relaxed mb-6">
        {{ artigo.resumo }}
      </p>

      <span
        class="inline-flex items-center gap-2 border border-primary text-primary
               font-heading font-semibold text-sm uppercase tracking-wider
               px-5 py-2.5 rounded-xl group-hover:bg-primary group-hover:text-dark
               transition-all duration-200"
      >
        Ler mais
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
        </svg>
      </span>
    </div>
  </a>
</template>

<script setup>
// artigo: { title, resumo, categoria, data, image }
defineProps({
  artigo: {
    type: Object,
    required: true,
  },
})
</script>
