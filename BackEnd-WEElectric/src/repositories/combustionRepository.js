import { query } from '../database/connection.js'

/**
 * Busca veículos a combustão no banco por similaridade textual (pg_trgm).
 * Fallback para ILIKE se a extensão não estiver disponível.
 */
export async function buscarPorTexto(q, limit = 10) {
  try {
    const { rows } = await query(
      `SELECT
         id,
         CONCAT(marca, ' ', nome) AS nome,
         marca,
         'combustao'::text        AS combustivel,
         consumo,
         consumo_cidade,
         consumo_estrada,
         classificacao_inmetro,
         autodata_id,
         ano
       FROM combustion_vehicles
       WHERE similarity(lower(marca || ' ' || nome), lower($1)) > 0.2
       ORDER BY similarity(lower(marca || ' ' || nome), lower($1)) DESC
       LIMIT $2`,
      [q, limit]
    )
    return rows
  } catch {
    // Fallback: pg_trgm não disponível ainda — usa ILIKE palavra a palavra
    const palavras = q.trim().split(/\s+/).filter(Boolean)
    const conditions = palavras.map((_, i) => `(nome ILIKE $${i + 1} OR marca ILIKE $${i + 1})`)
    const params = palavras.map((p) => `%${p}%`)
    params.push(limit)

    const { rows } = await query(
      `SELECT
         id,
         CONCAT(marca, ' ', nome) AS nome,
         marca,
         'combustao'::text        AS combustivel,
         consumo,
         consumo_cidade,
         consumo_estrada,
         classificacao_inmetro,
         autodata_id,
         ano
       FROM combustion_vehicles
       ${conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''}
       ORDER BY marca, nome
       LIMIT $${params.length}`,
      params
    )
    return rows
  }
}

/**
 * Insere ou atualiza um veículo a combustão.
 * Conflito por autodata_id tem prioridade; fallback para (marca, nome, ano).
 */
export async function upsertVeiculo(registro) {
  const { autodata_id, marca, nome, ano, consumo, consumo_cidade, consumo_estrada, classificacao_inmetro } = registro

  if (autodata_id) {
    const { rows } = await query(
      `INSERT INTO combustion_vehicles
         (autodata_id, marca, nome, ano, consumo, consumo_cidade, consumo_estrada, classificacao_inmetro, atualizado_em)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
       ON CONFLICT (autodata_id) DO UPDATE SET
         marca                 = EXCLUDED.marca,
         nome                  = EXCLUDED.nome,
         ano                   = EXCLUDED.ano,
         consumo               = EXCLUDED.consumo,
         consumo_cidade        = EXCLUDED.consumo_cidade,
         consumo_estrada       = EXCLUDED.consumo_estrada,
         classificacao_inmetro = EXCLUDED.classificacao_inmetro,
         atualizado_em         = NOW()
       RETURNING
         id,
         CONCAT(marca, ' ', nome) AS nome,
         marca,
         'combustao'::text AS combustivel,
         consumo,
         consumo_cidade,
         consumo_estrada,
         classificacao_inmetro,
         autodata_id,
         ano`,
      [autodata_id, marca, nome, ano, consumo, consumo_cidade, consumo_estrada, classificacao_inmetro]
    )
    return rows[0]
  }

  const { rows } = await query(
    `INSERT INTO combustion_vehicles
       (marca, nome, ano, consumo, consumo_cidade, consumo_estrada, classificacao_inmetro, atualizado_em)
     VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
     ON CONFLICT (marca, nome, ano) DO UPDATE SET
       consumo               = EXCLUDED.consumo,
       consumo_cidade        = EXCLUDED.consumo_cidade,
       consumo_estrada       = EXCLUDED.consumo_estrada,
       classificacao_inmetro = EXCLUDED.classificacao_inmetro,
       atualizado_em         = NOW()
     RETURNING
       id,
       CONCAT(marca, ' ', nome) AS nome,
       marca,
       'combustao'::text AS combustivel,
       consumo,
       consumo_cidade,
       consumo_estrada,
       classificacao_inmetro,
       autodata_id,
       ano`,
    [marca, nome, ano, consumo, consumo_cidade, consumo_estrada, classificacao_inmetro]
  )
  return rows[0]
}

export async function buscarPorId(id) {
  const { rows } = await query(
    `SELECT
       id,
       CONCAT(marca, ' ', nome) AS nome,
       marca,
       'combustao'::text AS combustivel,
       consumo,
       consumo_cidade,
       consumo_estrada,
       classificacao_inmetro,
       autodata_id,
       ano
     FROM combustion_vehicles
     WHERE id = $1`,
    [id]
  )
  return rows[0] ?? null
}
