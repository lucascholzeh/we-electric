import { describe, expect, it } from 'vitest'
import { assertLocalDatabase, assertLocalUrl } from './local.js'
import { readSettings } from './settings.js'

const localDatabase = 'postgresql://postgres:postgres@127.0.0.1:15422/postgres'

describe('configuração local', () => {
  it('funciona sem credenciais externas e gera segredo separado da produção', () => {
    const first = readSettings({ WE_ENV: 'local', JWT_SECRET: 'example-legacy-jwt' })
    const second = readSettings({ WE_ENV: 'local' })
    expect(first).toMatchObject({
      HOST: '127.0.0.1', PORT: 3000, DATABASE_URL: localDatabase,
      SUPABASE_URL: 'http://127.0.0.1:15421', AUTODATA_PUBLIC_KEY: '', AUTODATA_SECRET_KEY: '',
    })
    expect(first.JWT_SECRET).toHaveLength(64)
    expect(first.JWT_SECRET).not.toBe(second.JWT_SECRET)
    expect(first.JWT_SECRET).not.toBe('example-legacy-jwt')
  })

  it('aceita segredo local explícito e preserva a configuração não local', () => {
    expect(readSettings({ WE_ENV: 'local', LOCAL_JWT_SECRET: 's'.repeat(32) }).JWT_SECRET).toBe('s'.repeat(32))
    expect(readSettings({ DATABASE_URL: 'postgresql://user:example-password@remote.invalid/db', JWT_SECRET: 'example-legacy' }))
      .toMatchObject({ DATABASE_URL: 'postgresql://user:example-password@remote.invalid/db', JWT_SECRET: 'example-legacy', HOST: '0.0.0.0' })
  })

  it.each([
    { WE_ENV: 'locla' },
    { WE_ENV: 'local', PORT: 'invalid' },
    { WE_ENV: 'local', PORT: '65536' },
    { WE_ENV: 'local', HOST: '0.0.0.0' },
    { WE_ENV: 'local', LOCAL_JWT_SECRET: 'curto' },
  ])('recusa configuração inválida %j', (source) => {
    expect(() => readSettings(source)).toThrow()
  })

  it.each([
    'postgresql://user:example-password@remote.invalid/db',
    'postgresql://user:example-password@127.0.0.1.remote.invalid/db',
    'postgresql://user:example-password@localhost/db',
    'postgresql://user:example-password@0.0.0.0/db',
    'postgresql://user:example-password@192.168.1.1/db',
    'postgresql://user:example-password@127.0.0.1/db?host=remote.invalid',
    'postgresql://user:example-password@127.0.0.1/db?host=/tmp',
    'postgresql://user:example-password@127.0.0.1/db#remote.invalid',
    'postgresql:///db?host=/tmp',
    'https://user:example-password@127.0.0.1/db',
    'postgresql://127.0.0.1/db',
    ' postgres://user:example-password@127.0.0.1/db',
    'não é URL',
  ])('rejeita destino de banco inseguro %s', (DATABASE_URL) => {
    expect(() => readSettings({ WE_ENV: 'local', DATABASE_URL })).toThrow(/DATABASE_URL/)
  })

  it.each([
    'https://remote.invalid',
    'http://127.0.0.1.remote.invalid',
    'http://127.0.0.1:15421?host=remote.invalid',
    'http://127.0.0.1:15421#fragment',
    'http://user:example-password@127.0.0.1:15421',
    'http://127.0.0.1:15421/storage',
    'http://127.1:15421',
    'http://2130706433:15421',
    'http://0x7f000001:15421',
  ])('rejeita Storage inseguro %s', (SUPABASE_URL) => {
    expect(() => readSettings({ WE_ENV: 'local', SUPABASE_URL })).toThrow(/SUPABASE_URL/)
  })

  it('aceita loopback IPv6 literal', () => {
    expect(assertLocalUrl('postgresql://user:example-password@[::1]:15422/postgres', 'DATABASE_URL')).toContain('[::1]')
    expect(assertLocalUrl('http://[::1]:15421', 'SUPABASE_URL', 'storage')).toContain('[::1]')
  })

  it('não reproduz URLs ou segredos em mensagens de erro', () => {
    const value = 'postgresql://user:sensitive-example-value@remote.invalid/db'
    try {
      assertLocalUrl(value, 'DATABASE_URL')
      expect.unreachable('configuração remota deveria falhar')
    } catch (error) {
      expect(error.message).toContain('DATABASE_URL')
      expect(error.message).not.toContain('sensitive-example-value')
      expect(error.message).not.toContain('remote.invalid')
    }
  })

  it('operação explicitamente local não aceita modo remoto', () => {
    expect(() => assertLocalDatabase({ DATABASE_URL: localDatabase })).toThrow('WE_ENV=local')
    expect(() => assertLocalDatabase({ WE_ENV: 'local', DATABASE_URL: localDatabase })).not.toThrow()
  })
})
