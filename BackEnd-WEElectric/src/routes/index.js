import { Router } from 'express'
import authRoutes from './authRoutes.js'
import condutorRoutes from './condutorRoutes.js'
import modeloRoutes from './modeloRoutes.js'
import combustionRoutes from './combustionRoutes.js'

const router = Router()

router.use('/v1/auth', authRoutes)
router.use('/v1/condutores', condutorRoutes)
router.use('/v1', modeloRoutes)
router.use('/v1', combustionRoutes)

export default router
