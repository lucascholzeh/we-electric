import api from './api.js'

const TOKEN_KEY = 'we_electric_token'
const USER_KEY = 'we_electric_user'

export async function registrar(dados) {
  const { data } = await api.post('/v1/auth/register', dados)
  if (data.success) {
    localStorage.setItem(TOKEN_KEY, data.data.token)
    localStorage.setItem(USER_KEY, JSON.stringify(data.data.user))
  }
  return data
}

export async function login(credenciais) {
  const { data } = await api.post('/v1/auth/login', credenciais)
  if (data.success) {
    localStorage.setItem(TOKEN_KEY, data.data.token)
    localStorage.setItem(USER_KEY, JSON.stringify(data.data.user))
  }
  return data
}

export async function obterPerfil() {
  const { data } = await api.get('/v1/auth/me')
  return data
}

export async function atualizarPerfilBasico(dados) {
  const { data } = await api.put('/v1/auth/me', dados)
  if (data.success) {
    localStorage.setItem(USER_KEY, JSON.stringify(data.data))
  }
  return data
}

export function logout() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY)
}

export function getUsuarioSalvo() {
  const raw = localStorage.getItem(USER_KEY)
  return raw ? JSON.parse(raw) : null
}

export function estaAutenticado() {
  return !!getToken()
}
