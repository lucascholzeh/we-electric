const LOCAL_HOSTS = new Set(['127.0.0.1', '[::1]'])
const DATABASE_LITERAL = /^postgres(?:ql)?:\/\/[^\s/?#@\\]+@(?:127\.0\.0\.1|\[::1\])(?::\d+)?\/[^\s/?#\\]+$/
const STORAGE_LITERAL = /^https?:\/\/(?:127\.0\.0\.1|\[::1\])(?::\d+)?\/?$/

export function assertLocalUrl(value, name, kind = 'database') {
  let url
  try {
    if (typeof value !== 'string' || value !== value.trim()) throw new Error()
    url = new URL(value)
  } catch {
    throw new Error(`${name} inválida para o ambiente local`)
  }

  const protocols = kind === 'database' ? ['postgres:', 'postgresql:'] : ['http:', 'https:']
  const literal = kind === 'database' ? DATABASE_LITERAL : STORAGE_LITERAL
  if (!literal.test(value) || !protocols.includes(url.protocol) || !LOCAL_HOSTS.has(url.hostname) || url.search || url.hash) {
    throw new Error(`${name} deve apontar para loopback, sem parâmetros ou fragmentos`)
  }
  if (kind === 'storage' && (url.username || url.password || !['', '/'].includes(url.pathname))) {
    throw new Error(`${name} deve conter somente a origem local do Storage`)
  }
  if (kind === 'database' && (!url.username || !url.password || url.pathname.length < 2)) {
    throw new Error(`${name} deve informar usuário, senha e banco locais`)
  }
  return value
}

export function assertLocalDatabase(env) {
  if (env.WE_ENV !== 'local') throw new Error('Esta operação exige WE_ENV=local')
  assertLocalUrl(env.DATABASE_URL, 'DATABASE_URL')
  if (env.SUPABASE_URL) assertLocalUrl(env.SUPABASE_URL, 'SUPABASE_URL', 'storage')
}
