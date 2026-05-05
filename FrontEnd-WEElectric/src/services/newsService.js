import api from './api.js'

export async function buscarNoticias() {
  const { data } = await api.get('/v1/noticias')

  if (!data.success) {
    throw new Error('Nenhuma notícia encontrada')
  }

  return data.data
}
