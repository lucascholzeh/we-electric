<template>
  <!-- Carrossel principal da landing page. Slides lado a lado com translateX pra animar -->
  <section
    class="relative w-full overflow-hidden select-none h-[calc(100vh-80px)] md:h-[calc(100vh-96px)]"
    aria-label="Carrossel de funcionalidades da plataforma"
    @mouseenter="pausarAutoPlay"
    @mouseleave="retormarAutoPlay"
  >

    <!-- Trilha de slides (flex row, cada um ocupa 100% da largura) -->
    <div
      class="flex h-full transition-transform duration-[600ms] ease-in-out will-change-transform"
      :style="{ transform: `translateX(-${currentIndex * 100}%)` }"
    >
      <CarouselItem
        v-for="(slide, index) in slides"
        :key="index"
        :slide="slide"
        style="min-width: 100%; width: 100%"
      />
    </div>

    <!-- Seta esquerda — desktop: lateral centralizada, mobile: escondida -->
    <button
      class="hidden md:flex absolute left-6 top-1/2 -translate-y-1/2 z-20
             w-14 h-14 rounded-full
             bg-black/50 hover:bg-primary border border-white/20 hover:border-primary
             items-center justify-center
             transition-all duration-200 backdrop-blur-sm
             focus:outline-none focus:ring-2 focus:ring-primary"
      aria-label="Slide anterior"
      @click="slideAnterior"
    >
      <svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M15 19l-7-7 7-7" />
      </svg>
    </button>

    <!-- Seta direita — desktop: lateral centralizada, mobile: escondida -->
    <button
      class="hidden md:flex absolute right-6 top-1/2 -translate-y-1/2 z-20
             w-14 h-14 rounded-full
             bg-black/50 hover:bg-primary border border-white/20 hover:border-primary
             items-center justify-center
             transition-all duration-200 backdrop-blur-sm
             focus:outline-none focus:ring-2 focus:ring-primary"
      aria-label="Próximo slide"
      @click="proximoSlide"
    >
      <svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 5l7 7-7 7" />
      </svg>
    </button>

    <!-- Mobile: setas + bolinhas agrupados na parte inferior -->
    <div class="md:hidden absolute bottom-6 left-0 right-0 z-20 flex items-center justify-center gap-4 px-4">
      <button
        class="w-10 h-10 rounded-full shrink-0
               bg-black/50 hover:bg-primary border border-white/20 hover:border-primary
               flex items-center justify-center
               transition-all duration-200 backdrop-blur-sm
               focus:outline-none focus:ring-2 focus:ring-primary"
        aria-label="Slide anterior"
        @click="slideAnterior"
      >
        <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M15 19l-7-7 7-7" />
        </svg>
      </button>

      <div
        class="flex items-center gap-3"
        role="tablist"
        aria-label="Navegação do carrossel"
      >
        <button
          v-for="(_, index) in slides"
          :key="'mobile-dot-' + index"
          role="tab"
          :aria-selected="currentIndex === index"
          :aria-label="`Ir para slide ${index + 1}`"
          :class="[
            'rounded-full transition-all duration-300 focus:outline-none',
            currentIndex === index
              ? 'w-8 h-2.5 bg-primary'
              : 'w-2.5 h-2.5 bg-white/40 hover:bg-white/70',
          ]"
          @click="irParaSlide(index)"
        />
      </div>

      <button
        class="w-10 h-10 rounded-full shrink-0
               bg-black/50 hover:bg-primary border border-white/20 hover:border-primary
               flex items-center justify-center
               transition-all duration-200 backdrop-blur-sm
               focus:outline-none focus:ring-2 focus:ring-primary"
        aria-label="Próximo slide"
        @click="proximoSlide"
      >
        <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 5l7 7-7 7" />
        </svg>
      </button>
    </div>

    <!-- Desktop: bolinhas de navegação centralizadas embaixo -->
    <div
      class="hidden md:flex absolute bottom-6 left-1/2 -translate-x-1/2 z-20 items-center gap-3"
      role="tablist"
      aria-label="Navegação do carrossel"
    >
      <button
        v-for="(_, index) in slides"
        :key="'desktop-dot-' + index"
        role="tab"
        :aria-selected="currentIndex === index"
        :aria-label="`Ir para slide ${index + 1}`"
        :class="[
          'rounded-full transition-all duration-300 focus:outline-none',
          currentIndex === index
            ? 'w-8 h-2.5 bg-primary'
            : 'w-2.5 h-2.5 bg-white/40 hover:bg-white/70',
        ]"
        @click="irParaSlide(index)"
      />
    </div>
  </section>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import CarouselItem from '@/components/CarouselItem.vue'

// Cada slide corresponde a uma funcionalidade da plataforma
// pra trocar as imagens é só mudar as URLs aqui
const slides = [
  {
    tag: 'Funcionalidade',
    title: 'Encontre seu EV ideal',
    description:
      'Responda algumas perguntas e descubra qual veículo elétrico combina com o seu estilo de vida e rotina.',
    route: '/match',
    image: 'https://images.unsplash.com/photo-1593941707882-a5bba14938c7?w=1600&q=80',
  },
  {
    tag: 'Compare',
    title: 'Compare Modelos',
    description:
      'Coloque modelos elétricos e híbridos lado a lado e tome sua decisão com dados reais e atualizados.',
    route: '/compare-modelos',
    image: 'https://images.unsplash.com/photo-1617788138017-80ad40651399?w=1600&q=80',
  },
  {
    tag: 'Economia',
    title: 'Calculadora de Economia',
    description:
      'Simule quanto você economizaria por mês ao trocar seu carro a combustão por um veículo elétrico.',
    route: '/calculadora',
    image: 'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=1600&q=80',
  },
  {
    tag: 'Seu Perfil',
    title: 'Área do Condutor',
    description:
      'Salve seus veículos favoritos, acompanhe comparações salvas e personalize toda sua experiência na plataforma.',
    route: '/area-condutor',
    image: 'https://images.unsplash.com/photo-1571987502951-3b30f7e4dc16?w=1600&q=80',
  },
]

const currentIndex = ref(0)
const intervaloAutoPlay = ref(null)
const INTERVALO_AUTO_PLAY = 5000 // 5 segundos entre slides

// Navegação — módulo (%) faz o loop infinito (último -> primeiro e vice-versa)
const proximoSlide = () => {
  currentIndex.value = (currentIndex.value + 1) % slides.length
}

const slideAnterior = () => {
  currentIndex.value = (currentIndex.value - 1 + slides.length) % slides.length
}

const irParaSlide = (index) => {
  currentIndex.value = index
}

// Autoplay — limpa o timer antes de criar um novo pra não acumular
const iniciarAutoPlay = () => {
  pararAutoPlay()
  intervaloAutoPlay.value = setInterval(proximoSlide, INTERVALO_AUTO_PLAY)
}

const pararAutoPlay = () => {
  if (intervaloAutoPlay.value !== null) {
    clearInterval(intervaloAutoPlay.value)
    intervaloAutoPlay.value = null
  }
}

// Pausa quando o mouse tá em cima, volta quando sai
const pausarAutoPlay = () => pararAutoPlay()
const retormarAutoPlay = () => iniciarAutoPlay()

// Liga o autoplay ao montar, desliga ao desmontar (evita leak de memória)
onMounted(() => iniciarAutoPlay())
onUnmounted(() => pararAutoPlay())
</script>
