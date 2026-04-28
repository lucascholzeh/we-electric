import * as combustionService from '../services/combustionService.js'

export async function buscarVeiculo(req, res, next) {
  try {
    const q = String(req.query.q || '').trim()
    if (q.length < 2) {
      return res.status(400).json({ success: false, error: 'Informe ao menos 2 caracteres para buscar.' })
    }
    const veiculos = await combustionService.buscarVeiculo(q)
    res.status(200).json({ success: true, data: veiculos })
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ success: false, error: err.message })
    }
    next(err)
  }
}
