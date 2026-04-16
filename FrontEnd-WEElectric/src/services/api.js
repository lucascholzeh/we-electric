import axios from 'axios'

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api'

const api = axios.create({
  baseURL: BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('we_electric_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('we_electric_token')
      localStorage.removeItem('we_electric_user')
    }
    return Promise.reject(error)
  }
)

// Veículos
export const getVeiculos = () => api.get('/veiculos')
export const getVeiculoPorId = (id) => api.get(`/veiculos/${id}`)

// Modelos / Marcas (Compare Modelos)
export const getMarcas = () => api.get('/v1/marcas')
export const getModelos = (params) => api.get('/v1/modelos', { params })
export const getModeloPorId = (id) => api.get(`/v1/modelos/${id}`)

// Match
export const matchVeiculos = (criterios) => api.post('/match', criterios)

// Notícias
export const getNoticias = () => api.get('/noticias')
export const getNoticiaPorId = (id) => api.get(`/noticias/${id}`)

// Calculadora
export const calcularEconomia = (parametros) => api.post('/calculadora', parametros)

// Área do Condutor (perfil avançado — sempre opera sobre o usuário autenticado)
export const getPerfilCondutor = () => api.get('/v1/condutores/me')
export const salvarPerfilCondutor = (dados) => api.put('/v1/condutores/me', dados)
export const atualizarCampoCondutor = (dados) => api.patch('/v1/condutores/me', dados)

export default api
