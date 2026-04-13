<template>
  <DefaultLayout>
    <section
      class="min-h-[calc(100vh-80px)] md:min-h-[calc(100vh-96px)] bg-dark flex flex-col items-center justify-center px-4 text-center"
    >
      <div class="mb-8">
        <div class="w-24 h-24 rounded-full bg-surface2 border border-surface3 flex items-center justify-center">
          <svg class="w-12 h-12 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"
              d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
        </div>
      </div>

      <div class="w-16 h-1 bg-primary rounded-full mb-6" />

      <h1 class="font-heading font-extrabold text-3xl sm:text-4xl md:text-7xl text-off-white mb-4 leading-tight">
        Compare Modelos
      </h1>
      <p class="font-body text-gray-400 text-lg max-w-md mb-8 leading-relaxed">
        Compare veículos elétricos e híbridos lado a lado com dados reais e atualizados.
      </p>

      <span
        class="border border-primary/40 text-primary/80 font-body text-sm
               px-5 py-2 rounded-full uppercase tracking-widest"
      >
        Em desenvolvimento
      </span>
    </section>
  </DefaultLayout>
</template>

<script setup>
import DefaultLayout from '@/layouts/DefaultLayout.vue'
</script>
