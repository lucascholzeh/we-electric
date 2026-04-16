import { Router } from 'express'
import {
  listarMarcas,
  listarModelos,
  obterModelo,
} from '../controllers/modeloController.js'

const router = Router()

router.get('/marcas', listarMarcas)
router.get('/modelos', listarModelos)
router.get('/modelos/:id', obterModelo)

export default router
