import { query } from '../database/connection.js'
import { marcasMock, modelosMock } from '../database/mocks/modelos.js'

async function tabelasPopuladas() {
  try {
    const { rows } = await query('SELECT COUNT(*)::int AS total FROM cars')
    return rows[0]?.total > 0
  } catch {
    return false
  }
}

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
  if (await tabelasPopuladas()) {
    const { rows } = await query('SELECT id, nome, slug FROM brands ORDER BY nome')
    return rows
  }
  return marcasMock
}

export async function listarModelos(filtros = {}) {
  if (await tabelasPopuladas()) {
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

export async function obterModeloPorId(id) {
  if (await tabelasPopuladas()) {
    const { rows } = await query(
      `SELECT c.id, c.modelo, c.ano, c.combustivel, c.imagem_url, c.descricao,
              b.id AS brand_id, b.nome AS marca,
              s.consumo_cidade, s.consumo_estrada, s.consumo_eletrico,
              s.autonomia_km, s.potencia_cv, s.porta_malas_l, s.preco_base,
              s.capacidade_tanque_l, s.capacidade_bateria_kwh, s.tempo_0_100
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
      autonomia_km, potencia_cv, porta_malas_l, preco_base,
      capacidade_tanque_l, capacidade_bateria_kwh, tempo_0_100,
      ...base
    } = row
    return {
      ...base,
      specs: {
        consumo_cidade, consumo_estrada, consumo_eletrico,
        autonomia_km, potencia_cv, porta_malas_l, preco_base,
        capacidade_tanque_l, capacidade_bateria_kwh, tempo_0_100,
      },
    }
  }
  return modelosMock.find((m) => m.id === Number(id)) || null
}
