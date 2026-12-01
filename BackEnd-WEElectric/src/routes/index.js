import { Router } from 'express'
import authRoutes from './authRoutes.js'
import condutorRoutes from './condutorRoutes.js'
import modeloRoutes from './modeloRoutes.js'
import combustionRoutes from './combustionRoutes.js'
import noticiasRoutes from './noticiasRoutes.js'
import catalogoRoutes from './catalogoRoutes.js'

const router = Router()
router.use('/v2/catalogo', catalogoRoutes)

router.use('/v1/auth', authRoutes)
router.use('/v1/condutores', condutorRoutes)
router.use('/v1', modeloRoutes)
router.use('/v1', combustionRoutes)
router.use('/v1', noticiasRoutes)

export default router
