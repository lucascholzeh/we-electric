import { readFileSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'
import { pool } from './connection.js'

const __dirname = dirname(fileURLToPath(import.meta.url))

export async function initializeDatabase() {
  const sql = readFileSync(join(__dirname, 'init.sql'), 'utf-8')
  await pool.query(sql)
  console.log('Banco de dados inicializado com sucesso')
}
