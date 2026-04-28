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

router.get('/marcas', listarMarcas)
router.get('/modelos', listarModelos)
router.get('/modelos/com-specs', listarModelosComSpecs)
router.get('/modelos/:id', obterModelo)
router.get('/modelos/:id/historico-precos', obterHistoricoPrecos)
router.get('/veiculos', listarVeiculos)

export default router
