import * as noticiasService from '../services/noticiasService.js'

export async function buscarNoticias(req, res, next) {
  try {
    const resultado = await noticiasService.buscarNoticias()
    res.status(200).json({ success: true, data: resultado })
  } catch (err) {
    if (err.status === 503) {
      return res.status(503).json({ success: false, error: err.message })
    }
    next(err)
  }
}
