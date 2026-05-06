import { env } from '../config/env.js'

const CATALOG_BASE = 'https://uzjxyrtbszreqxjvpzpv.supabase.co/functions/v1/public-catalog-phase1'

const COMBUSTIVEL_FILTERS = ['Gasolina', 'Flex', 'Etanol', 'Diesel']
const EXCLUDE_TERMS = ['elétrico', 'eletrico', 'híbrido', 'hibrido', 'plug', 'phev', 'bev']

function getHeaders() {
  if (!env.AUTODATA_PUBLIC_KEY || !env.AUTODATA_SECRET_KEY) {
    throw new Error('AUTODATA_PUBLIC_KEY e AUTODATA_SECRET_KEY devem estar configurados no .env')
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
  while (tentativa < 3) {
    const res = await fetch(fullUrl, { headers: getHeaders() })

    if (res.status === 429) {
      const retryAfter = Number(res.headers.get('Retry-After') || 5) * 1000
      await new Promise((r) => setTimeout(r, retryAfter))
      tentativa++
      continue
    }
    if (!res.ok) throw new Error(`AutoData HTTP ${res.status}: ${url}`)
    return res.json()
  }
  throw new Error(`AutoData: máximo de tentativas atingido para ${url}`)
}

function normalizar(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
}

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

// ── Normalização e deduplicação de marcas ────────────────────────────────────

// Aliases: chave = variante que a API retorna, valor = nome canônico
const MARCA_ALIASES = {
  'chev':          'Chevrolet',
  'gm':            'Chevrolet',
  'vw':            'Volkswagen',
  'mercedesbenz':  'Mercedes-Benz',
  'chery':         'CAOA Chery',
  'caoa chery':    'CAOA Chery',
  'caoa':          'CAOA Chery',
}

function canonizarMarca(marca) {
  const norm = normalizar(marca)
  if (MARCA_ALIASES[norm]) return MARCA_ALIASES[norm]
  // Title Case: primeira letra de cada palavra em maiúsculo
  return marca
    .toLowerCase()
    .replace(/(?:^|\s|-)\S/g, (c) => c.toUpperCase())
    .trim()
}

// ── Cache de marcas em memória (TTL 1h) ───────────────────────────────────────
let _marcasCache = null
let _marcasCacheAt = 0
const MARCAS_TTL_MS = 60 * 60 * 1000

async function _carregarTodasMarcas() {
  const agora = Date.now()
  if (_marcasCache && agora - _marcasCacheAt < MARCAS_TTL_MS) {
    return _marcasCache
  }

  const marcasSet = new Set()
  for (const combustivel of COMBUSTIVEL_FILTERS) {
    let pagina = 1
    let totalPages = 1
    do {
      try {
        const { items, totalPages: tp } = await listarPagina(combustivel, pagina)
        totalPages = tp
        for (const item of items) {
          if (item.marca) marcasSet.add(canonizarMarca(item.marca))
        }
      } catch {
        break
      }
      pagina++
    } while (pagina <= Math.min(totalPages, 3))
  }

  _marcasCache = [...marcasSet].sort()
  _marcasCacheAt = agora
  return _marcasCache
}

/**
 * Lista marcas disponíveis no catálogo AutoData.
 * Usa cache em memória (TTL 1h) para não bater na API a cada requisição.
 * Filtro opcional por texto (case-insensitive, sem acento).
 */
export async function listarMarcas(filtro = '') {
  const todas = await _carregarTodasMarcas()
  if (!filtro) return todas
  const f = normalizar(filtro)
  return todas.filter((m) => normalizar(m).includes(f))
}

/**
 * Varre todo o catálogo sem limite de páginas e retorna todas as marcas únicas.
 * Usado apenas no seed — pode demorar alguns segundos.
 */
export async function listarTodasMarcasCompleto() {
  const marcasSet = new Set()
  for (const combustivel of COMBUSTIVEL_FILTERS) {
    let pagina = 1
    let totalPages = 1
    do {
      try {
        const { items, totalPages: tp } = await listarPagina(combustivel, pagina)
        totalPages = tp
        for (const item of items) {
          if (item.marca) marcasSet.add(canonizarMarca(item.marca))
        }
      } catch {
        break
      }
      pagina++
    } while (pagina <= totalPages)
  }
  return [...marcasSet].sort()
}

/**
 * Busca modelos de uma marca pelo texto digitado pelo usuário.
 * Filtra por marca= na API e depois por similaridade ao texto do modelo.
 * Retorna itens com { id, marca, modelo, versao, ano, combustivel_tipo }
 * prontos para exibição — ainda sem consumo (busca feita só ao confirmar seleção).
 */
export async function buscarModelosPorMarca(marca, textoModelo) {
  const vistos = new Set()
  const resultados = []

  for (const combustivel of COMBUSTIVEL_FILTERS) {
    if (resultados.length >= 30) break

    let pagina = 1
    let totalPages = 1
    do {
      try {
        const { items, totalPages: tp } = await listarPagina(combustivel, pagina, { marca })
        totalPages = tp
        for (const item of items) {
          if (resultados.length >= 30) break
          if (!item.id || vistos.has(item.id)) continue
          const combRaw = normalizar(item.combustivel_tipo || item.combustivel || '')
          if (EXCLUDE_TERMS.some((t) => combRaw.includes(t))) continue
          const textoVeiculo = `${item.modelo || ''} ${item.versao || ''}`
          if (!temSimilaridade(textoVeiculo, textoModelo)) continue
          vistos.add(item.id)
          resultados.push({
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
    } while (pagina <= totalPages && pagina <= 5 && resultados.length < 30)
  }

  resultados.sort((a, b) => {
    const m = a.modelo.localeCompare(b.modelo)
    if (m !== 0) return m
    return (b.ano ?? 0) - (a.ano ?? 0)
  })

  return resultados
}

// ── buscarNoCatalogo (mantido para a rota /buscar existente) ──────────────────

const MAX_PAGINAS_POR_COMBUSTIVEL = 4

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

  if (candidatos.length > 0) return candidatos

  for (const combustivel of COMBUSTIVEL_FILTERS) {
    if (candidatos.length >= 10) break
    let pagina = 1
    let totalPages = 1
    do {
      totalChamadas++
      try {
        const { items, totalPages: paginas } = await listarPagina(combustivel, pagina)
        totalPages = paginas
        for (const item of items) {
          if (candidatos.length >= 10) break
          if (!aceitarItem(item, vistos, query)) continue
          vistos.add(item.id)
          candidatos.push(item)
        }
      } catch {
        chamadasComErro++
        break
      }
      pagina++
    } while (pagina <= totalPages && pagina <= MAX_PAGINAS_POR_COMBUSTIVEL && candidatos.length < 10)
  }

  if (totalChamadas > 0 && chamadasComErro === totalChamadas) {
    const error = new Error('Falha ao consultar catálogo AutoData.')
    error.status = 503
    throw error
  }

  return candidatos
}

/**
 * Busca o detalhe completo de um veículo pelo ID AutoData.
 * O endpoint retorna { veiculo, consumo, emissoes } — buscamos tudo de uma vez.
 */
export async function buscarDetalheCompleto(autodataId) {
  try {
    const body = await getJson(`${CATALOG_BASE}/catalog/vehicles/${autodataId}`)
    const data = body?.data?.data ?? {}
    return {
      veiculo: data.veiculo ?? null,
      consumo: data.consumo ?? null,
    }
  } catch {
    return { veiculo: null, consumo: null }
  }
}

// Mantidos para compatibilidade com buscarVeiculo (rota /buscar)
export async function buscarItemCatalogo(autodataId) {
  const { veiculo } = await buscarDetalheCompleto(autodataId)
  return veiculo
}

export async function buscarConsumo(autodataId) {
  const { consumo } = await buscarDetalheCompleto(autodataId)
  return consumo
}

/**
 * Combina item do catálogo + consumo em um registro normalizado para o banco.
 * Retorna null se não houver dado mínimo de consumo.
 */
export function normalizarRegistro(item, consumo) {
  const cidadeGas = consumo?.consumo_cidade_gasolina ?? null
  const estradaGas = consumo?.consumo_estrada_gasolina ?? null
  const cidadeEta = consumo?.consumo_cidade_etanol ?? null
  const estradaEta = consumo?.consumo_estrada_etanol ?? null

  const cidade = cidadeGas || cidadeEta
  const estrada = estradaGas || estradaEta

  if (!cidade && !estrada) return null

  let medio
  if (cidade && estrada) {
    medio = Math.round((cidade * 0.55 + estrada * 0.45) * 100) / 100
  } else {
    medio = cidade || estrada
  }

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
