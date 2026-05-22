import { Router } from 'express'
import {
  buscarVeiculo,
  listarMarcas,
  listarModelos,
  listarModelosBanco,
  selecionarVeiculo,
  seedMarcas,
} from '../controllers/combustionController.js'

const router = Router()

router.get('/combustion/buscar', buscarVeiculo)
router.get('/combustion/marcas', listarMarcas)
router.get('/combustion/modelos', listarModelos)
router.get('/combustion/modelos-banco', listarModelosBanco)
router.post('/combustion/selecionar', selecionarVeiculo)
router.post('/combustion/seed-marcas', seedMarcas)

export default router
