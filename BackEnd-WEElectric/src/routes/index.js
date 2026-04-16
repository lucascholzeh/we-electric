import { Router } from 'express'
import authRoutes from './authRoutes.js'
import condutorRoutes from './condutorRoutes.js'
import modeloRoutes from './modeloRoutes.js'

const router = Router()

router.use('/v1/auth', authRoutes)
router.use('/v1/condutores', condutorRoutes)
router.use('/v1', modeloRoutes)

export default router
