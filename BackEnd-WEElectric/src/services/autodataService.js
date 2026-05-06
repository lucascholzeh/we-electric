import { env } from '../config/env.js'

const CATALOG_BASE = 'https://uzjxyrtbszreqxjvpzpv.supabase.co/functions/v1/public-catalog-phase1'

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

async function listarPagina(combustivel, page, extraParams = {}) {
  const body = await getJson(`${CATALOG_BASE}/catalog/vehicles`, {
    combustivel,
    page,
    page_size: 100,
    ...extraParams,
  })
  const items = body?.data?.data?.items ?? []
  const totalPages =
    body?.data?.data?.pagination?.total_pages ??
    body?.data?.meta?.pagination?.total_pages ??
    1
  return { items, totalPages }
}

/**
 * Busca veículos no catálogo AutoData filtrando por similaridade ao query.
 *
 * Estratégia em duas fases:
 *  1. Extrai a primeira palavra do query como provável marca e tenta filtrar
 *     `marca=...` diretamente — muito mais eficiente que paginar tudo.
 *  2. Fallback: pagina cada combustível até MAX_PAGINAS, filtrando por
 *     similaridade ao query.
 *
 * Lança Error com .status=503 se TODAS as chamadas à API falharem (não
 * apenas "não encontrou" — algo realmente quebrado).
 */
const MAX_PAGINAS_POR_COMBUSTIVEL = 4 // fallback raro — não exagerar

function aceitarItem(item, vistos, query) {
  const vid = item.id
  if (!vid || vistos.has(vid)) return false
  const combRaw = normalizar(item.combustivel_tipo || item.combustivel || '')
  if (EXCLUDE_TERMS.some((t) => combRaw.includes(t))) return false
  const textoVeiculo = `${item.marca || ''} ${item.modelo || ''} ${item.versao || ''}`
  return temSimilaridade(textoVeiculo, query)
}

export async function buscarNoCatalogo(query) {
  const vistos = new Set()
  const candidatos = []

  let totalChamadas = 0
  let chamadasComErro = 0

  // Fase 1: tentar `marca=<primeira-palavra>` por combustível.
  const primeiraPalavra = String(query).trim().split(/\s+/)[0] || ''
  if (primeiraPalavra.length >= 2) {
    for (const combustivel of COMBUSTIVEL_FILTERS) {
      if (candidatos.length >= 10) break
      totalChamadas++
      try {
        const { items } = await listarPagina(combustivel, 1, { marca: primeiraPalavra })
        for (const item of items) {
          if (candidatos.length >= 10) break
          if (!aceitarItem(item, vistos, query)) continue
          vistos.add(item.id)
          candidatos.push(item)
        }
      } catch {
        chamadasComErro++
      }
    }
  }

  // Se já temos resultados suficientes, retorna.
  if (candidatos.length > 0) {
    return candidatos
  }

  // Fase 2: fallback paginando por combustível.
  for (const combustivel of COMBUSTIVEL_FILTERS) {
    if (candidatos.length >= 10) break

    let pagina = 1
    let totalPages = 1
    do {
      totalChamadas++
      let items, paginas
      try {
        ;({ items, totalPages: paginas } = await listarPagina(combustivel, pagina))
        totalPages = paginas
      } catch {
        chamadasComErro++
        break
      }

      for (const item of items) {
        if (candidatos.length >= 10) break
        if (!aceitarItem(item, vistos, query)) continue
        vistos.add(item.id)
        candidatos.push(item)
      }

      pagina++
    } while (
      pagina <= totalPages &&
      pagina <= MAX_PAGINAS_POR_COMBUSTIVEL &&
      candidatos.length < 10
    )
  }

  // Se TODAS as chamadas falharam, propaga erro de fato (não silencia).
  if (totalChamadas > 0 && chamadasComErro === totalChamadas) {
    const error = new Error('Falha ao consultar catálogo AutoData.')
    error.status = 503
    throw error
  }

  return candidatos
}

/**
 * Lista marcas únicas disponíveis no catálogo AutoData para veículos a combustão.
 * Pagina todos os combustíveis e coleta as marcas distintas.
 * Filtro opcional por prefixo (case-insensitive).
 */
export async function listarMarcas(filtro = '') {
  const marcasSet = new Set()
  const filtroNorm = normalizar(filtro)

  for (const combustivel of COMBUSTIVEL_FILTERS) {
    let pagina = 1
    let totalPages = 1
    do {
      try {
        const { items, totalPages: tp } = await listarPagina(combustivel, pagina)
        totalPages = tp
        for (const item of items) {
          if (item.marca) {
            if (!filtroNorm || normalizar(item.marca).includes(filtroNorm)) {
              marcasSet.add(item.marca)
            }
          }
        }
      } catch {
        break
      }
      pagina++
    } while (pagina <= totalPages && pagina <= 5)
  }

  return [...marcasSet].sort()
}

/**
 * Lista modelos de uma marca específica no catálogo AutoData.
 * Retorna itens com id, modelo, versao, ano, combustivel_tipo para permitir
 * seleção antes de buscar consumo.
 */
export async function listarModelosPorMarca(marca) {
  const vistos = new Set()
  const modelos = []

  for (const combustivel of COMBUSTIVEL_FILTERS) {
    let pagina = 1
    let totalPages = 1
    do {
      try {
        const { items, totalPages: tp } = await listarPagina(combustivel, pagina, { marca })
        totalPages = tp
        for (const item of items) {
          if (!item.id || vistos.has(item.id)) continue
          const combRaw = normalizar(item.combustivel_tipo || item.combustivel || '')
          if (EXCLUDE_TERMS.some((t) => combRaw.includes(t))) continue
          vistos.add(item.id)
          modelos.push({
            id: item.id,
            marca: item.marca || marca,
            modelo: item.modelo || '',
            versao: item.versao || '',
            ano: item.ano ? Number(item.ano) : null,
            combustivel_tipo: item.combustivel_tipo || item.combustivel || '',
          })
        }
      } catch {
        break
      }
      pagina++
    } while (pagina <= totalPages && pagina <= 10)
  }

  modelos.sort((a, b) => {
    const m = a.modelo.localeCompare(b.modelo)
    if (m !== 0) return m
    return (b.ano ?? 0) - (a.ano ?? 0)
  })

  return modelos
}

/**
 * Busca um item do catálogo pelo ID AutoData.
 * Retorna o objeto veiculo (com marca, modelo, versao, ano) ou null.
 */
export async function buscarItemCatalogo(autodataId) {
  try {
    const body = await getJson(`${CATALOG_BASE}/catalog/vehicles/${autodataId}`)
    return body?.data?.data?.veiculo ?? body?.data?.data ?? null
  } catch {
    return null
  }
}

/**
 * Busca o detalhe (com consumo) de um veículo pelo ID AutoData.
 * O endpoint atual retorna `{ veiculo, consumo, emissoes }`.
 * Retorna null se não encontrar.
 */
export async function buscarConsumo(autodataId) {
  try {
    const body = await getJson(`${CATALOG_BASE}/catalog/vehicles/${autodataId}`)
    return body?.data?.data?.consumo ?? null
  } catch {
    return null
  }
}

/**
 * Combina item do catálogo + consumo em um registro normalizado para o banco.
 * Retorna null se não houver dado mínimo de consumo.
 */
export function normalizarRegistro(item, consumo) {
  // Schema atual do endpoint /catalog/vehicles/:id → consumo
  const cidadeGas = consumo?.consumo_cidade_gasolina ?? null
  const estradaGas = consumo?.consumo_estrada_gasolina ?? null
  const cidadeEta = consumo?.consumo_cidade_etanol ?? null
  const estradaEta = consumo?.consumo_estrada_etanol ?? null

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

  // Inclui versão no nome para diferenciar variantes do mesmo modelo
  const nome = [item.modelo, item.versao].filter(Boolean).join(' ').trim()

  return {
    autodata_id: String(item.id),
    marca: item.marca || '',
    nome,
    ano: item.ano ? Number(item.ano) : new Date().getFullYear(),
    consumo: medio,
    consumo_cidade: cidade,
    consumo_estrada: estrada,
    classificacao_inmetro:
      consumo?.classificacao_relativa_categoria ??
      consumo?.classificacao_absoluta_geral ??
      null,
  }
}
