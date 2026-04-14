<template>
  <form @submit.prevent="handleSubmit" class="space-y-5">
    <div v-if="erroGeral" class="bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3">
      <p class="text-red-400 text-sm font-body">{{ erroGeral }}</p>
    </div>

    <div>
      <label for="pe-nome" class="block font-body text-sm text-gray-300 mb-1.5">Nome completo</label>
      <input
        id="pe-nome"
        v-model="form.nome_completo"
        type="text"
        class="w-full px-4 py-3 rounded-lg bg-surface2 border border-surface3 text-off-white
               font-body text-sm placeholder-gray-500
               focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/30
               transition-colors duration-200"
      />
      <p v-if="erros.nome_completo" class="text-red-400 text-xs mt-1 font-body">{{ erros.nome_completo }}</p>
    </div>

    <div class="relative overflow-hidden">
      <label for="pe-sexo" class="block font-body text-sm text-gray-300 mb-1.5">Sexo</label>
      <select
        id="pe-sexo"
        v-model="form.sexo"
        class="w-full px-4 pr-10 py-3 rounded-lg bg-surface2 border border-surface3 text-off-white
               font-body text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/30
               transition-colors duration-200 appearance-none box-border"
      >
        <option value="" disabled>Selecione</option>
        <option value="masculino">Masculino</option>
        <option value="feminino">Feminino</option>
        <option value="outro">Outro</option>
        <option value="prefiro_nao_dizer">Prefiro não dizer</option>
      </select>
      <div class="pointer-events-none absolute right-4 top-1/2 mt-3 -translate-y-1/2 text-gray-400 text-xs">▼</div>
    </div>

    <div>
      <label for="pe-nasc" class="block font-body text-sm text-gray-300 mb-1.5">Data de nascimento</label>
      <input
        id="pe-nasc"
        v-model="form.data_nascimento"
        type="date"
        class="w-full px-4 py-3 rounded-lg bg-surface2 border border-surface3 text-off-white
               font-body text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/30
               transition-colors duration-200"
      />
    </div>

    <fieldset class="space-y-4">
      <legend class="block font-body text-sm text-gray-300 mb-1.5">Endereço</legend>

      <div class="grid grid-cols-3 gap-3">
        <div class="col-span-2">
          <label for="pe-rua" class="block font-body text-xs text-gray-400 mb-1">Rua</label>
          <input id="pe-rua" v-model="form.rua" type="text" class="w-full px-4 py-3 rounded-lg bg-surface2 border border-surface3 text-off-white font-body text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/30 transition-colors duration-200" />
        </div>
        <div>
          <label for="pe-num" class="block font-body text-xs text-gray-400 mb-1">Número</label>
          <input id="pe-num" v-model="form.numero" type="text" class="w-full px-4 py-3 rounded-lg bg-surface2 border border-surface3 text-off-white font-body text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/30 transition-colors duration-200" />
        </div>
      </div>

      <div>
        <label for="pe-bairro" class="block font-body text-xs text-gray-400 mb-1">Bairro</label>
        <input id="pe-bairro" v-model="form.bairro" type="text" class="w-full px-4 py-3 rounded-lg bg-surface2 border border-surface3 text-off-white font-body text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/30 transition-colors duration-200" />
      </div>

      <div class="grid grid-cols-3 gap-3">
        <div class="col-span-2">
          <label for="pe-cidade" class="block font-body text-xs text-gray-400 mb-1">Cidade</label>
          <input id="pe-cidade" v-model="form.cidade" type="text" class="w-full px-4 py-3 rounded-lg bg-surface2 border border-surface3 text-off-white font-body text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/30 transition-colors duration-200" />
        </div>
        <div>
          <label for="pe-estado" class="block font-body text-xs text-gray-400 mb-1">Estado</label>
          <input id="pe-estado" v-model="form.estado" type="text" maxlength="2" class="w-full px-4 py-3 rounded-lg bg-surface2 border border-surface3 text-off-white font-body text-sm uppercase focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/30 transition-colors duration-200" />
        </div>
      </div>

      <div>
        <label for="pe-cep" class="block font-body text-xs text-gray-400 mb-1">CEP</label>
        <input id="pe-cep" v-model="form.cep" type="text" maxlength="9" class="w-full px-4 py-3 rounded-lg bg-surface2 border border-surface3 text-off-white font-body text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/30 transition-colors duration-200" />
        <p v-if="erros.cep" class="text-red-400 text-xs mt-1 font-body">{{ erros.cep }}</p>
      </div>
    </fieldset>

    <div>
      <label class="block font-body text-sm text-gray-300 mb-3">Tipos de veículo</label>
      <div class="flex flex-wrap justify-center gap-2">
        <label
          v-for="tipo in opcoesVeiculo"
          :key="tipo.value"
          class="flex items-center gap-2 px-3 py-2 rounded-lg bg-surface2 border border-surface3 cursor-pointer transition-colors duration-200 hover:border-primary/40 whitespace-nowrap"
          :class="form.tipos_veiculo.includes(tipo.value) ? 'border-primary/60 bg-primary/5' : ''"
        >
          <input type="checkbox" :value="tipo.value" v-model="form.tipos_veiculo" class="accent-primary w-4 h-4" />
          <span class="font-body text-xs sm:text-sm text-gray-300">{{ tipo.label }}</span>
        </label>
      </div>
      <p v-if="erros.tipos_veiculo" class="text-red-400 text-xs mt-1 font-body">{{ erros.tipos_veiculo }}</p>
    </div>

    <div class="flex gap-3">
      <button
        type="button"
        @click="$emit('cancelar')"
        class="flex-1 py-3 rounded-lg border border-surface3 text-gray-300 font-body text-sm hover:border-gray-500 hover:text-off-white transition-colors duration-200"
      >
        Cancelar
      </button>
      <button
        type="submit"
        :disabled="carregando"
        class="flex-1 py-3 rounded-lg bg-primary text-dark font-heading font-bold text-sm hover:bg-primary-dark transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {{ carregando ? 'Salvando...' : 'Salvar' }}
      </button>
    </div>
  </form>
</template>

<script setup>
import { reactive, ref } from 'vue'
import { useAuthStore } from '@/stores/authStore.js'

const props = defineProps({
  usuario: { type: Object, required: true },
})
const emit = defineEmits(['cancelar', 'salvo'])
const authStore = useAuthStore()

const form = reactive({
  nome_completo: props.usuario.nome_completo || '',
  sexo: props.usuario.sexo || '',
  data_nascimento: (props.usuario.data_nascimento || '').slice(0, 10),
  rua: props.usuario.rua || '',
  numero: props.usuario.numero || '',
  bairro: props.usuario.bairro || '',
  cidade: props.usuario.cidade || '',
  estado: props.usuario.estado || '',
  cep: props.usuario.cep || '',
  tipos_veiculo: [...(props.usuario.tipos_veiculo || [])],
})

const erros = reactive({})
const erroGeral = ref('')
const carregando = ref(false)

const opcoesVeiculo = [
  { value: 'combustao', label: 'Combustão' },
  { value: 'eletrico', label: 'Elétrico' },
  { value: 'hibrido', label: 'Híbrido' },
]

function validar() {
  Object.keys(erros).forEach(k => delete erros[k])
  let ok = true
  if (!form.nome_completo || form.nome_completo.length < 3) { erros.nome_completo = 'Nome deve ter pelo menos 3 caracteres'; ok = false }
  if (!form.cep || !/^\d{5}-?\d{3}$/.test(form.cep)) { erros.cep = 'CEP inválido (ex: 88900-000)'; ok = false }
  if (form.tipos_veiculo.length === 0) { erros.tipos_veiculo = 'Selecione pelo menos um tipo de veículo'; ok = false }
  return ok
}

async function handleSubmit() {
  erroGeral.value = ''
  if (!validar()) return
  carregando.value = true
  try {
    const resposta = await authStore.atualizarPerfil({
      nome_completo: form.nome_completo,
      sexo: form.sexo,
      data_nascimento: form.data_nascimento,
      rua: form.rua,
      numero: form.numero,
      bairro: form.bairro,
      cidade: form.cidade,
      estado: form.estado.toUpperCase(),
      cep: form.cep,
      tipos_veiculo: [...form.tipos_veiculo],
    })
    if (resposta.success) emit('salvo')
  } catch (err) {
    erroGeral.value = err.response?.data?.error || 'Erro ao salvar. Tente novamente.'
  } finally {
    carregando.value = false
  }
}
</script>
