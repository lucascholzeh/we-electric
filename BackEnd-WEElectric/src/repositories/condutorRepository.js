import { query, pool } from '../database/connection.js'

const COLUMNS = [
  'possui_carro',
  'perfil_deslocamento',
  'km_mensal_medio',
  'frequencia_viagens_longas',
  'faixa_investimento',
  'passageiros_frequentes',
  'prioridade',
  'uso_principal',
  'foco_viagem',
]

const SELECT_COLS = `usuario_id, ${COLUMNS.join(', ')}, criado_em, atualizado_em`

export async function findByUserId(usuario_id) {
  const { rows } = await query(
    `SELECT ${SELECT_COLS} FROM perfis_condutor WHERE usuario_id = $1`,
    [usuario_id]
  )
  return rows[0] || null
}

export async function upsert(usuario_id, dados) {
  const values = [usuario_id, ...COLUMNS.map(c => dados[c])]
  const placeholders = COLUMNS.map((_, i) => `$${i + 2}`).join(', ')
  const setClause = COLUMNS.map((c, i) => `${c} = $${i + 2}`).join(', ')

  const { rows } = await pool.query(
    `INSERT INTO perfis_condutor (usuario_id, ${COLUMNS.join(', ')})
     VALUES ($1, ${placeholders})
     ON CONFLICT (usuario_id) DO UPDATE
     SET ${setClause}, atualizado_em = NOW()
     RETURNING ${SELECT_COLS}`,
    values
  )
  return rows[0]
}

export async function patch(usuario_id, dados) {
  const keys = Object.keys(dados).filter(k => COLUMNS.includes(k))
  if (keys.length === 0) return findByUserId(usuario_id)

  const setClause = keys.map((k, i) => `${k} = $${i + 2}`).join(', ')
  const values = [usuario_id, ...keys.map(k => dados[k])]

  const { rows } = await pool.query(
    `UPDATE perfis_condutor
     SET ${setClause}, atualizado_em = NOW()
     WHERE usuario_id = $1
     RETURNING ${SELECT_COLS}`,
    values
  )
  return rows[0] || null
}

export async function remove(usuario_id) {
  await pool.query('DELETE FROM perfis_condutor WHERE usuario_id = $1', [usuario_id])
}
