import { query } from '../database/connection.js'
import { marcasMock, modelosMock } from '../database/mocks/modelos.js'

// Cache em memória para evitar bater em COUNT(*) a cada request.
// Invalida após 5s — suficiente para amortecer bursts sem tornar o fallback permanente.
const STATE_TTL_MS = 5000
let _populadoCarsCache = { value: false, expiresAt: 0 }
let _populadoCombustionCache = { value: false, expiresAt: 0 }

async function checarPopulado(tabela, cache) {
  const agora = Date.now()
  if (cache.value && agora < cache.expiresAt) return true
  try {
    const { rows } = await query(`SELECT COUNT(*)::int AS total FROM ${tabela}`)
    const populado = rows[0]?.total > 0
    if (populado) {
      cache.value = true
      cache.expiresAt = agora + STATE_TTL_MS
    }
    return populado
  } catch {
    return false
  }
}

const carsPopulado = () => checarPopulado('cars', _populadoCarsCache)
const combustionPopulado = () => checarPopulado('combustion_vehicles', _populadoCombustionCache)

function normalizar(str) {
  return String(str || '').trim().toLowerCase()
}

function filtrarMock({ marca, combustivel, q }) {
  const termo = normalizar(q)
  return modelosMock.filter((m) => {
    if (marca && normalizar(m.marca) !== normalizar(marca)) return false
    if (combustivel && m.combustivel !== combustivel) return false
    if (termo && !`${m.marca} ${m.modelo}`.toLowerCase().includes(termo)) return false
    return true
  })
}

export async function listarMarcas() {
  if (await carsPopulado()) {
    const { rows } = await query('SELECT id, nome, slug FROM brands ORDER BY nome')
    return rows
  }
  return marcasMock
}

export async function listarModelos(filtros = {}) {
  if (await carsPopulado()) {
    const { marca, combustivel, q } = filtros
    const params = []
    const where = []

    if (marca) {
      params.push(marca)
      where.push(`b.nome ILIKE $${params.length}`)
    }
    if (combustivel) {
      params.push(combustivel)
      where.push(`c.combustivel = $${params.length}`)
    }
    if (q) {
      params.push(`%${q}%`)
      where.push(`(c.modelo ILIKE $${params.length} OR b.nome ILIKE $${params.length})`)
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : ''
    const { rows } = await query(
      `SELECT c.id, c.modelo, c.ano, c.combustivel, c.imagem_url,
              b.id AS brand_id, b.nome AS marca
       FROM cars c
       JOIN brands b ON b.id = c.brand_id
       ${whereSql}
       ORDER BY b.nome, c.modelo`,
      params
    )
    return rows
  }
  return filtrarMock(filtros).map(({ specs, descricao, ...rest }) => rest)
}

// Modelos elétricos e híbridos com specs aninhadas — consumido pelo Match
export async function listarModelosComSpecs() {
  if (await carsPopulado()) {
    const { rows } = await query(
      `SELECT c.id, c.modelo, c.ano, c.combustivel, c.imagem_url, c.descricao,
              b.nome AS marca,
              json_build_object(
                'consumo_cidade',         s.consumo_cidade,
                'consumo_estrada',        s.consumo_estrada,
                'consumo_eletrico',       s.consumo_eletrico,
                'autonomia_km',           s.autonomia_km,
                'potencia_eletrica_cv',   s.potencia_eletrica_cv,
                'potencia_combustao_cv',  s.potencia_combustao_cv,
                'potencia_combinada_cv',  s.potencia_combinada_cv,
                'porta_malas_l',          s.porta_malas_l,
                'preco_base',             s.preco_base,
                'capacidade_tanque_l',    s.capacidade_tanque_l,
                'capacidade_bateria_kwh', s.capacidade_bateria_kwh,
                'tempo_0_100',            s.tempo_0_100
              ) AS specs
       FROM cars c
       JOIN brands b ON b.id = c.brand_id
       LEFT JOIN car_specs s ON s.car_id = c.id
       WHERE c.combustivel IN ('eletrico', 'hibrido')
       ORDER BY b.nome, c.modelo`
    )
    return rows
  }
  return modelosMock.filter((m) => m.combustivel !== 'combustao')
}

/**
 * Retorna todos os veículos no shape esperado por useCalculadora.js.
 *
 * Mapeamento crítico (consumoKwh = km/kWh, consumoL = km/L):
 *   - combustao: consumo = km/L (gasolina) — vem de combustion_vehicles
 *   - eletrico:  consumoKwh = s.consumo_cidade (km/kWh), consumoL = NULL
 *   - hibrido:   consumoKwh = s.consumo_eletrico (km/kWh, modo elétrico),
 *                consumoL   = s.consumo_cidade  (km/L, modo combustão)
 */
export async function listarVeiculosCalculadora() {
  const [carsOk, combOk] = await Promise.all([carsPopulado(), combustionPopulado()])

  // Fallback: sem dados reais, retorna os mocks estáticos do backend
  if (!carsOk && !combOk) {
    return modelosMock.map((m) => ({
      id: m.id,
      nome: `${m.marca} ${m.modelo}`,
      marca: m.marca,
      combustivel: m.combustivel,
      consumo: m.specs?.consumo_cidade ?? null,
      consumoKwh: m.combustivel === 'hibrido'
        ? (m.specs?.consumo_eletrico ?? null)
        : (m.specs?.consumo_cidade ?? null),
      consumoL: m.combustivel === 'hibrido'
        ? (m.specs?.consumo_cidade ?? null)
        : null,
    }))
  }

  const resultados = []

  if (carsOk) {
    const { rows } = await query(
      `SELECT
         c.id,
         CONCAT(b.nome, ' ', c.modelo) AS nome,
         b.nome        AS marca,
         c.combustivel,
         CASE
           WHEN c.combustivel = 'eletrico' THEN s.consumo_cidade
           WHEN c.combustivel = 'hibrido'  THEN s.consumo_eletrico
           ELSE NULL
         END AS "consumoKwh",
         CASE
           WHEN c.combustivel = 'hibrido' THEN s.consumo_cidade
           ELSE NULL
         END AS "consumoL",
         s.consumo_cidade AS consumo
       FROM cars c
       JOIN brands b ON b.id = c.brand_id
       LEFT JOIN car_specs s ON s.car_id = c.id
       WHERE c.combustivel IN ('eletrico', 'hibrido')
       ORDER BY b.nome, c.modelo`
    )
    resultados.push(...rows)
  }

  if (combOk) {
    const { rows } = await query(
      `SELECT
         id,
         CONCAT(marca, ' ', nome) AS nome,
         marca,
         'combustao'::text AS combustivel,
         consumo,
         NULL::numeric    AS "consumoKwh",
         NULL::numeric    AS "consumoL"
       FROM combustion_vehicles
       ORDER BY marca, nome`
    )
    resultados.push(...rows)
  }

  return resultados
}

export async function obterModeloPorId(id) {
  if (await carsPopulado()) {
    const { rows } = await query(
      `SELECT c.id, c.modelo, c.ano, c.combustivel, c.imagem_url, c.descricao,
              b.id AS brand_id, b.nome AS marca,
              s.consumo_cidade, s.consumo_estrada, s.consumo_eletrico,
              s.autonomia_km,
              s.potencia_eletrica_cv, s.potencia_combustao_cv, s.potencia_combinada_cv,
              s.porta_malas_l, s.preco_base,
              s.capacidade_tanque_l, s.capacidade_bateria_kwh, s.tempo_0_100,
              s.velocidade_maxima_kmh, s.numero_lugares, s.classificacao_inmetro,
              s.fonte_dados, s.confiabilidade
       FROM cars c
       JOIN brands b ON b.id = c.brand_id
       LEFT JOIN car_specs s ON s.car_id = c.id
       WHERE c.id = $1`,
      [id]
    )
    const row = rows[0]
    if (!row) return null
    const {
      consumo_cidade, consumo_estrada, consumo_eletrico,
      autonomia_km,
      potencia_eletrica_cv, potencia_combustao_cv, potencia_combinada_cv,
      porta_malas_l, preco_base,
      capacidade_tanque_l, capacidade_bateria_kwh, tempo_0_100,
      velocidade_maxima_kmh, numero_lugares, classificacao_inmetro,
      fonte_dados, confiabilidade,
      ...base
    } = row
    return {
      ...base,
      specs: {
        consumo_cidade, consumo_estrada, consumo_eletrico,
        autonomia_km,
        potencia_eletrica_cv, potencia_combustao_cv, potencia_combinada_cv,
        porta_malas_l, preco_base,
        capacidade_tanque_l, capacidade_bateria_kwh, tempo_0_100,
        velocidade_maxima_kmh, numero_lugares, classificacao_inmetro,
        fonte_dados, confiabilidade,
      },
    }
  }
  return modelosMock.find((m) => m.id === Number(id)) || null
}

export async function obterHistoricoPrecos(carId) {
  const { rows } = await query(
    `SELECT preco, registrado_em
     FROM price_history
     WHERE car_id = $1
     ORDER BY registrado_em ASC`,
    [carId]
  )
  return rows
}
