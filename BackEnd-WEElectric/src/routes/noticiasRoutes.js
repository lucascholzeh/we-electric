import { Router } from 'express'
import * as noticiasController from '../controllers/noticiasController.js'

const router = Router()

router.get('/noticias', noticiasController.buscarNoticias)

export default router
