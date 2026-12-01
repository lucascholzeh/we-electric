// HTTP runner shared by the disposable DB verifier; CLI performs reads only.
import assert from 'node:assert/strict'
import http from 'node:http'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import express from 'express'
import { createCatalogoRepository } from '../src/repositories/catalogoRepository.js'
import { createCatalogoService, catalogoService } from '../src/services/catalogoService.js'
import { createCatalogoRouter } from '../src/routes/catalogoRoutes.js'
import modeloRoutes from '../src/routes/modeloRoutes.js'
import combustionRoutes from '../src/routes/combustionRoutes.js'
import { errorHandler } from '../src/middlewares/errorHandler.js'

export async function verifyCatalogoHttp({ pool, publish, state, expectedVehicles = 4, expectedFacts = 32 }) {
  const startedAt = Date.now()
  let requests = 0, maximumRequestMs = 0
  const service = createCatalogoService(createCatalogoRepository(() => pool))
  const originalRead = catalogoService.read
  catalogoService.read = service.read
  const app = express()
  app.use(express.json())
  app.use('/api/v2/catalogo', createCatalogoRouter(service))
  app.use('/api/v1', modeloRoutes, combustionRoutes)
  app.use(errorHandler)
  const server = await new Promise((done) => { const s = app.listen(0, '127.0.0.1', () => done(s)) })
  const request = (path, method = 'GET', payload) => new Promise((done, reject) => {
    const requestStarted = Date.now()
    const req = http.request({ hostname: '127.0.0.1', port: server.address().port, path, method,
      headers: payload ? { 'Content-Type': 'application/json' } : {} }, (res) => {
      let body = ''; res.setEncoding('utf8'); res.on('data', (chunk) => { body += chunk })
      res.on('end', () => { try {
        requests++; maximumRequestMs = Math.max(maximumRequestMs, Date.now() - requestStarted)
        if (requests % 10 === 0) console.log(`HTTP verifier: ${requests} requests completed`)
        done({ status: res.statusCode, headers: res.headers, body: JSON.parse(body) })
      } catch (error) { reject(error) } })
    })
    req.setTimeout(30000, () => req.destroy(new Error('HTTP_VERIFIER_TIMEOUT')))
    req.on('error', reject); if (payload) req.write(JSON.stringify(payload)); req.end()
  })
  const get = async (path, status = 200) => {
    const result = await request(path); assert.equal(result.status, status, path)
    return result.body
  }
  const prefix = '/api/v2/catalogo'
  try {
    const before = state ? await state() : undefined
    const first = await get(`${prefix}/veiculos?limit=2`)
    const revision = first.meta.revision
    assert.equal(first.success, true); assert.equal(first.data.length, Math.min(2, expectedVehicles))
    assert(new Date(first.meta.expiresAt) > new Date(first.meta.evaluatedAt))
    const all = [...first.data]
    const seenCursors = new Set()
    let cursor = first.meta.cursor
    while (cursor) {
      assert(!seenCursors.has(cursor), 'pagination must advance')
      seenCursors.add(cursor)
      const next = await get(`${prefix}/veiculos?limit=2&cursor=${encodeURIComponent(cursor)}`)
      assert.equal(next.meta.revision, revision); all.push(...next.data); cursor = next.meta.cursor
    }
    assert.equal(all.length, expectedVehicles); assert.equal(new Set(all.map((v) => v.id)).size, expectedVehicles)
    assert.equal(all.reduce((n, v) => n + v.facts.length, 0), expectedFacts)
    for (const v of all) {
      assert.deepEqual(v.powertrain.value, null); assert.equal(v.fuel.value, null)
      assert.equal(v.price.value, null); assert.equal(v.currentLine.value, null)
      assert(v.facts.every((f) => f.state === 'confirmed' && f.value !== null && f.provenanceId))
      const detail = await get(`${prefix}/veiculos/${v.id}?revisao=${revision}`)
      assert.equal(detail.meta.revision, revision); assert.equal(detail.data.id, v.id)
      const prices = await get(`${prefix}/veiculos/${v.id}/precos?revisao=${revision}`)
      assert.equal(prices.meta.revision, revision); assert.equal(prices.data.price.value, null)
    }
    for (const path of ['/filtros', '/revisao']) assert.equal((await get(`${prefix}${path}?revisao=${revision}`)).meta.revision, revision)
    const history = await get(`${prefix}/veiculos?linha=history&compra=used`)
    assert.equal(history.data.length, expectedVehicles)
    assert.equal((await get(`${prefix}/veiculos?linha=current`)).data.length, 0)
    assert.equal((await get(`${prefix}/veiculos?marca=Toyota`)).data.length, expectedVehicles)
    assert.equal((await get(`${prefix}/veiculos?nome=__missing__`)).data.length, 0)
    await get(`${prefix}/veiculos?limit=101`, 400)
    await get(`${prefix}/veiculos?cursor=invalid`, 400)
    await get(`${prefix}/veiculos/00000000-0000-4000-8000-000000000001`, 404)
    for (const path of ['/veiculos', '/filtros', '/revisao', `/veiculos/${all[0].id}`, `/veiculos/${all[0].id}/precos`]) {
      const missing = await get(`${prefix}${path}?revisao=00000000-0000-4000-8000-000000000001`, 409)
      assert.equal(missing.code, 'REVISION_UNAVAILABLE'); assert.equal(missing.restart, true)
    }
    for (const path of ['/veiculos', '/modelos', '/modelos/com-specs']) assert.equal((await get(`/api/v1${path}`)).data.length, expectedVehicles)
    assert.equal((await get(`/api/v1/modelos/${all[0].id}`)).data.vehicle_id, all[0].id)
    await get('/api/v1/modelos/999999999', 404)
    assert.equal((await get('/api/v1/combustion/buscar?q=__missing__')).data.length, 0)
    const selected = await request('/api/v1/combustion/selecionar', 'POST', { autodata_id: '__unknown_external__' })
    assert.equal(selected.status, 404); assert.equal(selected.body.code, 'UNKNOWN_EXTERNAL_ID')
    const seed = await request('/api/v1/combustion/seed-marcas', 'POST')
    assert.equal(seed.status, 410); assert.equal(seed.body.code, 'EXTERNAL_COLLECTION_DISABLED')
    if (state) assert.deepEqual(await state(), before, 'HTTP reads and alias selection must not mutate any destination table')
    let nextRevision
    if (publish) {
      // The callback publishes only on the caller-owned disposable destination.
      nextRevision = await publish(revision)
      assert.notEqual(nextRevision, revision)
      const publishedState = state ? await state() : undefined
      assert.equal((await get(`${prefix}/revisao`)).meta.revision, nextRevision)
      assert.equal((await get(`${prefix}/veiculos?revisao=${revision.toUpperCase()}`)).meta.revision, revision)
      assert.equal((await get(`${prefix}/veiculos/${all[0].id}?revisao=${revision}`)).meta.revision, revision)
      if (first.meta.cursor) assert.equal((await get(`${prefix}/veiculos?limit=2&cursor=${encodeURIComponent(first.meta.cursor)}`)).meta.revision, revision)
      for (const path of ['/filtros', '/revisao', `/veiculos/${all[0].id}/precos`]) {
        assert.equal((await get(`${prefix}${path}?revisao=${revision}`)).meta.revision, revision)
      }
      if (state) assert.deepEqual(await state(), publishedState, 'HTTP reads after publication must not mutate any destination table')
    }
    return { passed: true, vehicles: all.length, facts: expectedFacts, revision, publicationBetweenRequests: Boolean(publish), nextRevision,
      requests, elapsedMs: Date.now() - startedAt, maximumRequestMs }
  } finally {
    catalogoService.read = originalRead
    server.closeAllConnections()
    await new Promise((done) => server.close(done))
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  process.env.WE_ENV = 'local'
  const { getCatalogoPool, closeCatalogoPool } = await import('../src/database/catalogo.js')
  try { console.log(JSON.stringify(await verifyCatalogoHttp({ pool: getCatalogoPool() }))) }
  finally { await closeCatalogoPool() }
}
