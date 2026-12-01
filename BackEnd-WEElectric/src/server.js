import { env } from './config/env.js'
import app from './app.js'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

export function startServer() {
  return app.listen(env.PORT, env.HOST, () => {
    console.log(`Servidor rodando na porta ${env.PORT}`)
  })
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  startServer()
}
