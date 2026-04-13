// Placeholder pra integração futura com o backend
// Quando estiver pronto, trocar a BASE_URL e as funções já vão funcionar

import axios from 'axios'

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api'

const api = axios.create({
  baseURL: BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Veículos
export const getVeiculos = () => api.get('/veiculos')
export const getVeiculoPorId = (id) => api.get(`/veiculos/${id}`)

// Match
export const matchVeiculos = (criterios) => api.post('/match', criterios)

// Notícias
export const getNoticias = () => api.get('/noticias')
export const getNoticiaPorId = (id) => api.get(`/noticias/${id}`)

// Calculadora
export const calcularEconomia = (parametros) => api.post('/calculadora', parametros)

// Área do Condutor
export const getPerfilCondutor = (userId) => api.get(`/condutores/${userId}`)
export const atualizarPerfilCondutor = (userId, dados) => api.put(`/condutores/${userId}`, dados)
export const atualizarCampoCondutor = (userId, dados) => api.patch(`/condutores/${userId}`, dados)

export default api
