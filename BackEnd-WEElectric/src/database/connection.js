import pg from 'pg'
import { env } from '../config/env.js'
import { assertLocalDatabase } from '../config/local.js'

const { Pool } = pg

if (env.WE_ENV === 'local') assertLocalDatabase(env)

export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  ssl: env.WE_ENV !== 'local' && env.DATABASE_URL?.includes('supabase.co') ? { rejectUnauthorized: false } : false,
})

export const query = (text, params) => pool.query(text, params)
