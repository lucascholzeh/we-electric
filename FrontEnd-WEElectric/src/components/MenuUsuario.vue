<template>
  <div class="relative" ref="raiz">
    <button
      @click="aberto = !aberto"
      class="flex items-center gap-2 px-3 py-2 rounded-lg bg-surface2 border border-surface3
             hover:border-primary/40 transition-colors duration-200
             focus:outline-none focus:ring-2 focus:ring-primary"
      :aria-expanded="aberto"
      aria-haspopup="true"
    >
      <span class="w-7 h-7 rounded-full bg-primary/20 flex items-center justify-center text-primary font-heading font-bold text-sm">
        {{ inicial }}
      </span>
      <span class="hidden sm:inline font-body text-sm text-off-white max-w-[140px] truncate">
        {{ authStore.primeiroNome || 'Conta' }}
      </span>
      <svg class="w-3 h-3 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
      </svg>
    </button>

    <Transition name="fade-down">
      <div
        v-if="aberto"
        class="absolute right-0 mt-2 w-56 rounded-lg bg-surface border border-surface3 shadow-lg py-1 z-50"
      >
        <div class="px-4 py-3 border-b border-surface3">
          <p class="font-body text-sm text-off-white truncate">{{ authStore.usuario?.nome_completo }}</p>
          <p class="font-body text-xs text-gray-400 truncate">{{ authStore.usuario?.email }}</p>
        </div>
        <router-link
          to="/perfil"
          class="block px-4 py-2.5 font-body text-sm text-gray-300 hover:text-primary hover:bg-surface2 transition-colors"
          @click="aberto = false"
        >
          Meu perfil
        </router-link>
        <router-link
          to="/area-condutor"
          class="block px-4 py-2.5 font-body text-sm text-gray-300 hover:text-primary hover:bg-surface2 transition-colors"
          @click="aberto = false"
        >
          Área do condutor
        </router-link>
        <button
          @click="handleLogout"
          class="w-full text-left px-4 py-2.5 font-body text-sm text-gray-300 hover:text-red-400 hover:bg-surface2 transition-colors border-t border-surface3"
        >
          Sair
        </button>
      </div>
    </Transition>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/authStore.js'

const authStore = useAuthStore()
const router = useRouter()

const aberto = ref(false)
const raiz = ref(null)

const inicial = computed(() => {
  const nome = authStore.usuario?.nome_completo || ''
  return nome.charAt(0).toUpperCase() || '?'
})

function handleLogout() {
  aberto.value = false
  authStore.logout()
  router.push('/')
}

function handleClickFora(e) {
  if (raiz.value && !raiz.value.contains(e.target)) {
    aberto.value = false
  }
}

onMounted(() => document.addEventListener('click', handleClickFora))
onBeforeUnmount(() => document.removeEventListener('click', handleClickFora))
</script>

<style scoped>
.fade-down-enter-active,
.fade-down-leave-active {
  transition: opacity 0.15s ease, transform 0.15s ease;
}
.fade-down-enter-from,
.fade-down-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}
</style>
