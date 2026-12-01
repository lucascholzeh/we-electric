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
      return res.status(err.status).json({ success: false, error: err.message, code: err.code, restart: err.restart })
    }
    next(err)
  }
}

export async function listarMarcas(req, res, next) {
  try {
    const filtro = String(req.query.q || '').trim()
    const marcas = await combustionService.listarMarcas(filtro)
    res.status(200).json({ success: true, data: marcas })
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ success: false, error: err.message, code: err.code, restart: err.restart })
    }
    next(err)
  }
}

export async function listarModelos(req, res, next) {
  try {
    const marca = String(req.query.marca || '').trim()
    const modelo = String(req.query.modelo || '').trim()
    if (!marca) {
      return res.status(400).json({ success: false, error: 'Informe a marca.' })
    }
    if (!modelo || modelo.length < 2) {
      return res.status(400).json({ success: false, error: 'Digite ao menos 2 caracteres do modelo.' })
    }
    const result = await combustionService.buscarModelosPorMarca(marca, modelo)
    res.status(200).json({ success: true, data: result.modelos, fonte: result.fonte })
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ success: false, error: err.message, code: err.code, restart: err.restart })
    }
    next(err)
  }
}

export async function listarModelosBanco(req, res, next) {
  try {
    const marca = String(req.query.marca || '').trim()
    if (!marca) {
      return res.status(400).json({ success: false, error: 'Informe a marca.' })
    }
    const modelos = await combustionService.listarModelosPorMarcaBanco(marca)
    res.status(200).json({ success: true, data: modelos })
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ success: false, error: err.message, code: err.code, restart: err.restart })
    }
    next(err)
  }
}

export async function seedMarcas(req, res, next) {
  try {
    const resultado = await combustionService.seedMarcas()
    res.status(200).json({ success: true, data: resultado })
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ success: false, error: err.message, code: err.code, restart: err.restart })
    }
    next(err)
  }
}

export async function selecionarVeiculo(req, res, next) {
  try {
    const autodata_id = String(req.body?.autodata_id || '').trim()
    if (!autodata_id) {
      return res.status(400).json({ success: false, error: 'Informe o autodata_id.' })
    }
    const veiculo = await combustionService.selecionarVeiculo(autodata_id)
    res.status(200).json({ success: true, data: veiculo })
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ success: false, error: err.message, code: err.code, restart: err.restart })
    }
    next(err)
  }
}

