import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import * as authService from '../services/authService.js'

export const useAuthStore = defineStore('auth', () => {
  const usuario = ref(authService.getUsuarioSalvo())
  const token = ref(authService.getToken())

  const estaAutenticado = computed(() => !!token.value)
  const primeiroNome = computed(() => {
    if (!usuario.value?.nome_completo) return ''
    return usuario.value.nome_completo.split(' ')[0]
  })

  async function login(credenciais) {
    const resposta = await authService.login(credenciais)
    if (resposta.success) {
      usuario.value = resposta.data.user
      token.value = resposta.data.token
    }
    return resposta
  }

  async function registrar(dados) {
    const resposta = await authService.registrar(dados)
    if (resposta.success) {
      usuario.value = resposta.data.user
      token.value = resposta.data.token
    }
    return resposta
  }

  async function atualizarPerfil(dados) {
    const resposta = await authService.atualizarPerfilBasico(dados)
    if (resposta.success) {
      usuario.value = resposta.data
    }
    return resposta
  }

  async function recarregarPerfil() {
    const resposta = await authService.obterPerfil()
    if (resposta.success) {
      usuario.value = resposta.data
      localStorage.setItem('we_electric_user', JSON.stringify(resposta.data))
    }
    return resposta
  }

  function logout() {
    authService.logout()
    usuario.value = null
    token.value = null
  }

  return {
    usuario,
    token,
    estaAutenticado,
    primeiroNome,
    login,
    registrar,
    atualizarPerfil,
    recarregarPerfil,
    logout,
  }
})
