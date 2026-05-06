import { Router } from 'express'
import { buscarVeiculo, listarMarcas, listarModelos, selecionarVeiculo } from '../controllers/combustionController.js'

const router = Router()

router.get('/combustion/buscar', buscarVeiculo)
router.get('/combustion/marcas', listarMarcas)
router.get('/combustion/modelos', listarModelos)
router.post('/combustion/selecionar', selecionarVeiculo)

export default router
