import pg from 'pg'
import dotenv from 'dotenv'
import { readFileSync } from 'node:fs'
import { assertLocalUrl } from '../config/local.js'

let pool
export function catalogoOptions(source = process.env, read = readFileSync) {
  let connectionString = source.CATALOGO_API_DATABASE_URL
  if (source.WE_ENV === 'local') {
    // Deliberately independent of the legacy application .env and owner login.
    let contents
    try { contents = String(read(new URL('../../../we-electric-data/.env.catalogo.api.local', import.meta.url))) }
    catch { throw new Error('CATALOGO_API_NOT_PROVISIONED') }
    const lines = contents.split(/\r?\n/u).filter((line) => line.trim())
    const values = dotenv.parse(contents)
    if (lines.length !== 1 || !/^CATALOGO_API_DATABASE_URL=/u.test(lines[0]) || Object.keys(values).length !== 1) throw new Error('CATALOGO_API_INVALID_CONFIG')
    connectionString = values.CATALOGO_API_DATABASE_URL
    assertLocalUrl(connectionString, 'CATALOGO_API_DATABASE_URL')
    const url = new URL(connectionString)
    if (url.username !== 'catalogo_api_local' || url.port !== '15422' || url.pathname !== '/postgres'
      || !/^[a-f0-9]{64}$/u.test(url.password)) throw new Error('CATALOGO_API_LOGIN_REQUIRED')
  }
  if (!connectionString) throw new Error('CATALOGO_API_NOT_CONFIGURED')
  const configured = new URL(connectionString)
  if (!['postgres:', 'postgresql:'].includes(configured.protocol) || !configured.password || !configured.username
    || ['postgres', 'supabase_admin', 'service_role', 'anon', 'authenticated', 'catalogo_api', 'catalogo_reviewer',
      'catalogo_publisher', 'catalogo_ingest'].includes(configured.username)) throw new Error('CATALOGO_API_RESTRICTED_LOGIN_REQUIRED')
  return { connectionString, max: 5, options: '-c role=catalogo_api', application_name: 'we-electric-catalogo-api' }
}

export function getCatalogoPool() {
  pool ??= new pg.Pool(catalogoOptions())
  return pool
}

export async function closeCatalogoPool() {
  if (pool) await pool.end()
  pool = undefined
}
