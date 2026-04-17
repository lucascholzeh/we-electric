<template>
  <!-- Navbar fixa, presente em todas as páginas -->
  <nav
    class="fixed top-0 left-0 w-full h-20 md:h-24 z-50
           bg-dark border-b border-surface3
           flex items-center justify-between px-4 md:px-10"
  >
    <!-- Logo -->
    <router-link
      to="/"
      class="flex items-center gap-2 shrink-0 focus:outline-none focus:ring-2 focus:ring-primary rounded"
      aria-label="WE Electric — Página inicial"
    >
      <img
        src="/we-electric-logo.png"
        alt="Logo WE Electric"
        class="h-12 md:h-16 w-auto object-contain"
      />
    </router-link>

    <!-- Links desktop -->
    <ul class="hidden md:flex items-center gap-8 font-body text-base font-medium">
      <li v-for="link in linksNavegacao" :key="link.to">
        <router-link
          :to="link.to"
          class="relative py-1 transition-colors duration-200 hover:text-primary
                 focus:outline-none focus:text-primary"
          :class="rota === link.to ? 'text-primary' : 'text-gray-300'"
        >
          {{ link.label }}
          <span
            v-if="rota === link.to"
            class="absolute -bottom-0.5 left-0 w-full h-0.5 bg-primary rounded-full"
          />
        </router-link>
      </li>
    </ul>

    <!-- Auth area (desktop) -->
    <div class="hidden md:flex items-center gap-3 shrink-0">
      <MenuUsuario v-if="authStore.estaAutenticado" />
      <router-link
        v-else
        to="/login"
        class="px-4 py-2 rounded-lg bg-primary text-dark font-heading font-bold text-sm
               hover:bg-primary-dark transition-colors duration-200"
      >
        Entrar
      </router-link>
    </div>

    <!-- Hambúrguer (mobile) -->
    <button
      class="md:hidden flex flex-col justify-center gap-[5px] p-2 rounded
             focus:outline-none focus:ring-2 focus:ring-primary"
      :aria-label="menuAberto ? 'Fechar menu' : 'Abrir menu'"
      :aria-expanded="menuAberto"
      @click="alternarMenu"
    >
      <span
        :class="[
          'block w-6 h-0.5 bg-off-white transition-all duration-300 origin-center',
          menuAberto ? 'rotate-45 translate-y-[7px]' : '',
        ]"
      />
      <span
        :class="[
          'block w-6 h-0.5 bg-off-white transition-all duration-300',
          menuAberto ? 'opacity-0 scale-x-0' : '',
        ]"
      />
      <span
        :class="[
          'block w-6 h-0.5 bg-off-white transition-all duration-300 origin-center',
          menuAberto ? '-rotate-45 -translate-y-[7px]' : '',
        ]"
      />
    </button>

    <!-- Dropdown mobile -->
    <Transition name="slide-down">
      <ul
        v-if="menuAberto"
        class="md:hidden absolute top-20 left-0 w-full
               bg-dark border-b border-surface3
               flex flex-col py-4 font-body text-base font-medium z-50"
      >
        <li v-for="link in linksNavegacao" :key="link.to">
          <router-link
            :to="link.to"
            class="flex items-center gap-2 px-6 py-3.5
                   transition-colors duration-200 hover:text-primary hover:bg-surface2"
            :class="rota === link.to ? 'text-primary bg-surface2' : 'text-gray-300'"
            @click="fecharMenu"
          >
            <span
              v-if="rota === link.to"
              class="w-1.5 h-1.5 rounded-full bg-primary"
            />
            {{ link.label }}
          </router-link>
        </li>

        <li class="border-t border-surface3 mt-2 pt-2">
          <template v-if="authStore.estaAutenticado">
            <div class="px-6 py-2">
              <p class="font-body text-xs text-gray-400">Logado como</p>
              <p class="font-body text-sm text-off-white truncate">{{ authStore.usuario?.nome_completo }}</p>
            </div>
            <router-link
              to="/perfil"
              class="block px-6 py-3 text-gray-300 hover:text-primary hover:bg-surface2 transition-colors"
              @click="fecharMenu"
            >
              Meu perfil
            </router-link>
            <button
              @click="handleLogoutMobile"
              class="w-full text-left px-6 py-3 text-gray-300 hover:text-red-400 hover:bg-surface2 transition-colors"
            >
              Sair
            </button>
          </template>
          <router-link
            v-else
            to="/login"
            class="block px-6 py-3 text-primary font-bold hover:bg-surface2 transition-colors"
            @click="fecharMenu"
          >
            Entrar
          </router-link>
        </li>
      </ul>
    </Transition>
  </nav>
</template>

<script setup>
import { ref, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import MenuUsuario from '@/components/MenuUsuario.vue'
import { useAuthStore } from '@/stores/authStore.js'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const rota = computed(() => route.path)

const linksNavegacao = [
  { to: '/', label: 'Home' },
  { to: '/match', label: 'Match' },
  { to: '/compare-modelos', label: 'Compare Modelos' },
  { to: '/calculadora', label: 'Calculadora de Economia' },
  { to: '/area-condutor', label: 'Área do Condutor' },
]

const menuAberto = ref(false)
const alternarMenu = () => { menuAberto.value = !menuAberto.value }
const fecharMenu = () => { menuAberto.value = false }

function handleLogoutMobile() {
  fecharMenu()
  authStore.logout()
  router.push('/')
}
</script>

<style scoped>
.slide-down-enter-active,
.slide-down-leave-active {
  transition: opacity 0.22s ease, transform 0.22s ease;
}
.slide-down-enter-from,
.slide-down-leave-to {
  opacity: 0;
  transform: translateY(-10px);
}
</style>
