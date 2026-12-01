import axios from 'axios'
import { env } from '../config/env.js'

const GNEWS_BASE_URL = 'https://gnews.io/api/v4'

const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
const IMAGEM_FALLBACK = 'https://images.unsplash.com/photo-1609091839311-d5365f9ff1c5?w=600&q=80'

function formatarData(isoString) {
  const date = new Date(isoString)
  return `${MESES[date.getMonth()]} ${date.getFullYear()}`
}

function inferirCategoria(title, description) {
  const texto = (title + ' ' + (description || '')).toLowerCase()
  if (/lança|novo modelo|estreia|apresenta/.test(texto)) return 'Lançamentos'
  if (/carregad|infraestrutura|rede|ponto de carga/.test(texto)) return 'Infraestrutura'
  if (/govern|ipi|imposto|política|incentiv|\blei\b/.test(texto)) return 'Política'
  if (/compar|melhor|ranking|\bvs\b/.test(texto)) return 'Comparativos'
  if (/review|avali|test drive|vale a pena/.test(texto)) return 'Reviews'
  if (/economia|custo|preço|quanto custa|calcul/.test(texto)) return 'Guias'
  return 'Mercado EV'
}

function mapearArtigo(article, index) {
  return {
    title: article.title,
    resumo: article.description || '',
    categoria: inferirCategoria(article.title, article.description),
    data: formatarData(article.publishedAt),
    image: article.image || IMAGEM_FALLBACK,
    url: article.url,
    trending: index < 2,
  }
}

export async function buscarNoticias() {
  if (env.WE_ENV === 'local') {
    const error = new Error('Notícias externas indisponíveis no ambiente local')
    error.status = 503
    throw error
  }
  const apikey = process.env.GNEWS_API_KEY
  const { data } = await axios.get(`${GNEWS_BASE_URL}/search`, {
    params: { q: 'carro elétrico brasil', lang: 'pt', max: 10, apikey },
  })

  if (!data.articles || data.articles.length === 0) {
    throw new Error('Nenhuma notícia encontrada')
  }

  const artigos = data.articles.map(mapearArtigo)
  return { destaque: artigos[0], noticias: artigos.slice(1) }
}
