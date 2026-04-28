import { Router } from 'express'
import { buscarVeiculo } from '../controllers/combustionController.js'

const router = Router()

router.get('/combustion/buscar', buscarVeiculo)

export default router
