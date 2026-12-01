import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import dotenv from 'dotenv'

vi.mock('dotenv', () => ({ default: { config: vi.fn(() => ({ parsed: {} })) } }))

beforeEach(() => {
  vi.resetModules()
  vi.clearAllMocks()
  vi.stubEnv('DATABASE_URL', '')
  vi.stubEnv('SUPABASE_URL', '')
  vi.stubEnv('HOST', '')
  vi.stubEnv('PORT', '')
  vi.stubEnv('LOCAL_JWT_SECRET', '')
})
afterEach(() => vi.unstubAllEnvs())

describe('carregamento de ambiente', () => {
  it.each(['', 'LOCAL', 'locla'])('modo inválido %j falha antes de dotenv', async (mode) => {
    vi.stubEnv('WE_ENV', mode)
    await expect(import('./env.js')).rejects.toThrow('WE_ENV inválido')
    expect(dotenv.config).not.toHaveBeenCalled()
  })
  it('modo local nunca chama dotenv', async () => {
    vi.stubEnv('WE_ENV', 'local')
    const { env } = await import('./env.js')
    expect(dotenv.config).not.toHaveBeenCalled()
    expect(env.DATABASE_URL).toContain('127.0.0.1:15422')
  })

  it('modo existente mantém o carregamento anterior', async () => {
    vi.stubEnv('WE_ENV', undefined)
    await import('./env.js')
    expect(dotenv.config).toHaveBeenCalledOnce()
  })

  it('um destino remoto herdado aborta sem ler o .env', async () => {
    vi.stubEnv('WE_ENV', 'local')
    vi.stubEnv('DATABASE_URL', 'postgresql://user:example-password@remote.invalid/db')
    await expect(import('./env.js')).rejects.toThrow('DATABASE_URL')
    expect(dotenv.config).not.toHaveBeenCalled()
  })
})
