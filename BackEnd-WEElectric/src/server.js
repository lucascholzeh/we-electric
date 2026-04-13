import { env } from './config/env.js'
import app from './app.js'
import { initializeDatabase } from './database/setup.js'

async function start() {
  await initializeDatabase()
  app.listen(env.PORT, () => {
    console.log(`Servidor rodando na porta ${env.PORT}`)
  })
}

start().catch(console.error)
