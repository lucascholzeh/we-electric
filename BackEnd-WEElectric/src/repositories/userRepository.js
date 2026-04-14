import { query, pool } from '../database/connection.js'

export async function findByEmail(email) {
  const { rows } = await query(
    'SELECT * FROM usuarios WHERE email = $1',
    [email]
  )
  return rows[0] || null
}

export async function findById(id) {
  const { rows } = await query(
    `SELECT id, nome_completo, sexo, data_nascimento, email,
            rua, numero, bairro, cidade, estado, cep, criado_em
     FROM usuarios WHERE id = $1`,
    [id]
  )
  return rows[0] || null
}

export async function create(dados, client) {
  const db = client || pool
  const { rows } = await db.query(
    `INSERT INTO usuarios (nome_completo, sexo, data_nascimento, email, senha_hash,
                           rua, numero, bairro, cidade, estado, cep)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING id, nome_completo, sexo, data_nascimento, email,
               rua, numero, bairro, cidade, estado, cep, criado_em`,
    [dados.nome_completo, dados.sexo, dados.data_nascimento, dados.email, dados.senha_hash,
     dados.rua, dados.numero, dados.bairro, dados.cidade, dados.estado, dados.cep]
  )
  return rows[0]
}

export async function addVehicleTypes(usuario_id, tipos, client) {
  const db = client || pool
  const values = tipos.map((_, i) => `($1, $${i + 2})`).join(', ')
  await db.query(
    `INSERT INTO usuario_tipos_veiculo (usuario_id, tipo) VALUES ${values}`,
    [usuario_id, ...tipos]
  )
}

export async function getVehicleTypes(usuario_id) {
  const { rows } = await query(
    'SELECT tipo FROM usuario_tipos_veiculo WHERE usuario_id = $1',
    [usuario_id]
  )
  return rows.map(r => r.tipo)
}

export async function updateBasicData(usuario_id, dados, client) {
  const db = client || pool
  const { rows } = await db.query(
    `UPDATE usuarios
     SET nome_completo = $2, sexo = $3, data_nascimento = $4,
         rua = $5, numero = $6, bairro = $7, cidade = $8, estado = $9, cep = $10
     WHERE id = $1
     RETURNING id, nome_completo, sexo, data_nascimento, email,
               rua, numero, bairro, cidade, estado, cep, criado_em`,
    [usuario_id, dados.nome_completo, dados.sexo, dados.data_nascimento,
     dados.rua, dados.numero, dados.bairro, dados.cidade, dados.estado, dados.cep]
  )
  return rows[0] || null
}

export async function replaceVehicleTypes(usuario_id, tipos, client) {
  const db = client || pool
  await db.query('DELETE FROM usuario_tipos_veiculo WHERE usuario_id = $1', [usuario_id])
  if (tipos.length === 0) return
  const values = tipos.map((_, i) => `($1, $${i + 2})`).join(', ')
  await db.query(
    `INSERT INTO usuario_tipos_veiculo (usuario_id, tipo) VALUES ${values}`,
    [usuario_id, ...tipos]
  )
}
