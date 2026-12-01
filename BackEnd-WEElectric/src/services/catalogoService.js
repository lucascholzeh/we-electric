import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { catalogoRepository } from '../repositories/catalogoRepository.js'

export function catalogoError(status, code, restart = false) {
  return Object.assign(new Error(code), { status, code, restart })
}
const missing = () => ({ value: null, state: 'missing', reason: 'not_published' })
const fact = (v) => ({ field: v.field, value: v.normalized_value ?? null, state: v.effective_state,
  reason: v.reason, context: v.context, provenanceId: v.provenance_id, historicalValue: v.historical_value ?? null })
const one = (facts, field) => {
  const matching = facts.filter((f) => f.field === field)
  return matching.length === 1 ? matching[0] : missing()
}
export function projectSnapshot(snapshot) {
  const values = new Map(), ids = new Map()
  for (const v of snapshot.values) {
    if (!values.has(v.vehicle_id)) values.set(v.vehicle_id, [])
    values.get(v.vehicle_id).push(fact(v))
  }
  for (const id of snapshot.identifiers) {
    if (!ids.has(id.vehicle_id)) ids.set(id.vehicle_id, [])
    ids.get(id.vehicle_id).push({ namespace: id.namespace, identifier: id.identifier })
  }
  return snapshot.vehicles.map((v) => {
    const facts = values.get(v.vehicle_id) || [], a = v.attributes
    const powertrain = a.powertrain == null || a.powertrain === 'unknown' ? missing()
      : { value: a.powertrain, state: 'confirmed', provenanceId: v.provenance_id }
    const fuel = a.fuel == null || a.fuel === 'unknown' ? one(facts, 'fuel')
      : { value: a.fuel, state: 'confirmed', provenanceId: v.provenance_id }
    return { id: v.vehicle_id, familyId: v.family_id, ...a, powertrain, fuel,
      currentLine: one(facts, 'current_line'), facts, sourceIdentifiers: ids.get(v.vehicle_id) || [],
      provenanceId: v.provenance_id }
  }).sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
}
const priceFields = new Set(['suggested_price', 'fipe_reference'])
export function matches(vehicle, q) {
  return (!q.marca || vehicle.brandName?.toLocaleLowerCase().includes(q.marca.toLocaleLowerCase()))
    && (!q.nome || [vehicle.familyName, vehicle.versionName].filter(Boolean).join(' ').toLocaleLowerCase().includes(q.nome.toLocaleLowerCase()))
    && (q.anoMin === undefined || vehicle.modelYear != null && vehicle.modelYear >= q.anoMin)
    && (q.anoMax === undefined || vehicle.modelYear != null && vehicle.modelYear <= q.anoMax)
    && (!q.motorizacao || vehicle.powertrain.value === q.motorizacao)
    && (!q.combustivel || vehicle.fuel.value === q.combustivel)
    && (q.linha !== 'current' || vehicle.currentLine.state === 'confirmed' && vehicle.currentLine.value === true)
}
export function withPurchase(vehicle, condition) {
  const prices = vehicle.facts.filter((f) => priceFields.has(f.field) && (!condition || f.context?.purchase_condition === condition))
  const current = prices.filter((f) => f.state === 'confirmed' && f.value !== null)
  return { ...vehicle, purchaseCondition: condition ?? null, prices,
    price: current.length === 1 ? current[0] : missing(),
    eligibility: { eligible: false, reasons: current.length === 1 ? ['eligibility_requires_product_metrics'] : ['missing_current_price'] } }
}
function fingerprint(q) {
  const filters = Object.fromEntries(['marca', 'nome', 'anoMin', 'anoMax', 'motorizacao', 'combustivel', 'compra', 'linha', 'limit'].map((k) => [k, q[k] ?? null]))
  return createHash('sha256').update(JSON.stringify(filters)).digest('hex')
}
export function createCatalogoService(repository = catalogoRepository, secret = randomBytes(32), now = () => Date.now()) {
  const sign = (body) => createHmac('sha256', secret).update(body).digest('base64url')
  function decode(cursor) {
    try {
      const [body, mac, extra] = cursor.split('.')
      if (extra || !body || !mac) throw new Error()
      const expected = Buffer.from(sign(body)), supplied = Buffer.from(mac)
      if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) throw new Error()
      const payload = JSON.parse(Buffer.from(body, 'base64url').toString())
      if (!Number.isFinite(payload.exp) || typeof payload.after !== 'string' || typeof payload.revision !== 'string') throw new Error()
      if (payload.exp <= now()) throw catalogoError(410, 'CURSOR_EXPIRED', true)
      return payload
    } catch (e) { if (e.code === 'CURSOR_EXPIRED') throw e; throw catalogoError(400, 'INVALID_CURSOR') }
  }
  async function read(revision) {
    try {
      const snapshot = await repository.snapshot(revision)
      return { vehicles: projectSnapshot(snapshot), meta: { revision: snapshot.meta.revision_id,
        evaluatedAt: new Date(snapshot.meta.evaluated_at).toISOString(), expiresAt: new Date(snapshot.meta.expires_at).toISOString(), cursor: null } }
    } catch (e) {
      if (/GOLD_.*(UNAVAILABLE|NOT_PUBLISHED|NOT_FOUND|NO_ACTIVE_REVISION)|REVISION_UNAVAILABLE/.test(e.message)) throw catalogoError(409, 'REVISION_UNAVAILABLE', true)
      throw e
    }
  }
  return {
    read,
    async list(q) {
      const cursor = q.cursor ? decode(q.cursor) : null, fp = fingerprint(q)
      if (cursor && (cursor.fp !== fp || q.revisao && q.revisao !== cursor.revision)) throw catalogoError(400, 'INVALID_CURSOR')
      const { vehicles, meta } = await read(cursor?.revision || q.revisao)
      if (cursor) meta.expiresAt = new Date(Math.min(new Date(meta.expiresAt).getTime(), cursor.exp)).toISOString()
      const all = vehicles.filter((v) => matches(v, q) && (!cursor || v.id > cursor.after))
      const data = all.slice(0, q.limit).map((v) => withPurchase(v, q.compra))
      if (all.length > data.length) {
        const body = Buffer.from(JSON.stringify({ revision: meta.revision, fp, after: data.at(-1).id,
          exp: Math.min(new Date(meta.expiresAt).getTime(), cursor?.exp ?? Infinity, now() + 900000) })).toString('base64url')
        meta.cursor = `${body}.${sign(body)}`
      }
      return { data, meta }
    },
    async detail(id, revision, prices = false) {
      const { vehicles, meta } = await read(revision), vehicle = vehicles.find((v) => v.id === id)
      if (!vehicle) throw catalogoError(404, 'VEHICLE_NOT_FOUND')
      return { data: prices ? { prices: vehicle.facts.filter((f) => priceFields.has(f.field)), price: withPurchase(vehicle).price } : withPurchase(vehicle), meta }
    },
    async revision(revision) { const { meta } = await read(revision); return { data: { revision: meta.revision }, meta } },
    async filters(revision) {
      const { vehicles, meta } = await read(revision)
      const unique = (fn) => [...new Set(vehicles.map(fn).filter((v) => v !== null && v !== undefined))].sort()
      return { data: { marcas: unique((v) => v.brandName), anos: unique((v) => v.modelYear),
        motorizacoes: unique((v) => v.powertrain.value), combustiveis: unique((v) => v.fuel.value) }, meta }
    },
  }
}
export const catalogoService = createCatalogoService()
