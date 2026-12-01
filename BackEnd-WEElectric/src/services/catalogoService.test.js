import { describe, it, expect, vi, afterEach } from 'vitest'
import express from 'express'
import { createCatalogoService, catalogoService, projectSnapshot } from './catalogoService.js'
import { catalogoQuerySchema } from '../validations/catalogoSchemas.js'
import { createCatalogoRouter } from '../routes/catalogoRoutes.js'
import { createCatalogoRepository } from '../repositories/catalogoRepository.js'
import { catalogoOptions } from '../database/catalogo.js'
import { flat, modelo, resolve, legacySpecs } from './catalogoLegacy.js'
import modeloRoutes from '../routes/modeloRoutes.js'
import combustionRoutes from '../routes/combustionRoutes.js'
import { errorHandler } from '../middlewares/errorHandler.js'

const revision = '73c4e4d6-0228-4d99-a506-ff03c39b8871'
const newer = '83c4e4d6-0228-4d99-a506-ff03c39b8871'
const timestamp = Date.parse('2026-11-25T12:00:00Z')
const uuid = (i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`
function fixture(count = 4, rev = revision) {
  return { meta: { revision_id: rev, evaluated_at: new Date(timestamp), expires_at: new Date(timestamp + 900000) },
    vehicles: Array.from({ length: count }, (_, i) => ({ vehicle_id: uuid(i + 1), family_id: uuid(99999),
      provenance_id: uuid(88888), attributes: { brandName: 'Toyota', familyName: 'Corolla', versionName: 'Hybrid flex', modelYear: i % 2 ? 2010 : 2026, powertrain: null } })),
    values: [], identifiers: [] }
}
function serviceFor(snapshot = fixture(), clock = () => timestamp) {
  const repository = { snapshot: vi.fn(async () => snapshot) }
  return { service: createCatalogoService(repository, 'test-secret', clock), repository }
}
const parse = (q = {}) => catalogoQuerySchema.parse(q)
let server
async function serve(service) {
  const app = express()
  app.use(express.json())
  app.use('/api/v2/catalogo', createCatalogoRouter(service))
  app.use('/api/v1', modeloRoutes, combustionRoutes)
  app.use(errorHandler)
  server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)) })
  return `http://127.0.0.1:${server.address().port}`
}
afterEach(async () => { vi.restoreAllMocks(); if (server) { server.closeAllConnections(); await new Promise((r) => server.close(r)); server = null } })

describe('catalogo contract and temporal pagination', () => {
  it('keeps partial identities searchable without inferring Hybrid/flex taxonomy, fuel or prices', async () => {
    const { service } = serviceFor()
    const result = await service.list(parse({ compra: 'used', linha: 'history' }))
    expect(result.data).toHaveLength(4)
    expect(result.data[0]).toMatchObject({ powertrain: { value: null, state: 'missing' }, fuel: { value: null, state: 'missing' },
      currentLine: { value: null, state: 'missing' }, price: { value: null, state: 'missing' }, eligibility: { reasons: ['missing_current_price'] } })
    expect((await service.list(parse({ linha: 'current' }))).data).toHaveLength(0)
    expect((await service.list(parse({ motorizacao: 'HEV' }))).data).toHaveLength(0)
    expect((await service.list(parse({ combustivel: 'ethanol' }))).data).toHaveLength(0)
  })
  it('validates strict filters, defaults and inclusive years', async () => {
    for (const q of [{ nope: 'x' }, { anoMin: 2026, anoMax: 2010 }, { limit: 101 }, { limit: 0 }, { marca: ['Toyota'] }, { motorizacao: 'hybrid' }, { revisao: 'x' }]) {
      expect(catalogoQuerySchema.safeParse(q).success).toBe(false)
    }
    expect(parse().limit).toBe(50)
    expect((await serviceFor().service.list(parse({ marca: 'toy', nome: 'COROLLA', anoMin: 2010, anoMax: 2010 }))).data).toHaveLength(2)
  })
  it('walks 2201 vehicles without loss or duplicates, pins revision and authenticates cursor context', async () => {
    const snapshot = fixture(2201), { service, repository } = serviceFor(snapshot)
    let cursor, results = []
    do {
      const page = await service.list(parse({ limit: 100, cursor }))
      results.push(...page.data.map((v) => v.id)); cursor = page.meta.cursor
    } while (cursor)
    expect(results).toEqual(snapshot.vehicles.map((v) => v.vehicle_id))
    expect(new Set(results).size).toBe(2201)
    expect(repository.snapshot.mock.calls.slice(1).every(([rev]) => rev === revision)).toBe(true)
    const first = await service.list(parse({ limit: 100 }))
    await expect(service.list(parse({ limit: 50, cursor: first.meta.cursor }))).rejects.toMatchObject({ status: 400, code: 'INVALID_CURSOR' })
    await expect(service.list(parse({ limit: 100, cursor: first.meta.cursor, revisao: newer }))).rejects.toMatchObject({ status: 400 })
    await expect(service.list(parse({ limit: 100, cursor: `${first.meta.cursor}x` }))).rejects.toMatchObject({ status: 400 })
  })
  it('expires at the nearest Gold transition and requires restart; each new request reads afresh', async () => {
    let now = timestamp
    const snapshot = fixture(101); snapshot.meta.expires_at = new Date(timestamp + 30000)
    const { service, repository } = serviceFor(snapshot, () => now)
    const first = await service.list(parse())
    now += 30000
    await expect(service.list(parse({ cursor: first.meta.cursor }))).rejects.toMatchObject({ status: 410, code: 'CURSOR_EXPIRED', restart: true })
    expect(repository.snapshot).toHaveBeenCalledTimes(1)
    snapshot.vehicles = [] // authority revocation is reflected on every request
    expect((await service.list(parse())).data).toEqual([])
    expect(repository.snapshot).toHaveBeenCalledTimes(2)
  })
  it('keeps purchase prices separate, historical values visible and missing requested prices null', async () => {
    const snapshot = fixture(1)
    snapshot.values = [{ vehicle_id: uuid(1), field: 'fipe_reference', effective_state: 'confirmed', normalized_value: 50000,
      historical_value: 50000, context: { purchase_condition: 'used', currency: 'BRL', reference_month: '2026-11-01' } },
    { vehicle_id: uuid(1), field: 'suggested_price', effective_state: 'expired', normalized_value: null, historical_value: 80000,
      context: { purchase_condition: 'new', currency: 'BRL' } }]
    const { service } = serviceFor(snapshot)
    expect((await service.list(parse({ compra: 'new' }))).data[0].price.value).toBeNull()
    expect((await service.list(parse({ compra: 'used' }))).data[0].price.value).toBe(50000)
    expect((await service.detail(uuid(1), revision, true)).data.prices[1]).toMatchObject({ value: null, historicalValue: 80000, state: 'expired' })
  })
})

describe('restricted repository and connection boundary', () => {
  it('starts a readonly repeatable snapshot and passes its resolved revision to every read, even after active publication changes', async () => {
    const query = vi.fn(async (sql) => ({ rows: sql.includes('read_revision') ? [fixture().meta] : sql.includes('AS restricted') ? [{ restricted: true }] : [] }))
    const release = vi.fn(), repository = createCatalogoRepository(() => ({ connect: async () => ({ query, release }) }))
    await repository.snapshot()
    expect(query.mock.calls.filter(([sql]) => !sql.includes('AS restricted'))).toEqual([
      ['BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY'], ['SET LOCAL ROLE catalogo_api'],
      ["SET LOCAL statement_timeout='30s'; SET LOCAL lock_timeout='5s'"],
      ['SELECT * FROM gold.read_revision($1::uuid)', [null]],
      ['SELECT * FROM gold.read_vehicles($1::uuid)', [revision]], ['SELECT * FROM gold.read_values($1::uuid)', [revision]],
      ['SELECT * FROM gold.read_identifiers($1::uuid)', [revision]], ['COMMIT'],
    ])
    expect(release).toHaveBeenCalledOnce()
  })
  it('rolls back and releases on failed guarded reads', async () => {
    const query = vi.fn(async (sql) => { if (sql.includes('read_revision')) throw new Error('GOLD_REVISION_UNAVAILABLE'); return { rows: sql.includes('AS restricted') ? [{ restricted: true }] : [] } })
    const release = vi.fn(), repo = createCatalogoRepository(() => ({ connect: async () => ({ query, release }) }))
    await expect(repo.snapshot(revision)).rejects.toThrow('GOLD_REVISION_UNAVAILABLE')
    expect(query).toHaveBeenLastCalledWith('ROLLBACK'); expect(release).toHaveBeenCalledOnce()
  })
  it('refuses a privileged session before any catalog read even when current role was set', async () => {
    const query = vi.fn(async (sql) => ({ rows: sql.includes('AS restricted') ? [{ restricted: false }] : [] }))
    const release = vi.fn(), repo = createCatalogoRepository(() => ({ connect: async () => ({ query, release }) }))
    await expect(repo.snapshot()).rejects.toThrow('CATALOGO_API_RESTRICTED_LOGIN_REQUIRED')
    expect(query.mock.calls.some(([sql]) => sql.includes('gold.read_'))).toBe(false)
    expect(query).toHaveBeenLastCalledWith('ROLLBACK'); expect(release).toHaveBeenCalledOnce()
  })
  it('reads only the explicitly selected API file locally and rejects owners or remote destinations', () => {
    const fixtureUrl = (username = 'catalogo_api_local', host = '127.0.0.1', port = '15422') => {
      const url = new URL(`postgresql://${host}:${port}/postgres`)
      url.username = username; url.password = 'a'.repeat(64)
      return url.href
    }
    const remoteOwner = fixtureUrl('postgres', 'remote')
    const read = vi.fn(() => `CATALOGO_API_DATABASE_URL=${fixtureUrl()}`)
    expect(catalogoOptions({ WE_ENV: 'local', CATALOGO_API_DATABASE_URL: remoteOwner }, read).options).toBe('-c role=catalogo_api')
    expect(String(read.mock.calls[0][0])).toContain('/we-electric-data/.env.catalogo.api.local')
    for (const uri of [fixtureUrl('postgres'), fixtureUrl('catalogo_api_local', 'remote', '5432')]) {
      expect(() => catalogoOptions({ WE_ENV: 'local' }, () => `CATALOGO_API_DATABASE_URL=${uri}`)).toThrow()
    }
    expect(() => catalogoOptions({})).toThrow('CATALOGO_API_NOT_CONFIGURED')
    expect(() => catalogoOptions({ CATALOGO_API_DATABASE_URL: remoteOwner })).toThrow('CATALOGO_API_RESTRICTED_LOGIN_REQUIRED')
    expect(() => catalogoOptions({ WE_ENV: 'local' }, () => `${read()}\nDATABASE_URL=${remoteOwner}`)).toThrow('CATALOGO_API_INVALID_CONFIG')
  })
})

describe('v1 adapters and local HTTP', () => {
  it('normalizes UUID casing for detail, prices, v1 lookup and explicit revision with cursor while preserving external ID case', async () => {
    const snapshot = fixture(3), id = 'abcdefab-1234-4abc-8abc-abcdefabcdef'
    snapshot.vehicles[0].vehicle_id = id
    snapshot.identifiers.push({ vehicle_id: id, namespace: 'autodata', identifier: 'ExternalAliasAbC' })
    const { service, repository } = serviceFor(snapshot)
    vi.spyOn(catalogoService, 'read').mockImplementation(service.read)
    const origin = await serve(service)
    const get = (path) => fetch(`${origin}${path}`)
    for (const path of [`/api/v2/catalogo/veiculos/${id.toUpperCase()}`, `/api/v2/catalogo/veiculos/${id.toUpperCase()}/precos`,
      `/api/v1/modelos/${id.toUpperCase()}`, `/api/v1/modelos/${id.toUpperCase()}/historico-precos`]) {
      const response = await get(`${path}?revisao=${revision.toUpperCase()}`)
      expect(response.status).toBe(200)
    }
    const first = await (await get('/api/v2/catalogo/veiculos?limit=2')).json()
    const next = await get(`/api/v2/catalogo/veiculos?limit=2&cursor=${encodeURIComponent(first.meta.cursor)}&revisao=${revision.toUpperCase()}`)
    expect(next.status).toBe(200)
    expect((await next.json()).meta.revision).toBe(revision)
    expect(repository.snapshot).toHaveBeenLastCalledWith(revision)
    const vehicles = projectSnapshot(snapshot)
    expect(resolve(vehicles, 'ExternalAliasAbC', 'autodata').id).toBe(id)
    expect(() => resolve(vehicles, 'externalaliasabc', 'autodata')).toThrow('UNKNOWN_EXTERNAL_ID')
  })
  it('preserves scope collisions and nullable metrics without summing thermal contexts or converting km/le', () => {
    const snapshot = fixture(2)
    snapshot.identifiers = [{ vehicle_id: uuid(1), namespace: 'cars', identifier: '1' }, { vehicle_id: uuid(2), namespace: 'combustion_vehicles', identifier: '1' }]
    snapshot.values = ['gasoline', 'ethanol'].map((fuel) => ({ vehicle_id: uuid(1), field: 'thermal_power', normalized_value: 100,
      effective_state: 'confirmed', context: { fuel, unit: 'cv' } }))
    snapshot.values.push({ vehicle_id: uuid(1), field: 'equivalent_electric_consumption', normalized_value: 30, effective_state: 'confirmed', context: { unit: 'km/le', scenario: 'city' } })
    const vehicles = projectSnapshot(snapshot)
    expect(resolve(vehicles, 1).id).toBe(uuid(1))
    expect(resolve(vehicles, 1, 'combustion_vehicles').id).toBe(uuid(2))
    expect(modelo(vehicles[0]).id).toBe(1)
    expect(flat(vehicles[1]).id).toBe(uuid(2))
    expect(legacySpecs(vehicles[0]).potencia_combustao_cv).toBeNull()
    expect(legacySpecs(vehicles[0]).consumo_cidade_eletrico).toBeNull()
    expect(() => resolve(vehicles, 'remote-unknown', 'autodata')).toThrow('UNKNOWN_EXTERNAL_ID')
  })
  it('exposes typed validation, missing revision/vehicle errors and pinned snapshots over real HTTP', async () => {
    const { service, repository } = serviceFor(fixture(101))
    const origin = await serve(service)
    const get = (path) => fetch(`${origin}/api/v2/catalogo${path}`)
    expect((await get('/veiculos?limit=101')).status).toBe(400)
    const first = await (await get('/veiculos?limit=100')).json()
    expect(first.data).toHaveLength(100); expect(first.meta.revision).toBe(revision)
    expect(new Date(first.meta.expiresAt).getTime()).toBeGreaterThan(new Date(first.meta.evaluatedAt).getTime())
    expect((await get(`/veiculos/${uuid(9999)}`)).status).toBe(404)
    for (const path of [`/veiculos/${uuid(1)}`, `/veiculos/${uuid(1)}/precos`, '/filtros', '/revisao']) {
      const response = await get(`${path}?revisao=${revision}`)
      expect(response.headers.get('cache-control')).toBe('no-store')
      expect((await response.json()).meta.revision).toBe(revision)
    }
    repository.snapshot.mockRejectedValue(new Error('GOLD_REVISION_UNAVAILABLE'))
    const unavailable = await get(`/veiculos?revisao=${newer}`)
    expect(unavailable.status).toBe(409)
    expect(await unavailable.json()).toMatchObject({ code: 'REVISION_UNAVAILABLE', restart: true })
  })
  it('v1 serves the full set and never invokes collection on misses, selection or seed', async () => {
    const { service } = serviceFor(fixture(1201))
    const read = vi.spyOn(catalogoService, 'read').mockImplementation(service.read)
    const origin = await serve(service)
    for (const path of ['/veiculos', '/modelos', '/modelos/com-specs']) {
      const response = await fetch(`${origin}/api/v1${path}`)
      expect(response.status).toBe(200); expect(response.headers.get('cache-control')).toBe('no-store'); expect((await response.json()).data).toHaveLength(1201)
    }
    expect((await fetch(`${origin}/api/v1/modelos/${uuid(1)}`)).status).toBe(200)
    expect((await fetch(`${origin}/api/v1/modelos/999999`)).status).toBe(404)
    expect((await (await fetch(`${origin}/api/v1/combustion/buscar?q=Hybrid`)).json()).data).toEqual([])
    const selected = await fetch(`${origin}/api/v1/combustion/selecionar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ autodata_id: 'remote-unknown' }) })
    expect(selected.status).toBe(404); expect((await selected.json()).code).toBe('UNKNOWN_EXTERNAL_ID')
    expect((await fetch(`${origin}/api/v1/combustion/seed-marcas`, { method: 'POST' })).status).toBe(410)
    expect(read).toHaveBeenCalled()
  })
})
