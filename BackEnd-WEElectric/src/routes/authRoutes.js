import { Router } from 'express'
import { register, login, me } from '../controllers/authController.js'
import { validate } from '../middlewares/validate.js'
import { authMiddleware } from '../middlewares/authMiddleware.js'
import { registerSchema, loginSchema } from '../validations/authSchemas.js'

const router = Router()

router.post('/register', validate(registerSchema), register)
router.post('/login', validate(loginSchema), login)
router.get('/me', authMiddleware, me)

export default router
