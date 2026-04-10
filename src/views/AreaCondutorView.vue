<template>
  <DefaultLayout>
    <section
      class="min-h-[calc(100vh-80px)] md:min-h-[calc(100vh-96px)] bg-dark flex flex-col items-center justify-center px-4 text-center"
    >
      <div class="mb-8">
        <div class="w-24 h-24 rounded-full bg-surface2 border border-surface3 flex items-center justify-center">
          <svg class="w-12 h-12 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"
              d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
          </svg>
        </div>
      </div>

      <div class="w-16 h-1 bg-primary rounded-full mb-6" />

      <h1 class="font-heading font-extrabold text-5xl md:text-7xl text-off-white mb-4 leading-tight">
        Área do Condutor
      </h1>
      <p class="font-body text-gray-400 text-lg max-w-md mb-8 leading-relaxed">
        Seu perfil de motorista elétrico: favoritos, comparações salvas e experiência personalizada.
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
