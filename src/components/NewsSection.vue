<template>
  <!-- Seção de notícias e informações de mercado -->
  <section class="bg-surface py-16 px-4 md:px-8 lg:px-16">
    <div class="max-w-7xl mx-auto">

      <div class="flex items-center gap-3 mb-10">
        <div class="w-1 h-8 bg-primary rounded-full" />
        <h2 class="font-heading font-bold text-3xl md:text-4xl text-off-white">
          Informações de Mercado
        </h2>
      </div>

      <!-- Skeleton de carregamento -->
      <div v-if="carregando" class="space-y-6">
        <div class="rounded-2xl bg-surface2 animate-pulse h-80" />
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          <div v-for="i in 6" :key="i" class="rounded-xl bg-surface2 animate-pulse h-64" />
        </div>
      </div>

      <!-- Erro ao carregar -->
      <div v-else-if="erro" class="flex flex-col items-center justify-center py-24 gap-4">
        <div class="w-14 h-14 rounded-full bg-surface2 border border-surface3 flex items-center justify-center">
          <svg class="w-7 h-7 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"
              d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
          </svg>
        </div>
        <div class="text-center">
          <p class="font-heading font-semibold text-off-white text-lg">Notícias indisponíveis</p>
          <p class="font-body text-gray-500 text-sm mt-1">Não foi possível carregar as notícias no momento.<br>Tente recarregar a página.</p>
        </div>
        <button
          class="mt-2 inline-flex items-center gap-2 border border-surface3 text-gray-400
                 font-body text-sm px-4 py-2 rounded-xl hover:border-primary/50 hover:text-primary
                 transition-all duration-200"
          @click="recarregar"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
              d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          Tentar novamente
        </button>
      </div>

      <!-- Conteúdo real -->
      <template v-else>
        <!-- Destaque da semana -->
        <div class="mb-10">
          <HighlightCard :artigo="artigoDestaque" />
        </div>

        <!-- Grid de notícias — 1 col mobile, 2 tablet, 3 desktop -->
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          <a
            v-for="(artigo, index) in noticias"
            :key="index"
            :href="artigo.url"
            target="_blank"
            rel="noopener noreferrer"
            class="block"
          >
            <NewsCard :artigo="artigo" />
          </a>
        </div>
      </template>

    </div>
  </section>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import HighlightCard from '@/components/HighlightCard.vue'
import NewsCard from '@/components/NewsCard.vue'
import { buscarNoticias } from '@/services/newsService.js'

const carregando = ref(true)
const erro = ref(false)
const artigoDestaque = ref(null)
const noticias = ref([])

async function carregar() {
  carregando.value = true
  erro.value = false
  try {
    const dados = await buscarNoticias()
    artigoDestaque.value = dados.destaque
    noticias.value = dados.noticias
  } catch {
    erro.value = true
  } finally {
    carregando.value = false
  }
}

function recarregar() {
  carregar()
}

onMounted(carregar)
</script>
