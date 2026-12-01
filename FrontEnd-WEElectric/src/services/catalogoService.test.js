import { describe, expect, it, vi } from 'vitest'
import { createCatalogoClient } from './catalogoService.js'
const now = Date.parse('2026-11-25T12:00:00Z')
const envelope = (data, revision = 'r1', cursor = null, expiresAt = new Date(now + 60000).toISOString()) => ({ data: { success: true, data, meta: { revision, cursor, expiresAt } } })
describe('catalog operations', () => {
  it('reads all pages, facets and fixes one explicit revision', async () => {
    const get = vi.fn(async (path, config) => {
      if (path.endsWith('/revisao')) return envelope({ revision: 'r1' })
      expect(config.params.revisao).toBe('r1')
      if (path.endsWith('/filtros')) return envelope({ marcas: [] })
      return config.params.cursor ? envelope([{ id: 'c' }]) : envelope([{ id: 'a' }, { id: 'b' }], 'r1', 'page2')
    })
    const result = await createCatalogoClient({ get }, () => now).list({ compra: 'used' })
    expect(result.vehicles.map((v) => v.id)).toEqual(['a', 'b', 'c'])
    expect(get.mock.calls.filter(([p]) => p.endsWith('/veiculos')).every(([, c]) => c.params.compra === 'used')).toBe(true)
  })
  it('discards the entire partial operation on revision change and restarts once', async () => {
    let attempt = 0
    const get = vi.fn(async (path, config) => {
      if (path.endsWith('/revisao')) return envelope({}, `r${++attempt}`)
      if (path.endsWith('/filtros')) return envelope({}, `r${attempt}`)
      if (attempt === 1 && config.params.cursor) return envelope([{ id: 'wrong' }], 'r2')
      return envelope([{ id: attempt === 1 ? 'discard' : 'correct' }], `r${attempt}`, attempt === 1 ? 'next' : null)
    })
    expect((await createCatalogoClient({ get }, () => now).list()).vehicles).toEqual([{ id: 'correct' }])
    expect(attempt).toBe(2)
  })
  it('bounds repeated expiration restart', async () => {
    const get = vi.fn(async () => envelope({}, 'r1', null, new Date(now).toISOString()))
    await expect(createCatalogoClient({ get }, () => now).list()).rejects.toThrow()
    expect(get).toHaveBeenCalledTimes(2)
  })
  it('detail and prices share revision, condition; subsequent operations read fresh', async () => {
    const get = vi.fn(async (path, config) => {
      if (path.endsWith('/revisao')) return envelope({})
      expect(config.params.revisao).toBe('r1')
      return path.endsWith('/precos') ? envelope({ prices: [{ context: { purchase_condition: 'new' }, value: 10 }, { context: { purchase_condition: 'used' }, value: 5 }] }) : envelope({ id: 'a' })
    })
    const client = createCatalogoClient({ get }, () => now)
    expect((await client.details(['a'], 'used')).vehicles[0].prices.map((p) => p.value)).toEqual([5])
    expect((await client.details(['a'], 'new')).vehicles[0].prices.map((p) => p.value)).toEqual([10])
    await client.details(['a'], 'new')
    expect(get.mock.calls.filter(([p]) => p.endsWith('/revisao'))).toHaveLength(3)
  })
})
