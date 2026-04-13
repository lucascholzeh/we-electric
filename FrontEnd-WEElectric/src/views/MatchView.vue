<template>
  <DefaultLayout>
    <section
      class="min-h-[calc(100vh-80px)] md:min-h-[calc(100vh-96px)] bg-dark flex flex-col items-center justify-center px-4 text-center"
    >
      <div class="mb-8 relative">
        <div class="w-24 h-24 rounded-full bg-surface2 border border-surface3 flex items-center justify-center">
          <svg class="w-12 h-12 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"
              d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
          </svg>
        </div>
        <div class="absolute inset-0 rounded-full border border-primary/30 animate-ping" style="animation-duration: 2s;" />
      </div>

      <div class="w-16 h-1 bg-primary rounded-full mb-6" />

      <h1 class="font-heading font-extrabold text-3xl sm:text-4xl md:text-7xl text-off-white mb-4 leading-tight">
        Match
      </h1>
      <p class="font-body text-gray-400 text-lg max-w-md mb-8 leading-relaxed">
        Encontre o veículo elétrico ideal para o seu perfil de vida e necessidades diárias.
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
