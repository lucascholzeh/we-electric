<template>
  <DefaultLayout>
    <section
      class="min-h-[calc(100vh-80px)] md:min-h-[calc(100vh-96px)] bg-dark flex items-center justify-center px-4 py-12"
    >
      <!-- Autenticado: perfil do usuário -->
      <div v-if="autenticado" class="w-full max-w-lg animate-fade-in">
        <div class="bg-surface rounded-2xl border border-surface3 p-8">
          <!-- Avatar + nome -->
          <div class="flex flex-col items-center mb-6">
            <div class="w-20 h-20 rounded-full bg-surface2 border border-surface3 flex items-center justify-center mb-4">
              <svg class="w-10 h-10 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"
                  d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
            </div>
            <h2 class="font-heading font-bold text-2xl text-off-white">
              {{ usuario?.nome_completo }}
            </h2>
            <p class="font-body text-sm text-gray-400 mt-1">{{ usuario?.email }}</p>
          </div>

          <!-- Info -->
          <div class="space-y-3 mb-6">
            <div class="font-body text-sm">
              <span class="text-gray-400 block mb-1">Endereço</span>
              <span class="text-off-white block">
                {{ usuario?.rua }}, {{ usuario?.numero }} — {{ usuario?.bairro }}
              </span>
              <span class="text-off-white block">
                {{ usuario?.cidade }}/{{ usuario?.estado }} — CEP {{ usuario?.cep }}
              </span>
            </div>
            <div class="flex justify-between font-body text-sm">
              <span class="text-gray-400">Veículos</span>
              <span class="text-off-white">
                {{ usuario?.tipos_veiculo?.map(formatarTipo).join(', ') }}
              </span>
            </div>
          </div>

          <button
            @click="handleLogout"
            class="w-full py-3 rounded-lg border border-surface3 text-gray-300 font-body text-sm
                   hover:border-red-500/40 hover:text-red-400 transition-colors duration-200"
          >
            Sair da conta
          </button>
        </div>
      </div>

      <!-- Não autenticado: login / registro -->
      <div v-else class="w-full max-w-lg animate-fade-in">
        <!-- Mensagem de sucesso do cadastro -->
        <div
          v-if="mensagemSucesso"
          class="bg-primary/10 border border-primary/30 rounded-lg px-4 py-3 mb-6"
        >
          <p class="text-primary text-sm font-body">{{ mensagemSucesso }}</p>
        </div>

        <div class="bg-surface rounded-2xl border border-surface3 p-8">
          <!-- Header -->
          <div class="text-center mb-8">
            <div class="w-16 h-16 rounded-full bg-surface2 border border-surface3 flex items-center justify-center mx-auto mb-4">
              <svg class="w-8 h-8 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"
                  d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
            </div>
            <h1 class="font-heading font-bold text-2xl text-off-white">Área do Condutor</h1>
          </div>

          <!-- Toggle login / registro -->
          <div class="flex rounded-lg bg-surface2 p-1 mb-8">
            <button
              @click="modo = 'login'"
              class="flex-1 py-2.5 rounded-md font-body text-sm font-medium transition-colors duration-200"
              :class="modo === 'login'
                ? 'bg-primary text-dark'
                : 'text-gray-400 hover:text-gray-300'"
            >
              Entrar
            </button>
            <button
              @click="modo = 'registro'"
              class="flex-1 py-2.5 rounded-md font-body text-sm font-medium transition-colors duration-200"
              :class="modo === 'registro'
                ? 'bg-primary text-dark'
                : 'text-gray-400 hover:text-gray-300'"
            >
              Criar Conta
            </button>
          </div>

          <!-- Formulários -->
          <FormLogin v-if="modo === 'login'" @login-sucesso="handleLoginSucesso" />
          <FormRegister v-else @registro-sucesso="handleRegistroSucesso" />

          <!-- Link alternativo -->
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
import { useRouter } from 'vue-router'
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import FormLogin from '@/components/FormLogin.vue'
import FormRegister from '@/components/FormRegister.vue'
import { estaAutenticado, getUsuarioSalvo, logout } from '@/services/authService.js'

const router = useRouter()

const modo = ref('login')
const mensagemSucesso = ref('')
const autenticado = ref(false)
const usuario = ref(null)

onMounted(() => {
  verificarAuth()
})

function verificarAuth() {
  autenticado.value = estaAutenticado()
  usuario.value = getUsuarioSalvo()
}

function handleLoginSucesso() {
  router.push('/')
}

function handleRegistroSucesso() {
  router.push('/')
}

function handleLogout() {
  logout()
  autenticado.value = false
  usuario.value = null
  mensagemSucesso.value = ''
}

function formatarTipo(tipo) {
  const mapa = {
    combustao: 'Combustão',
    eletrico: 'Elétrico',
    hibrido: 'Híbrido',
  }
  return mapa[tipo] || tipo
}
</script>
