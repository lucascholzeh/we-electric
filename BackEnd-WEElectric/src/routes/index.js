import { Router } from 'express'
import authRoutes from './authRoutes.js'

const router = Router()

router.use('/v1/auth', authRoutes)

export default router
