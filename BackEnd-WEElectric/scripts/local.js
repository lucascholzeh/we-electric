// O modo precisa ser definido antes de importar configuração ou clientes de banco.
process.env.WE_ENV = 'local'

const operation = process.argv[2] || 'serve'
if (!['serve', 'legacy-schema'].includes(operation)) {
  throw new Error('Operação local inválida: use serve ou legacy-schema')
}

if (operation === 'serve') {
  const { catalogoOptions } = await import('../src/database/catalogo.js')
  catalogoOptions()
  const { startServer } = await import('../src/server.js')
  startServer()
} else {
  const { initializeDatabase } = await import('../src/database/setup.js')
  const { pool } = await import('../src/database/connection.js')
  try {
    await initializeDatabase()
  } finally {
    await pool.end()
  }
}
