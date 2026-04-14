import { Router } from 'express'
import authRoutes from './authRoutes.js'
import condutorRoutes from './condutorRoutes.js'

const router = Router()

router.use('/v1/auth', authRoutes)
router.use('/v1/condutores', condutorRoutes)

export default router
