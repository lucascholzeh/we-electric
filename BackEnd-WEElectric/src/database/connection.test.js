import { beforeEach, describe, expect, it, vi } from 'vitest'

const { config, Pool, query } = vi.hoisted(() => {
  const query = vi.fn()
  return {
    config: {},
    query,
    Pool: vi.fn(function () { return { query } }),
  }
})
vi.mock('../config/env.js', () => ({ env: config }))
vi.mock('pg', () => ({ default: { Pool } }))

beforeEach(() => {
  vi.resetModules()
  vi.clearAllMocks()
  Object.assign(config, {
    WE_ENV: 'local',
    DATABASE_URL: 'postgresql://postgres:postgres@127.0.0.1:15422/postgres',
    SUPABASE_URL: 'http://127.0.0.1:15421',
  })
})

describe('fronteira de conexão local', () => {
  it.each([
    ['DATABASE_URL', 'postgresql://user:example-password@remote.invalid/db'],
    ['DATABASE_URL', 'postgresql://user:example-password@127.0.0.1/db?host=remote.invalid'],
    ['SUPABASE_URL', 'https://remote.invalid'],
  ])('recusa %s antes de construir Pool', async (key, value) => {
    config[key] = value
    await expect(import('./connection.js')).rejects.toThrow(key)
    expect(Pool).not.toHaveBeenCalled()
    expect(query).not.toHaveBeenCalled()
  })

  it('constrói Pool local sem iniciar consultas', async () => {
    await import('./connection.js')
    expect(Pool).toHaveBeenCalledWith({ connectionString: config.DATABASE_URL, ssl: false })
    expect(query).not.toHaveBeenCalled()
  })

  it('não escolhe SSL pela senha de uma conexão local', async () => {
    config.DATABASE_URL = 'postgresql://postgres:example-supabase.co@127.0.0.1:15422/postgres'
    await import('./connection.js')
    expect(Pool).toHaveBeenCalledWith({ connectionString: config.DATABASE_URL, ssl: false })
  })

  it.each(['../../scripts/seed-supabase.js', '../../scripts/reset-cars.js'])('script %s também passa pela fronteira', async (path) => {
    config.DATABASE_URL = 'postgresql://user:example-password@remote.invalid/db'
    await expect(import(path)).rejects.toThrow('DATABASE_URL')
    expect(Pool).not.toHaveBeenCalled()
    expect(query).not.toHaveBeenCalled()
  })

  it('preparação legada exige modo local antes de executar SQL', async () => {
    config.WE_ENV = 'production'
    const { initializeDatabase } = await import('./setup.js')
    await expect(initializeDatabase()).rejects.toThrow('WE_ENV=local')
    expect(query).not.toHaveBeenCalled()
  })
})
