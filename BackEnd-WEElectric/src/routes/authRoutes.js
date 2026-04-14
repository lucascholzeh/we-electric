import { Router } from 'express'
import { register, login, me, updateMe } from '../controllers/authController.js'
import { validate } from '../middlewares/validate.js'
import { authMiddleware } from '../middlewares/authMiddleware.js'
import { registerSchema, loginSchema, atualizarPerfilBasicoSchema } from '../validations/authSchemas.js'

const router = Router()

router.post('/register', validate(registerSchema), register)
router.post('/login', validate(loginSchema), login)
router.get('/me', authMiddleware, me)
router.put('/me', authMiddleware, validate(atualizarPerfilBasicoSchema), updateMe)

export default router
