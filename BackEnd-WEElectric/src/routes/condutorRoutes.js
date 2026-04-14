import { Router } from 'express'
import {
  obterMeuPerfil,
  salvarMeuPerfil,
  atualizarMeuPerfil,
} from '../controllers/condutorController.js'
import { validate } from '../middlewares/validate.js'
import { authMiddleware } from '../middlewares/authMiddleware.js'
import {
  perfilCondutorSchema,
  perfilCondutorPatchSchema,
} from '../validations/condutorSchemas.js'

const router = Router()

router.use(authMiddleware)

router.get('/me', obterMeuPerfil)
router.put('/me', validate(perfilCondutorSchema), salvarMeuPerfil)
router.patch('/me', validate(perfilCondutorPatchSchema), atualizarMeuPerfil)

export default router
