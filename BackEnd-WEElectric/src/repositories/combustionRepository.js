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
 *
 * A tabela tem duas constraints únicas: `autodata_id` e `(marca, nome, ano)`.
 * O Postgres só permite UPSERT em UMA constraint por vez, então:
 *   1. Tenta UPSERT por autodata_id (caminho normal).
 *   2. Se a outra constraint dispara (mesma combinação marca/nome/ano com
 *      outro autodata_id no banco), faz UPDATE direcionado por essa chave
 *      composta, atualizando o autodata_id também.
 */
const RETURNING_SQL = `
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
    ano
`

export async function upsertVeiculo(registro) {
  const { autodata_id, marca, nome, ano, consumo, consumo_cidade, consumo_estrada, classificacao_inmetro } = registro

  if (autodata_id) {
    try {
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
         ${RETURNING_SQL}`,
        [autodata_id, marca, nome, ano, consumo, consumo_cidade, consumo_estrada, classificacao_inmetro]
      )
      return rows[0]
    } catch (err) {
      // 23505 = unique_violation. Ocorre se (marca, nome, ano) já existir
      // com OUTRO autodata_id (registro legado sem o id ou com id diferente).
      // Recai para UPDATE pela chave composta.
      if (err?.code !== '23505') throw err
      const { rows } = await query(
        `UPDATE combustion_vehicles SET
           autodata_id           = $1,
           consumo               = $5,
           consumo_cidade        = $6,
           consumo_estrada       = $7,
           classificacao_inmetro = $8,
           atualizado_em         = NOW()
         WHERE marca = $2 AND nome = $3 AND ano = $4
         ${RETURNING_SQL}`,
        [autodata_id, marca, nome, ano, consumo, consumo_cidade, consumo_estrada, classificacao_inmetro]
      )
      return rows[0]
    }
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
     ${RETURNING_SQL}`,
    [marca, nome, ano, consumo, consumo_cidade, consumo_estrada, classificacao_inmetro]
  )
  return rows[0]
}

export async function listarMarcas(filtro = '') {
  const { rows } = await query(
    `SELECT DISTINCT marca
     FROM combustion_vehicles
     WHERE ($1 = '' OR lower(marca) LIKE lower($1 || '%'))
     ORDER BY marca`,
    [filtro]
  )
  return rows.map((r) => r.marca)
}

export async function listarMarcasDaBrand(filtro = '') {
  const { rows } = await query(
    `SELECT nome
     FROM combustion_brands
     WHERE ($1 = '' OR lower(nome) LIKE lower('%' || $1 || '%'))
     ORDER BY nome`,
    [filtro]
  )
  return rows.map((r) => r.nome)
}

export async function contarMarcasBrand() {
  const { rows } = await query('SELECT COUNT(*)::int AS total FROM combustion_brands')
  return rows[0].total
}

export async function salvarMarcasBrand(marcas) {
  if (!marcas.length) return 0
  const valores = marcas.map((_, i) => `($${i + 1})`).join(', ')
  const { rowCount } = await query(
    `INSERT INTO combustion_brands (nome) VALUES ${valores}
     ON CONFLICT (lower(nome)) DO NOTHING`,
    marcas
  )
  return rowCount
}

export async function listarModelosPorMarca(marca) {
  // Retorna TODOS os registros da marca (todos os anos, todas as variantes
  // por nome). O frontend agrupa por nome de modelo e oferece o seletor de ano.
  //
  // O `nome` é apresentado com a marca CANÔNICA prefixada (e.g. "Fiat 500 Sport"),
  // independentemente de como foi gravado (alguns registros têm marca embutida,
  // outros não). `modelo_limpo` é o nome sem prefixo, usado como chave de
  // agrupamento por modelo no front (mesmo modelo, vários anos → 1 grupo).
  const { rows } = await query(
    `SELECT
       id,
       CONCAT($1::text, ' ', regexp_replace(nome, '^' || marca || '\\s+', '', 'i')) AS nome,
       regexp_replace(nome, '^' || marca || '\\s+', '', 'i')                        AS modelo_limpo,
       $1::text                          AS marca,
       'combustao'::text                 AS combustivel,
       consumo,
       consumo_cidade,
       consumo_estrada,
       classificacao_inmetro,
       autodata_id,
       ano
     FROM combustion_vehicles
     WHERE lower(marca) = lower($1)
     ORDER BY modelo_limpo, ano DESC NULLS LAST`,
    [marca]
  )
  return rows
}

export async function buscarModelosPorMarcaETexto(marca, textoModelo) {
  const { rows } = await query(
    `SELECT
       id,
       CONCAT($1::text, ' ', regexp_replace(nome, '^' || marca || '\\s+', '', 'i')) AS nome,
       regexp_replace(nome, '^' || marca || '\\s+', '', 'i')                        AS modelo_limpo,
       $1::text                          AS marca,
       'combustao'::text                 AS combustivel,
       consumo,
       consumo_cidade,
       consumo_estrada,
       classificacao_inmetro,
       autodata_id,
       ano
     FROM combustion_vehicles
     WHERE lower(marca) = lower($1)
       AND ($2 = '' OR lower(nome) LIKE lower('%' || $2 || '%'))
     ORDER BY modelo_limpo, ano DESC NULLS LAST
     LIMIT 50`,
    [marca, textoModelo || '']
  )
  return rows
}

export async function buscarPorAutodataId(autodataId) {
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
     WHERE autodata_id = $1`,
    [autodataId]
  )
  return rows[0] ?? null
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
