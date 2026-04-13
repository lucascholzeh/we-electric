<template>
  <DefaultLayout>
    <!-- Hero -->
    <Carousel />

    <!-- Notícias -->
    <NewsSection />

    <!-- CTA -->
    <section class="bg-primary py-16 px-4 text-center">
      <div class="max-w-2xl mx-auto">
        <h2 class="font-heading font-extrabold text-3xl md:text-4xl text-dark mb-4 leading-tight">
          Pronto para ir elétrico?
        </h2>
        <p class="font-body text-dark/75 text-lg mb-8 leading-relaxed">
          Use nossas ferramentas e descubra o veículo elétrico perfeito para a sua rotina.
        </p>
        <router-link
          to="/match"
          class="inline-block bg-dark text-primary font-heading font-bold text-sm
                 uppercase tracking-wider px-8 py-4 rounded-xl
                 hover:bg-surface transition-colors duration-200
                 focus:outline-none focus:ring-2 focus:ring-dark focus:ring-offset-2 focus:ring-offset-primary"
        >
          Fazer meu Match agora &#9889;
        </router-link>
      </div>
    </section>
  </DefaultLayout>
</template>

<script setup>
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import Carousel from '@/components/Carousel.vue'
import NewsSection from '@/components/NewsSection.vue'
</script>
