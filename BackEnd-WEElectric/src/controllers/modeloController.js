import * as modeloService from '../services/modeloService.js'
import { listarModelosQuerySchema } from '../validations/modeloSchemas.js'
import { vehicleIdSchema } from '../validations/catalogoSchemas.js'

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

// Modelos elétricos/híbridos com specs — endpoint consumido pelo Match
export async function listarModelosComSpecs(req, res, next) {
  try {
    const modelos = await modeloService.listarModelosComSpecs()
    res.status(200).json({ success: true, data: modelos })
  } catch (err) {
    next(err)
  }
}

// Todos os veículos no formato flat — endpoint consumido pela Calculadora
export async function listarVeiculos(req, res, next) {
  try {
    const veiculos = await modeloService.listarVeiculosCalculadora()
    res.status(200).json({ success: true, data: veiculos })
  } catch (err) {
    next(err)
  }
}

export async function obterModelo(req, res, next) {
  try {
    const id = req.params.id
    if (!/^[1-9]\d*$/u.test(id) && !vehicleIdSchema.safeParse(id).success) {
      return res.status(400).json({ success: false, error: 'ID inválido' })
    }
    const modelo = await modeloService.obterModeloPorId(id)
    res.status(200).json({ success: true, data: modelo })
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ success: false, error: err.message, code: err.code, restart: err.restart })
    }
    next(err)
  }
}

export async function obterHistoricoPrecos(req, res, next) {
  try {
    const id = req.params.id
    if (!/^[1-9]\d*$/u.test(id) && !vehicleIdSchema.safeParse(id).success) {
      return res.status(400).json({ success: false, error: 'ID inválido' })
    }
    const historico = await modeloService.obterHistoricoPrecos(id)
    res.status(200).json({ success: true, data: historico })
  } catch (err) {
    next(err)
  }
}
