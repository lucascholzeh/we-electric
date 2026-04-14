import * as condutorService from '../services/condutorService.js'

export async function obterMeuPerfil(req, res, next) {
  try {
    const perfil = await condutorService.obterPerfil(req.user.id)
    res.status(200).json({ success: true, data: perfil })
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ success: false, error: err.message })
    }
    next(err)
  }
}

export async function salvarMeuPerfil(req, res, next) {
  try {
    const perfil = await condutorService.salvarPerfil(req.user.id, req.body)
    res.status(200).json({ success: true, data: perfil })
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ success: false, error: err.message })
    }
    next(err)
  }
}

export async function atualizarMeuPerfil(req, res, next) {
  try {
    const perfil = await condutorService.atualizarParcial(req.user.id, req.body)
    res.status(200).json({ success: true, data: perfil })
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ success: false, error: err.message })
    }
    next(err)
  }
}
