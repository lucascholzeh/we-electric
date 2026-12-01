import { randomBytes } from 'node:crypto'
import { z } from 'zod'
import { assertLocalUrl } from './local.js'

const modeSchema = z.enum(['local', 'development', 'production', 'test']).optional()
const portSchema = z.coerce.number().int().min(1).max(65535)

export function readSettings(source) {
  const mode = modeSchema.safeParse(source.WE_ENV)
  if (!mode.success) throw new Error('WE_ENV inválido')
  const local = mode.data === 'local'
  const port = portSchema.safeParse(source.PORT || 3000)
  if (!port.success) throw new Error('PORT inválida')

  const databaseUrl = source.DATABASE_URL || (local
    ? 'postgresql://postgres:postgres@127.0.0.1:15422/postgres'
    : 'postgresql://postgres:postgres@localhost:5432/we_electric')
  const storageUrl = source.SUPABASE_URL || (local ? 'http://127.0.0.1:15421' : '')
  if (local) {
    assertLocalUrl(databaseUrl, 'DATABASE_URL')
    assertLocalUrl(storageUrl, 'SUPABASE_URL', 'storage')
    if (source.HOST && source.HOST !== '127.0.0.1') throw new Error('HOST deve ser 127.0.0.1 em modo local')
    if (source.LOCAL_JWT_SECRET && source.LOCAL_JWT_SECRET.length < 32) {
      throw new Error('LOCAL_JWT_SECRET deve ter pelo menos 32 caracteres')
    }
  }

  return {
    WE_ENV: mode.data,
    PORT: port.data,
    HOST: local ? '127.0.0.1' : (source.HOST || '0.0.0.0'),
    DATABASE_URL: databaseUrl,
    SUPABASE_URL: storageUrl,
    JWT_SECRET: local
      ? (source.LOCAL_JWT_SECRET || randomBytes(32).toString('hex'))
      : (source.JWT_SECRET || 'troque-para-um-segredo-seguro'),
    JWT_EXPIRES_IN: source.JWT_EXPIRES_IN || '7d',
    AUTODATA_PUBLIC_KEY: local ? '' : (source.AUTODATA_PUBLIC_KEY || ''),
    AUTODATA_SECRET_KEY: local ? '' : (source.AUTODATA_SECRET_KEY || ''),
  }
}
