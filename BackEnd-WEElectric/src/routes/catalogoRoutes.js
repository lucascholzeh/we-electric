import { Router } from 'express'
import { catalogoQuerySchema, revisionQuerySchema, vehicleIdSchema } from '../validations/catalogoSchemas.js'
import { catalogoService } from '../services/catalogoService.js'

export function createCatalogoRouter(service = catalogoService) {
  const router = Router()
  router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next() })
  const handle = (schema, action, id = false) => async (req, res, next) => {
    const parsed = schema.safeParse(req.query)
    const parsedId = id ? vehicleIdSchema.safeParse(req.params.id) : null
    if (!parsed.success || id && !parsedId.success) {
      return res.status(400).json({ success: false, error: 'INVALID_QUERY', code: 'INVALID_QUERY' })
    }
    if (id) req.params.id = parsedId.data
    try { res.set('Cache-Control', 'no-store').json({ success: true, ...await action(parsed.data, req) }) }
    catch (e) {
      if (e.status) return res.status(e.status).json({ success: false, error: e.message, code: e.code, restart: e.restart })
      next(e)
    }
  }
  router.get('/veiculos', handle(catalogoQuerySchema, (q) => service.list(q)))
  router.get('/veiculos/:id', handle(revisionQuerySchema, (q, req) => service.detail(req.params.id, q.revisao), true))
  router.get('/veiculos/:id/precos', handle(revisionQuerySchema, (q, req) => service.detail(req.params.id, q.revisao, true), true))
  router.get('/filtros', handle(revisionQuerySchema, (q) => service.filters(q.revisao)))
  router.get('/revisao', handle(revisionQuerySchema, (q) => service.revision(q.revisao)))
  return router
}
export default createCatalogoRouter()
