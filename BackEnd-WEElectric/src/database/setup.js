import { readFileSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'
import { pool } from './connection.js'
import { env } from '../config/env.js'
import { assertLocalDatabase } from '../config/local.js'

const __dirname = dirname(fileURLToPath(import.meta.url))

export async function initializeDatabase() {
  assertLocalDatabase(env)
  const sql = readFileSync(join(__dirname, 'init.sql'), 'utf-8')
  await pool.query(sql)
  console.log('Banco de dados inicializado com sucesso')
}
