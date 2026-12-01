import dotenv from 'dotenv'
import { readSettings } from './settings.js'

if (process.env.WE_ENV !== undefined && !['local', 'development', 'production', 'test'].includes(process.env.WE_ENV)) {
  throw new Error('WE_ENV inválido')
}
// A configuração local vem exclusivamente do processo: .env contém produção.
if (process.env.WE_ENV !== 'local') dotenv.config()

export const env = readSettings(process.env)
