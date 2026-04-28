import { env } from '../config/env.js'

const CATALOG_BASE = 'https://uzjxyrtbszreqxjvpzpv.supabase.co/functions/v1/public-catalog-phase1'
const DETAIL_BASE = 'https://www.apiautodata.com.br'

const COMBUSTIVEL_FILTERS = ['Gasolina', 'Flex', 'Etanol', 'Diesel']
const EXCLUDE_TERMS = ['elétrico', 'eletrico', 'híbrido', 'hibrido', 'plug', 'phev', 'bev']

function getHeaders() {
  if (!env.AUTODATA_PUBLIC_KEY || !env.AUTODATA_SECRET_KEY) {
    throw new Error(
      'AUTODATA_PUBLIC_KEY e AUTODATA_SECRET_KEY devem estar configurados no .env'
    )
  }
  return {
    'X-API-Key': env.AUTODATA_PUBLIC_KEY,
    'X-API-Secret': env.AUTODATA_SECRET_KEY,
  }
}

async function getJson(url, params = {}) {
  const search = new URLSearchParams(params).toString()
  const fullUrl = search ? `${url}?${search}` : url

  let tentativa = 0
  const maxTentativas = 3

  while (tentativa < maxTentativas) {
    const res = await fetch(fullUrl, { headers: getHeaders() })

    if (res.status === 429) {
      const retryAfter = Number(res.headers.get('Retry-After') || 5) * 1000
      await new Promise((r) => setTimeout(r, retryAfter))
      tentativa++
      continue
    }

    if (!res.ok) {
      throw new Error(`AutoData HTTP ${res.status}: ${url}`)
    }

    return res.json()
  }

  throw new Error(`AutoData: máximo de tentativas atingido para ${url}`)
}

// Normaliza string para comparação: remove acentos, lowercase, trim
function normalizar(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
}

// Verifica se o query tem similaridade suficiente com o texto do veículo
// Exige que pelo menos 60% das palavras do query estejam presentes no texto
function temSimilaridade(texto, query) {
  const palavrasQuery = normalizar(query).split(/\s+/).filter(Boolean)
  if (!palavrasQuery.length) return false
  const textoNorm = normalizar(texto)
  const matches = palavrasQuery.filter((p) => textoNorm.includes(p))
  return matches.length / palavrasQuery.length >= 0.6
}

async function listarPagina(combustivel, page) {
  const body = await getJson(`${CATALOG_BASE}/catalog/vehicles`, {
    combustivel,
    page,
    page_size: 100,
  })
  const items = body?.data?.data?.items ?? []
  const totalPages = body?.data?.meta?.pagination?.total_pages ?? 1
  return { items, totalPages }
}

/**
 * Busca veículos no catálogo AutoData filtrando por similaridade ao query.
 * Consulta a página 1 de cada tipo de combustível (Gasolina, Flex, Etanol).
 * Retorna até 10 candidatos com dados básicos de catálogo.
 */
export async function buscarNoCatalogo(query) {
  const vistos = new Set()
  const candidatos = []

  for (const combustivel of COMBUSTIVEL_FILTERS) {
    if (candidatos.length >= 10) break

    let items
    try {
      ;({ items } = await listarPagina(combustivel, 1))
    } catch {
      continue
    }

    for (const item of items) {
      if (candidatos.length >= 10) break

      const vid = item.id
      if (!vid || vistos.has(vid)) continue

      const combRaw = normalizar(item.combustivel || '')
      if (EXCLUDE_TERMS.some((t) => combRaw.includes(t))) continue

      const textoVeiculo = `${item.marca || ''} ${item.modelo || ''}`
      if (!temSimilaridade(textoVeiculo, query)) continue

      vistos.add(vid)
      candidatos.push(item)
    }
  }

  return candidatos
}

/**
 * Busca dados de consumo de um veículo pelo ID AutoData.
 * Retorna null se não encontrar.
 */
export async function buscarConsumo(autodataId) {
  try {
    const body = await getJson(`${DETAIL_BASE}/public-vehicles/${autodataId}/consumption`)
    return body?.data ?? null
  } catch {
    return null
  }
}

/**
 * Combina item do catálogo + consumo em um registro normalizado para o banco.
 * Retorna null se não houver dado mínimo de consumo.
 */
export function normalizarRegistro(item, consumo) {
  const cidadeGas = consumo?.gasolinaCidadeKmL ?? null
  const estradaGas = consumo?.gasolinaEstradaKmL ?? null
  const cidadeEta = consumo?.etanolCidadeKmL ?? null
  const estradaEta = consumo?.etanolEstradaKmL ?? null

  const cidade = cidadeGas || cidadeEta
  const estrada = estradaGas || estradaEta

  if (!cidade && !estrada) return null

  // Média ponderada 55% cidade / 45% estrada (padrão INMETRO)
  let medio
  if (cidade && estrada) {
    medio = Math.round((cidade * 0.55 + estrada * 0.45) * 100) / 100
  } else {
    medio = cidade || estrada
  }

  return {
    autodata_id: String(item.id),
    marca: item.marca || '',
    nome: item.modelo || '',
    ano: item.ano ? Number(item.ano) : new Date().getFullYear(),
    consumo: medio,
    consumo_cidade: cidade,
    consumo_estrada: estrada,
    classificacao_inmetro: consumo?.classificacaoRelativa ?? null,
  }
}
