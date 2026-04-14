<template>
  <form @submit.prevent="handleSubmit" class="space-y-5">
    <div v-if="erro" class="bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3">
      <p class="text-red-400 text-sm font-body">{{ erro }}</p>
    </div>

    <div>
      <label for="login-email" class="block font-body text-sm text-gray-300 mb-1.5">Email</label>
      <input
        id="login-email"
        v-model="email"
        type="email"
        placeholder="seu@email.com"
        class="w-full px-4 py-3 rounded-lg bg-surface2 border border-surface3 text-off-white
               font-body text-sm placeholder-gray-500
               focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/30
               transition-colors duration-200"
      />
    </div>

    <div>
      <label for="login-senha" class="block font-body text-sm text-gray-300 mb-1.5">Senha</label>
      <input
        id="login-senha"
        v-model="senha"
        type="password"
        placeholder="Sua senha"
        class="w-full px-4 py-3 rounded-lg bg-surface2 border border-surface3 text-off-white
               font-body text-sm placeholder-gray-500
               focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/30
               transition-colors duration-200"
      />
    </div>

    <button
      type="submit"
      :disabled="carregando"
      class="w-full py-3 rounded-lg bg-primary text-dark font-heading font-bold text-base
             hover:bg-primary-dark transition-colors duration-200
             disabled:opacity-50 disabled:cursor-not-allowed"
    >
      {{ carregando ? 'Entrando...' : 'Entrar' }}
    </button>
  </form>
</template>

<script setup>
import { ref } from 'vue'
import { useAuthStore } from '@/stores/authStore.js'

const emit = defineEmits(['login-sucesso'])
const authStore = useAuthStore()

const email = ref('')
const senha = ref('')
const erro = ref('')
const carregando = ref(false)

async function handleSubmit() {
  erro.value = ''

  if (!email.value || !senha.value) {
    erro.value = 'Preencha todos os campos'
    return
  }

  carregando.value = true

  try {
    const resposta = await authStore.login({ email: email.value, senha: senha.value })
    if (resposta.success) {
      emit('login-sucesso')
    }
  } catch (err) {
    erro.value = err.response?.data?.error || 'Erro ao fazer login. Tente novamente.'
  } finally {
    carregando.value = false
  }
}
</script>
