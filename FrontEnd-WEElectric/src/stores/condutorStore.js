import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  getPerfilCondutor,
  salvarPerfilCondutor,
  atualizarCampoCondutor,
} from '../services/api.js'

export const useCondutorStore = defineStore('condutor', () => {
  const perfil = ref(null)
  const carregando = ref(false)
  const erro = ref(null)

  const temPerfil = computed(() => perfil.value !== null)

  async function buscarMeuPerfil() {
    carregando.value = true
    erro.value = null
    try {
      const { data } = await getPerfilCondutor()
      perfil.value = data.data
    } catch (err) {
      if (err.response?.status === 404) {
        perfil.value = null
      } else {
        erro.value = err.response?.data?.error || 'Erro ao carregar perfil'
        throw err
      }
    } finally {
      carregando.value = false
    }
  }

  async function salvarPerfil(dados) {
    carregando.value = true
    erro.value = null
    try {
      const { data } = await salvarPerfilCondutor(dados)
      perfil.value = data.data
      return data
    } catch (err) {
      erro.value = err.response?.data?.error || 'Erro ao salvar perfil'
      throw err
    } finally {
      carregando.value = false
    }
  }

  async function atualizarCampo(dados) {
    carregando.value = true
    erro.value = null
    try {
      const { data } = await atualizarCampoCondutor(dados)
      perfil.value = data.data
      return data
    } catch (err) {
      erro.value = err.response?.data?.error || 'Erro ao atualizar perfil'
      throw err
    } finally {
      carregando.value = false
    }
  }

  function limpar() {
    perfil.value = null
    erro.value = null
  }

  return {
    perfil,
    carregando,
    erro,
    temPerfil,
    buscarMeuPerfil,
    salvarPerfil,
    atualizarCampo,
    limpar,
  }
})
