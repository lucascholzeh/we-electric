<template>
  <!-- Layout padrão: Navbar + conteúdo + footer -->
  <div class="min-h-screen bg-dark text-off-white flex flex-col">

    <Navbar />

    <!-- pt-20/pt-24 compensa a navbar fixa -->
    <main class="flex-1 pt-20 md:pt-24">
      <slot />
    </main>

    <footer class="bg-surface border-t border-surface3 py-10 px-4">
      <div class="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
        <div class="flex items-center gap-3">
          <img
            src="/we-electric-logo.png"
            alt="WE Electric"
            class="h-8 w-auto object-contain opacity-80"
          />
          <p class="font-body text-sm text-gray-500">
            A plataforma do condutor elétrico brasileiro
          </p>
        </div>

        <p class="font-body text-sm text-gray-500 text-center">
          © 2026 WE Electric. Todos os direitos reservados.
        </p>

        <p class="font-body text-sm text-gray-500">
          Feito com <span class="text-primary font-bold">&#9889;</span> para o Brasil
        </p>
      </div>
    </footer>

    <MatchConvite />
  </div>
</template>

<script setup>
import Navbar from '@/components/Navbar.vue'
import MatchConvite from '@/components/match/MatchConvite.vue'
</script>
