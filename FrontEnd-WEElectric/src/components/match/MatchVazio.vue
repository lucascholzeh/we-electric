<template>
  <div class="flex flex-col items-center justify-center text-center py-16 px-4">
    <!-- Icon -->
    <div class="mb-6 relative">
      <div class="w-20 h-20 rounded-full bg-surface2 border border-surface3 flex items-center justify-center">
        <svg class="w-10 h-10 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"
            d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
          />
        </svg>
      </div>
    </div>

    <h2 class="font-heading font-bold text-xl md:text-2xl text-off-white mb-3">
      {{ titulo }}
    </h2>

    <p class="font-body text-gray-400 text-sm md:text-base max-w-md mb-8 leading-relaxed">
      {{ descricao }}
    </p>

    <router-link
      :to="linkDestino"
      class="inline-flex items-center justify-center gap-2
             bg-primary text-dark font-heading font-bold
             text-sm md:text-base px-6 py-3 rounded-xl
             min-h-[44px] transition-colors duration-200
             hover:bg-primary-dark"
    >
      <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" :d="iconePath" />
      </svg>
      {{ textoBotao }}
    </router-link>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useAuthStore } from '@/stores/authStore.js'

const authStore = useAuthStore()

const estaLogado = computed(() => authStore.estaAutenticado)

const titulo = computed(() =>
  estaLogado.value
    ? 'Complete seu perfil de condutor'
    : 'Entre para encontrar seu match',
)

const descricao = computed(() =>
  estaLogado.value
    ? 'Precisamos conhecer seu perfil de deslocamento, orçamento e preferências para recomendar os veículos ideais para você.'
    : 'Faça login e preencha seu perfil de condutor para descobrir quais veículos elétricos e híbridos combinam com seu estilo de vida.',
)

const linkDestino = computed(() =>
  estaLogado.value ? '/area-condutor' : '/login?redirect=/match',
)

const textoBotao = computed(() =>
  estaLogado.value ? 'Preencher perfil' : 'Fazer login',
)

const iconePath = computed(() =>
  estaLogado.value
    ? 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z'
    : 'M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1',
)
</script>
