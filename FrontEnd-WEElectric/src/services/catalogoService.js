import api from './api.js'

const ROOT = '/v2/catalogo'
const restartError = () => Object.assign(new Error('O catálogo mudou. Atualize a seleção.'), { restart: true })

export function createCatalogoClient(http = api, now = () => Date.now()) {
  const inflight = new Map()
  async function operation(work) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const first = (await http.get(`${ROOT}/revisao`)).data
        const revision = first.meta?.revision
        let expires = Date.parse(first.meta?.expiresAt)
        if (!revision || !(expires > now())) throw restartError()
        const read = async (path, params = {}) => {
          if (expires <= now()) throw restartError()
          const envelope = (await http.get(`${ROOT}${path}`, { params: { ...params, revisao: revision } })).data
          if (!envelope.success || envelope.meta?.revision !== revision) throw restartError()
          expires = Math.min(expires, Date.parse(envelope.meta.expiresAt))
          if (!(expires > now())) throw restartError()
          return envelope
        }
        const result = await work(read)
        if (expires <= now()) throw restartError()
        return { ...result, meta: { revision, expiresAt: new Date(expires).toISOString() } }
      } catch (error) {
        const body = error.response?.data
        const restart = error.restart || body?.restart || ['REVISION_UNAVAILABLE', 'CURSOR_EXPIRED'].includes(body?.code ?? body?.error?.code)
        if (!restart || attempt === 1) throw error
      }
    }
  }
  function dedupe(key, action) {
    if (inflight.has(key)) return inflight.get(key)
    const promise = action().finally(() => inflight.delete(key))
    inflight.set(key, promise)
    return promise
  }
  return {
    list(filters = {}) {
      return dedupe(JSON.stringify(['list', filters]), () => operation(async (read) => {
        const vehicles = [], seen = new Set(), cursors = new Set()
        let cursor
        do {
          const page = await read('/veiculos', { ...filters, limit: 100, ...(cursor ? { cursor } : {}) })
          for (const vehicle of page.data) {
            if (seen.has(vehicle.id)) throw restartError()
            seen.add(vehicle.id)
            vehicles.push(vehicle)
          }
          cursor = page.meta.cursor
          if (cursor && cursors.has(cursor)) throw restartError()
          if (cursor) cursors.add(cursor)
        } while (cursor)
        const facets = await read('/filtros')
        return { vehicles, facets: facets.data }
      }))
    },
    details(ids, purchase = 'new') {
      return dedupe(JSON.stringify(['details', ids, purchase]), () => operation(async (read) => {
        const vehicles = []
        for (const id of ids) {
          const detail = await read(`/veiculos/${encodeURIComponent(id)}`)
          const prices = await read(`/veiculos/${encodeURIComponent(id)}/precos`)
          vehicles.push({ ...detail.data, purchaseCondition: purchase,
            prices: prices.data.prices.filter((price) => price.context?.purchase_condition === purchase) })
        }
        return { vehicles }
      }))
    },
  }
}

export const catalogoClient = createCatalogoClient()
