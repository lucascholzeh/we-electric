<template>
  <!-- Card compacto de notícia (usado no grid) -->
  <article
    class="rounded-xl overflow-hidden border border-surface3 bg-surface2
           group cursor-pointer
           hover:border-primary/50 hover:-translate-y-1.5
           hover:shadow-xl hover:shadow-primary/10
           transition-all duration-300"
  >
    <div class="relative h-44 overflow-hidden">
      <img
        :src="artigo.image"
        :alt="artigo.title"
        class="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
        loading="lazy"
      />

      <!-- Badge trending (aparece só quando artigo.trending = true) -->
      <span
        v-if="artigo.trending"
        class="absolute top-3 right-3 bg-primary/90 text-dark text-xs font-heading
               font-bold uppercase tracking-wider px-2.5 py-1 rounded-full
               flex items-center gap-1 backdrop-blur-sm"
      >
        <svg class="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
          <path fill-rule="evenodd" d="M12 7a1 1 0 110-2h5a1 1 0 011 1v5a1 1 0 11-2 0V8.414l-4.293 4.293a1 1 0 01-1.414 0L8 10.414l-4.293 4.293a1 1 0 01-1.414-1.414l5-5a1 1 0 011.414 0L11 9.586 14.586 6H12z" clip-rule="evenodd" />
        </svg>
        Trending
      </span>
    </div>

    <div class="p-4">
      <p class="text-xs text-gray-400 font-body mb-1.5 uppercase tracking-wider">
        {{ artigo.categoria }} · {{ artigo.data }}
      </p>
      <h4 class="font-heading font-semibold text-base text-off-white leading-snug mb-2 line-clamp-2">
        {{ artigo.title }}
      </h4>
      <p class="font-body text-sm text-gray-400 leading-relaxed line-clamp-3">
        {{ artigo.resumo }}
      </p>
    </div>
  </article>
</template>

<script setup>
// artigo: { title, resumo, categoria, data, image, trending? }
defineProps({
  artigo: {
    type: Object,
    required: true,
  },
})
</script>
