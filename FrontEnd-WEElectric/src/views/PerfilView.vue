<template>
  <DefaultLayout>
    <section class="min-h-[calc(100vh-80px)] md:min-h-[calc(100vh-96px)] bg-dark px-4 py-12">
      <div class="w-full max-w-2xl mx-auto animate-fade-in">
        <div class="bg-surface rounded-2xl border border-surface3 p-8">
          <div class="flex flex-col items-center mb-8">
            <div class="w-20 h-20 rounded-full bg-surface2 border border-surface3 flex items-center justify-center mb-4">
              <svg class="w-10 h-10 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"
                  d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
            </div>
            <h1 class="font-heading font-bold text-2xl text-off-white">Meu perfil</h1>
            <p class="font-body text-sm text-gray-400 mt-1">Dados pessoais da sua conta</p>
          </div>

          <div v-if="!editando && usuario" class="space-y-6">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 font-body text-sm">
              <div>
                <span class="block text-xs uppercase tracking-wide text-gray-400 mb-1">Nome completo</span>
                <span class="block text-off-white">{{ usuario.nome_completo || '—' }}</span>
              </div>
              <div>
                <span class="block text-xs uppercase tracking-wide text-gray-400 mb-1">Email</span>
                <span class="block text-off-white">{{ usuario.email || '—' }}</span>
              </div>
              <div>
                <span class="block text-xs uppercase tracking-wide text-gray-400 mb-1">Sexo</span>
                <span class="block text-off-white">{{ formatarSexo(usuario.sexo) }}</span>
              </div>
              <div>
                <span class="block text-xs uppercase tracking-wide text-gray-400 mb-1">Data de nascimento</span>
                <span class="block text-off-white">{{ formatarData(usuario.data_nascimento) }}</span>
              </div>
            </div>

            <div>
              <h3 class="font-body text-xs uppercase tracking-wide text-gray-400 mb-3">Endereço</h3>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 font-body text-sm">
                <div>
                  <span class="block text-xs uppercase tracking-wide text-gray-400 mb-1">Rua</span>
                  <span class="block text-off-white">{{ usuario.rua }}, {{ usuario.numero }}</span>
                </div>
                <div>
                  <span class="block text-xs uppercase tracking-wide text-gray-400 mb-1">Bairro</span>
                  <span class="block text-off-white">{{ usuario.bairro }}</span>
                </div>
                <div>
                  <span class="block text-xs uppercase tracking-wide text-gray-400 mb-1">Cidade / Estado</span>
                  <span class="block text-off-white">{{ usuario.cidade }}/{{ usuario.estado }}</span>
                </div>
                <div>
                  <span class="block text-xs uppercase tracking-wide text-gray-400 mb-1">CEP</span>
                  <span class="block text-off-white">{{ usuario.cep }}</span>
                </div>
              </div>
            </div>

            <div>
              <h3 class="font-body text-xs uppercase tracking-wide text-gray-400 mb-3">Veículos</h3>
              <div class="flex flex-wrap gap-2">
                <span
                  v-for="tipo in usuario.tipos_veiculo"
                  :key="tipo"
                  class="px-3 py-1 rounded-full bg-surface2 border border-surface3 text-off-white font-body text-xs"
                >
                  {{ formatarTipo(tipo) }}
                </span>
              </div>
            </div>

            <div class="flex gap-3 pt-4">
              <button
                @click="editando = true"
                class="flex-1 py-3 rounded-lg bg-primary text-dark font-heading font-bold text-sm hover:bg-primary-dark transition-colors duration-200"
              >
                Editar dados
              </button>
              <button
                @click="handleLogout"
                class="flex-1 py-3 rounded-lg border border-surface3 text-gray-300 font-body text-sm hover:border-red-500/40 hover:text-red-400 transition-colors duration-200"
              >
                Sair da conta
              </button>
            </div>
          </div>

          <FormPerfilEditar
            v-else-if="editando && usuario"
            :usuario="usuario"
            @cancelar="editando = false"
            @salvo="editando = false"
          />
        </div>
      </div>
    </section>
  </DefaultLayout>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import FormPerfilEditar from '@/components/FormPerfilEditar.vue'
import { useAuthStore } from '@/stores/authStore.js'

const router = useRouter()
const authStore = useAuthStore()

const editando = ref(false)
const usuario = computed(() => authStore.usuario)

function handleLogout() {
  authStore.logout()
  router.push('/')
}

function formatarSexo(s) {
  const mapa = { masculino: 'Masculino', feminino: 'Feminino', outro: 'Outro', prefiro_nao_dizer: 'Prefiro não dizer' }
  return mapa[s] || '—'
}

function formatarData(d) {
  if (!d) return '—'
  const iso = String(d).slice(0, 10)
  const [y, m, day] = iso.split('-')
  return `${day}/${m}/${y}`
}

function formatarTipo(t) {
  const mapa = { combustao: 'Combustão', eletrico: 'Elétrico', hibrido: 'Híbrido' }
  return mapa[t] || t
}
</script>
