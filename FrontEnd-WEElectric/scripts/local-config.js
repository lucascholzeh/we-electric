export function localOptions(environment = {}) {
  const apiUrl = environment.VITE_API_URL ?? 'http://127.0.0.1:3000/api'
  if (!/^http:\/\/(127\.0\.0\.1|\[::1\]):\d+\/api\/?$/.test(apiUrl)) {
    throw new Error('VITE_API_URL deve apontar para a API em loopback no modo catalogo-local')
  }
  const parsed = new URL(apiUrl)
  if (!parsed.port || parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error('VITE_API_URL inválida para o catálogo local')
  }
  return {
    envDir: fileURLToPath(new URL('./catalogo-env/', import.meta.url)),
    define: { 'import.meta.env.VITE_API_URL': JSON.stringify(apiUrl) },
    server: { host: '127.0.0.1', port: 5173, strictPort: true },
    preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  }
}
import { fileURLToPath } from 'node:url'

