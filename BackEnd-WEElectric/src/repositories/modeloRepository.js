import { query } from '../database/connection.js'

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

export async function listarMarcas() {
  if (await carsPopulado()) {
    const { rows } = await query('SELECT id, nome, slug FROM brands ORDER BY nome')
    return rows
  }
  return []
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

    // Só exibe carros que tenham dados de consumo do INMETRO
    where.push(
      `(s.consumo_cidade_eletrico IS NOT NULL OR s.consumo_cidade IS NOT NULL)`
    )
    const whereSql = `WHERE ${where.join(' AND ')}`
    const { rows } = await query(
      `SELECT c.id, c.modelo, c.ano, c.combustivel, c.imagem_url,
              b.id AS brand_id, b.nome AS marca
       FROM cars c
       JOIN brands b ON b.id = c.brand_id
       LEFT JOIN car_specs s ON s.car_id = c.id
       ${whereSql}
       ORDER BY b.nome, c.modelo, c.ano DESC`,
      params
    )
    return rows
  }
  return []
}

// Modelos elétricos, híbridos e HEV (combustão com motor elétrico) — consumido pelo Match.
// HEV fica como `combustao` no banco para fins de cálculo (não recarrega na tomada),
// mas o frontend exibe como "Híbrido" — por isso entra nesta listagem.
export async function listarModelosComSpecs() {
  if (await carsPopulado()) {
    const { rows } = await query(
      `SELECT c.id, c.modelo, c.ano, c.combustivel, c.imagem_url, c.descricao,
              b.nome AS marca,
              json_build_object(
                'consumo_cidade',           s.consumo_cidade,
                'consumo_estrada',          s.consumo_estrada,
                'consumo_cidade_eletrico',  s.consumo_cidade_eletrico,
                'consumo_estrada_eletrico', s.consumo_estrada_eletrico,
                'autonomia_km',             s.autonomia_km,
                'potencia_eletrica_cv',     s.potencia_eletrica_cv,
                'potencia_combustao_cv',    s.potencia_combustao_cv,
                'potencia_combinada_cv',    s.potencia_combinada_cv,
                'porta_malas_l',            s.porta_malas_l,
                'preco_base',               s.preco_base,
                'capacidade_tanque_l',      s.capacidade_tanque_l,
                'capacidade_bateria_kwh',   s.capacidade_bateria_kwh,
                'tempo_0_100',              s.tempo_0_100
              ) AS specs
       FROM cars c
       JOIN brands b ON b.id = c.brand_id
       LEFT JOIN car_specs s ON s.car_id = c.id
       WHERE (
         c.combustivel IN ('eletrico', 'hibrido')
         OR (c.combustivel = 'combustao'
             AND (s.potencia_eletrica_cv IS NOT NULL OR s.capacidade_bateria_kwh IS NOT NULL))
       )
         AND (s.consumo_cidade_eletrico IS NOT NULL OR s.consumo_cidade IS NOT NULL)
       ORDER BY b.nome, c.modelo, c.ano DESC`
    )
    return rows
  }
  return []
}

/**
 * Retorna todos os veículos no shape esperado por useCalculadora.js.
 *
 * Mapeamento crítico (consumoKwh = km/kWh cidade, consumoL = km/L cidade):
 *   - combustao: consumo = km/L (gasolina) — vem de combustion_vehicles
 *   - eletrico:  consumoKwh = consumo_cidade_eletrico, consumoL = NULL
 *   - hibrido:   consumoKwh = consumo_cidade_eletrico (modo elétrico),
 *                consumoL   = consumo_cidade          (modo combustão)
 *
 * `consumo_cidade`/`consumo_estrada` valem só para o motor a combustão —
 * EVs puros não preenchem esses campos.
 */
export async function listarVeiculosCalculadora() {
  const [carsOk, combOk] = await Promise.all([carsPopulado(), combustionPopulado()])

  if (!carsOk && !combOk) return []

  const resultados = []

  if (carsOk) {
    // Inclui HEV (combustão + motor elétrico) — frontend exibe como híbrido,
    // mas para a calculadora não há custo elétrico (não recarrega na tomada).
    const { rows } = await query(
      `SELECT
         c.id,
         CONCAT(b.nome, ' ', c.modelo) AS nome,
         b.nome        AS marca,
         c.ano,
         c.combustivel,
         s.consumo_cidade_eletrico AS "consumoKwh",
         CASE
           WHEN c.combustivel IN ('hibrido', 'combustao') THEN s.consumo_cidade
           ELSE NULL
         END AS "consumoL",
         CASE
           WHEN c.combustivel = 'eletrico' THEN s.consumo_cidade_eletrico
           ELSE s.consumo_cidade
         END AS consumo
       FROM cars c
       JOIN brands b ON b.id = c.brand_id
       LEFT JOIN car_specs s ON s.car_id = c.id
       WHERE (
         c.combustivel IN ('eletrico', 'hibrido')
         OR (c.combustivel = 'combustao'
             AND (s.potencia_eletrica_cv IS NOT NULL OR s.capacidade_bateria_kwh IS NOT NULL))
       )
         AND (s.consumo_cidade_eletrico IS NOT NULL OR s.consumo_cidade IS NOT NULL)
       ORDER BY b.nome, c.modelo, c.ano DESC`
    )
    resultados.push(...rows)
  }

  if (combOk) {
    const { rows } = await query(
      `SELECT
         id,
         CONCAT(marca, ' ', nome) AS nome,
         marca,
         ano,
         'combustao'::text AS combustivel,
         consumo,
         NULL::numeric    AS "consumoKwh",
         NULL::numeric    AS "consumoL"
       FROM combustion_vehicles
       ORDER BY marca, nome, ano DESC`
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
              s.consumo_cidade, s.consumo_estrada,
              s.consumo_cidade_eletrico, s.consumo_estrada_eletrico,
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
      consumo_cidade, consumo_estrada,
      consumo_cidade_eletrico, consumo_estrada_eletrico,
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
        consumo_cidade, consumo_estrada,
        consumo_cidade_eletrico, consumo_estrada_eletrico,
        autonomia_km,
        potencia_eletrica_cv, potencia_combustao_cv, potencia_combinada_cv,
        porta_malas_l, preco_base,
        capacidade_tanque_l, capacidade_bateria_kwh, tempo_0_100,
        velocidade_maxima_kmh, numero_lugares, classificacao_inmetro,
        fonte_dados, confiabilidade,
      },
    }
  }
  return null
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
