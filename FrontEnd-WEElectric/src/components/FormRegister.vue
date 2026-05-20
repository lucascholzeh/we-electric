<template>
  <form @submit.prevent="handleSubmit" class="space-y-5">
    <div v-if="erroGeral" class="bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3">
      <p class="text-red-400 text-sm font-body">{{ erroGeral }}</p>
    </div>

    <!-- Nome completo -->
    <div>
      <label for="reg-nome" class="block text-mono-label text-gray-400 mb-2">Nome completo</label>
      <input
        id="reg-nome"
        v-model="form.nome_completo"
        type="text"
        placeholder="Seu nome completo"
        class="w-full px-4 py-3 rounded-lg bg-surface2/60 border border-surface3 text-off-white
               font-body text-sm placeholder-gray-600
               focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/25
               transition-colors duration-200"
      />
      <p v-if="erros.nome_completo" class="text-red-400 text-xs mt-1 font-body">{{ erros.nome_completo }}</p>
    </div>

    <!-- Sexo -->
    <div class="relative overflow-hidden">
      <label for="reg-sexo" class="block text-mono-label text-gray-400 mb-2">Sexo</label>
      <select
        id="reg-sexo"
        v-model="form.sexo"
        class="w-full px-4 pr-10 py-3 rounded-lg bg-surface2/60 border border-surface3 text-off-white
               font-body text-sm
               focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/25
               transition-colors duration-200
               appearance-none box-border"
      >
        <option value="" disabled class="text-gray-500">Selecione</option>
        <option value="masculino">Masculino</option>
        <option value="feminino">Feminino</option>
        <option value="outro">Outro</option>
        <option value="prefiro_nao_dizer">Prefiro não dizer</option>
      </select>
      <div class="pointer-events-none absolute right-4 top-1/2 mt-3 -translate-y-1/2 text-gray-400 text-xs">
        ▼
      </div>
      <p v-if="erros.sexo" class="text-red-400 text-xs mt-1 font-body">{{ erros.sexo }}</p>
    </div>

    <!-- Data de nascimento -->
    <div>
      <label for="reg-nascimento" class="block text-mono-label text-gray-400 mb-2">Data de nascimento</label>
      <input
        id="reg-nascimento"
        v-model="form.data_nascimento"
        type="date"
        class="w-full px-4 py-3 rounded-lg bg-surface2/60 border border-surface3 text-off-white
               font-body text-sm
               focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/30
               transition-colors duration-200"
      />
      <p v-if="erros.data_nascimento" class="text-red-400 text-xs mt-1 font-body">{{ erros.data_nascimento }}</p>
    </div>

    <!-- Email -->
    <div>
      <label for="reg-email" class="block text-mono-label text-gray-400 mb-2">Email</label>
      <input
        id="reg-email"
        v-model="form.email"
        type="email"
        placeholder="seu@email.com"
        class="w-full px-4 py-3 rounded-lg bg-surface2/60 border border-surface3 text-off-white
               font-body text-sm placeholder-gray-600
               focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/25
               transition-colors duration-200"
      />
      <p v-if="erros.email" class="text-red-400 text-xs mt-1 font-body">{{ erros.email }}</p>
    </div>

    <!-- Senha -->
    <div>
      <label for="reg-senha" class="block text-mono-label text-gray-400 mb-2">Senha</label>
      <input
        id="reg-senha"
        v-model="form.senha"
        type="password"
        placeholder="Mínimo 6 caracteres"
        class="w-full px-4 py-3 rounded-lg bg-surface2/60 border border-surface3 text-off-white
               font-body text-sm placeholder-gray-600
               focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/25
               transition-colors duration-200"
      />
      <p v-if="erros.senha" class="text-red-400 text-xs mt-1 font-body">{{ erros.senha }}</p>
    </div>

    <!-- Confirmar senha -->
    <div>
      <label for="reg-confirmar" class="block text-mono-label text-gray-400 mb-2">Confirmar senha</label>
      <input
        id="reg-confirmar"
        v-model="confirmarSenha"
        type="password"
        placeholder="Repita a senha"
        class="w-full px-4 py-3 rounded-lg bg-surface2/60 border border-surface3 text-off-white
               font-body text-sm placeholder-gray-600
               focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/25
               transition-colors duration-200"
      />
      <p v-if="erros.confirmar_senha" class="text-red-400 text-xs mt-1 font-body">{{ erros.confirmar_senha }}</p>
    </div>

    <!-- Endereço -->
    <fieldset class="space-y-4">
      <legend class="block text-mono-label text-gray-400 mb-3">Endereço</legend>

      <!-- Rua + Número -->
      <div class="grid grid-cols-3 gap-3">
        <div class="col-span-2">
          <label for="reg-rua" class="block text-mono-label text-gray-500 mb-1.5">Rua</label>
          <input
            id="reg-rua"
            v-model="form.rua"
            type="text"
            placeholder="Ex: Rua das Flores"
            class="w-full px-4 py-3 rounded-lg bg-surface2/60 border border-surface3 text-off-white
                   font-body text-sm placeholder-gray-600
                   focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/25
                   transition-colors duration-200"
          />
          <p v-if="erros.rua" class="text-red-400 text-xs mt-1 font-body">{{ erros.rua }}</p>
        </div>
        <div>
          <label for="reg-numero" class="block text-mono-label text-gray-500 mb-1.5">Número</label>
          <input
            id="reg-numero"
            v-model="form.numero"
            type="text"
            placeholder="123"
            class="w-full px-4 py-3 rounded-lg bg-surface2/60 border border-surface3 text-off-white
                   font-body text-sm placeholder-gray-600
                   focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/25
                   transition-colors duration-200"
          />
          <p v-if="erros.numero" class="text-red-400 text-xs mt-1 font-body">{{ erros.numero }}</p>
        </div>
      </div>

      <!-- Bairro -->
      <div>
        <label for="reg-bairro" class="block text-mono-label text-gray-500 mb-1.5">Bairro</label>
        <input
          id="reg-bairro"
          v-model="form.bairro"
          type="text"
          placeholder="Ex: Centro"
          class="w-full px-4 py-3 rounded-lg bg-surface2/60 border border-surface3 text-off-white
                 font-body text-sm placeholder-gray-600
                 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/25
                 transition-colors duration-200"
        />
        <p v-if="erros.bairro" class="text-red-400 text-xs mt-1 font-body">{{ erros.bairro }}</p>
      </div>

      <!-- Cidade + Estado -->
      <div class="grid grid-cols-3 gap-3">
        <div class="col-span-2">
          <label for="reg-cidade" class="block text-mono-label text-gray-500 mb-1.5">Cidade</label>
          <input
            id="reg-cidade"
            v-model="form.cidade"
            type="text"
            placeholder="Ex: Araranguá"
            class="w-full px-4 py-3 rounded-lg bg-surface2/60 border border-surface3 text-off-white
                   font-body text-sm placeholder-gray-600
                   focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/25
                   transition-colors duration-200"
          />
          <p v-if="erros.cidade" class="text-red-400 text-xs mt-1 font-body">{{ erros.cidade }}</p>
        </div>
        <div>
          <label for="reg-estado" class="block text-mono-label text-gray-500 mb-1.5">Estado</label>
          <input
            id="reg-estado"
            v-model="form.estado"
            type="text"
            placeholder="SC"
            maxlength="2"
            class="w-full px-4 py-3 rounded-lg bg-surface2/60 border border-surface3 text-off-white
                   font-body text-sm placeholder-gray-500 uppercase
                   focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/30
                   transition-colors duration-200"
          />
          <p v-if="erros.estado" class="text-red-400 text-xs mt-1 font-body">{{ erros.estado }}</p>
        </div>
      </div>

      <!-- CEP -->
      <div>
        <label for="reg-cep" class="block text-mono-label text-gray-500 mb-1.5">CEP</label>
        <input
          id="reg-cep"
          v-model="form.cep"
          type="text"
          placeholder="88900-000"
          maxlength="9"
          class="w-full px-4 py-3 rounded-lg bg-surface2/60 border border-surface3 text-off-white
                 font-body text-sm placeholder-gray-600
                 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/25
                 transition-colors duration-200"
        />
        <p v-if="erros.cep" class="text-red-400 text-xs mt-1 font-body">{{ erros.cep }}</p>
      </div>
    </fieldset>

    <!-- Tipos de veículo -->
    <div>
      <label class="block font-body text-sm text-gray-300 mb-3">Tipos de veículo</label>
      <div class="flex flex-wrap justify-center gap-2">
        <label
          v-for="tipo in opcoesVeiculo"
          :key="tipo.value"
          class="flex items-center gap-2 px-3 py-2 rounded-lg bg-surface2 border border-surface3
                 cursor-pointer transition-colors duration-200 hover:border-primary/40
                 whitespace-nowrap"
          :class="form.tipos_veiculo.includes(tipo.value) ? 'border-primary/60 bg-primary/5' : ''"
        >
          <input
            type="checkbox"
            :value="tipo.value"
            v-model="form.tipos_veiculo"
            class="accent-primary w-4 h-4"
          />
          <span class="font-body text-xs sm:text-sm text-gray-300">{{ tipo.label }}</span>
        </label>
      </div>
      <p v-if="erros.tipos_veiculo" class="text-red-400 text-xs mt-1 font-body">{{ erros.tipos_veiculo }}</p>
    </div>

    <button
      type="submit"
      :disabled="carregando"
      class="w-full py-3 rounded-lg bg-primary text-dark font-heading font-bold text-base
             hover:bg-primary-dark transition-colors duration-200
             disabled:opacity-50 disabled:cursor-not-allowed"
    >
      {{ carregando ? 'Cadastrando...' : 'Criar Conta' }}
    </button>
  </form>
</template>

<script setup>
import { ref, reactive } from 'vue'
import { useAuthStore } from '@/stores/authStore.js'

const emit = defineEmits(['registro-sucesso'])
const authStore = useAuthStore()

const form = reactive({
  nome_completo: '',
  sexo: '',
  data_nascimento: '',
  email: '',
  senha: '',
  rua: '',
  numero: '',
  bairro: '',
  cidade: '',
  estado: '',
  cep: '',
  tipos_veiculo: [],
})

const confirmarSenha = ref('')
const erros = reactive({})
const erroGeral = ref('')
const carregando = ref(false)

const opcoesVeiculo = [
  { value: 'combustao', label: 'Combustão'},
  { value: 'eletrico', label: 'Elétrico'},
  { value: 'hibrido', label: 'Híbrido'},
]

function limparErros() {
  Object.keys(erros).forEach(key => delete erros[key])
  erroGeral.value = ''
}

function validar() {
  limparErros()
  let valido = true

  if (!form.nome_completo || form.nome_completo.length < 3) {
    erros.nome_completo = 'Nome deve ter pelo menos 3 caracteres'
    valido = false
  }

  if (!form.sexo) {
    erros.sexo = 'Selecione uma opção'
    valido = false
  }

  if (!form.data_nascimento) {
    erros.data_nascimento = 'Informe a data de nascimento'
    valido = false
  }

  if (!form.email) {
    erros.email = 'Email é obrigatório'
    valido = false
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
    erros.email = 'Email inválido'
    valido = false
  }

  if (!form.senha || form.senha.length < 6) {
    erros.senha = 'Senha deve ter pelo menos 6 caracteres'
    valido = false
  }

  if (form.senha !== confirmarSenha.value) {
    erros.confirmar_senha = 'As senhas não coincidem'
    valido = false
  }

  if (!form.rua || form.rua.length < 2) {
    erros.rua = 'Rua é obrigatória'
    valido = false
  }

  if (!form.numero) {
    erros.numero = 'Número é obrigatório'
    valido = false
  }

  if (!form.bairro || form.bairro.length < 2) {
    erros.bairro = 'Bairro é obrigatório'
    valido = false
  }

  if (!form.cidade || form.cidade.length < 2) {
    erros.cidade = 'Cidade é obrigatória'
    valido = false
  }

  if (!form.estado || form.estado.length !== 2) {
    erros.estado = 'Estado deve ter 2 caracteres (ex: SC)'
    valido = false
  }

  if (!form.cep || !/^\d{5}-?\d{3}$/.test(form.cep)) {
    erros.cep = 'CEP inválido (ex: 88900-000)'
    valido = false
  }

  if (form.tipos_veiculo.length === 0) {
    erros.tipos_veiculo = 'Selecione pelo menos um tipo de veículo'
    valido = false
  }

  return valido
}

async function handleSubmit() {
  if (!validar()) return

  carregando.value = true

  try {
    const payload = {
      nome_completo: form.nome_completo,
      sexo: form.sexo,
      data_nascimento: form.data_nascimento,
      email: form.email,
      senha: form.senha,
      rua: form.rua,
      numero: form.numero,
      bairro: form.bairro,
      cidade: form.cidade,
      estado: form.estado.toUpperCase(),
      cep: form.cep,
      tipos_veiculo: [...form.tipos_veiculo],
    }

    const resposta = await authStore.registrar(payload)
    if (resposta.success) {
      emit('registro-sucesso')
    }
  } catch (err) {
    erroGeral.value = err.response?.data?.error || 'Erro ao cadastrar. Tente novamente.'
  } finally {
    carregando.value = false
  }
}
</script>
