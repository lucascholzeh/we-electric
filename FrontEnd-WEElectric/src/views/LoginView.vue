<template>
  <DefaultLayout>
    <section
      class="min-h-[calc(100vh-80px)] md:min-h-[calc(100vh-96px)] bg-dark flex items-center justify-center px-4 py-12"
    >
      <div class="w-full max-w-lg animate-fade-in">
        <div
          v-if="mensagemSucesso"
          class="bg-primary/10 border border-primary/30 rounded-lg px-4 py-3 mb-6"
        >
          <p class="text-primary text-sm font-body">{{ mensagemSucesso }}</p>
        </div>

        <div class="bg-surface rounded-2xl border border-surface3 p-8">
          <div class="text-center mb-8">
            <div class="w-16 h-16 rounded-full bg-surface2 border border-surface3 flex items-center justify-center mx-auto mb-4">
              <svg class="w-8 h-8 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"
                  d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
            </div>
            <h1 class="font-heading font-bold text-2xl text-off-white">
              {{ modo === 'login' ? 'Entrar' : 'Criar conta' }}
            </h1>
          </div>

          <div class="flex rounded-lg bg-surface2 p-1 mb-8">
            <button
              @click="modo = 'login'"
              class="flex-1 py-2.5 rounded-md font-body text-sm font-medium transition-colors duration-200"
              :class="modo === 'login' ? 'bg-primary text-dark' : 'text-gray-400 hover:text-gray-300'"
            >
              Entrar
            </button>
            <button
              @click="modo = 'registro'"
              class="flex-1 py-2.5 rounded-md font-body text-sm font-medium transition-colors duration-200"
              :class="modo === 'registro' ? 'bg-primary text-dark' : 'text-gray-400 hover:text-gray-300'"
            >
              Criar conta
            </button>
          </div>

          <FormLogin v-if="modo === 'login'" @login-sucesso="handleSucesso" />
          <FormRegister v-else @registro-sucesso="handleSucesso" />

          <p class="text-center font-body text-sm text-gray-400 mt-6">
            <template v-if="modo === 'login'">
              Não tem conta?
              <button @click="modo = 'registro'" class="text-primary hover:text-primary-dark transition-colors">
                Crie uma
              </button>
            </template>
            <template v-else>
              Já tem conta?
              <button @click="modo = 'login'" class="text-primary hover:text-primary-dark transition-colors">
                Entre
              </button>
            </template>
          </p>
        </div>
      </div>
    </section>
  </DefaultLayout>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import FormLogin from '@/components/FormLogin.vue'
import FormRegister from '@/components/FormRegister.vue'
import { useAuthStore } from '@/stores/authStore.js'

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()

const modo = ref('login')
const mensagemSucesso = ref('')

onMounted(() => {
  if (authStore.estaAutenticado) {
    router.replace(typeof route.query.redirect === 'string' ? route.query.redirect : '/')
  }
})

function handleSucesso() {
  const destino = typeof route.query.redirect === 'string' ? route.query.redirect : '/'
  router.push(destino)
}
</script>
