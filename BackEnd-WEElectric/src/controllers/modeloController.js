import * as modeloService from '../services/modeloService.js'
import { listarModelosQuerySchema } from '../validations/modeloSchemas.js'

export async function listarMarcas(req, res, next) {
  try {
    const marcas = await modeloService.listarMarcas()
    res.status(200).json({ success: true, data: marcas })
  } catch (err) {
    next(err)
  }
}

export async function listarModelos(req, res, next) {
  try {
    const result = listarModelosQuerySchema.safeParse(req.query)
    if (!result.success) {
      const mensagem = result.error.errors.map((e) => e.message).join('. ')
      return res.status(400).json({ success: false, error: mensagem })
    }
    const modelos = await modeloService.listarModelos(result.data)
    res.status(200).json({ success: true, data: modelos })
  } catch (err) {
    next(err)
  }
}

export async function obterModelo(req, res, next) {
  try {
    const id = Number(req.params.id)
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, error: 'ID inválido' })
    }
    const modelo = await modeloService.obterModeloPorId(id)
    res.status(200).json({ success: true, data: modelo })
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ success: false, error: err.message })
    }
    next(err)
  }
}
