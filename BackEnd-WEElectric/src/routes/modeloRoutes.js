import { Router } from 'express'
import {
  listarMarcas,
  listarModelos,
  listarModelosComSpecs,
  listarVeiculos,
  obterModelo,
  obterHistoricoPrecos,
} from '../controllers/modeloController.js'

const router = Router()
router.use(['/marcas', '/modelos', '/veiculos'], (_req, res, next) => { res.set('Cache-Control', 'no-store'); next() })

router.get('/marcas', listarMarcas)
router.get('/modelos', listarModelos)
router.get('/modelos/com-specs', listarModelosComSpecs)
router.get('/modelos/:id', obterModelo)
router.get('/modelos/:id/historico-precos', obterHistoricoPrecos)
router.get('/veiculos', listarVeiculos)

export default router
