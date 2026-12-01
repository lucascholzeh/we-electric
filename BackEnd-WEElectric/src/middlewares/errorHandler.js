export function errorHandler(err, req, res, next) {
  if (err.code && err.status) return res.status(err.status).json({ success: false, error: err.message, code: err.code, restart: err.restart })
  console.error(err)
  res.status(500).json({ success: false, error: 'Erro interno do servidor' })
}
