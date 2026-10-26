// Glob mínimo para escopo: `**` (qualquer profundidade), `*` (um segmento), `?`, e `dir/` (prefixo).
export function globToRegExp(glob) {
  const g = glob.replace(/\\/g, '/').replace(/^\.\//, '')
  if (g.endsWith('/')) return new RegExp(`^${escape(g)}`, 'i')
  let re = ''
  for (let i = 0; i < g.length; i++) {
    const c = g[i]
    if (c === '*' && g[i + 1] === '*') {
      re += g[i + 2] === '/' ? '(?:.*/)?' : '.*'
      i += g[i + 2] === '/' ? 2 : 1
    } else if (c === '*') re += '[^/]*'
    else if (c === '?') re += '[^/]'
    else re += escape(c)
  }
  return new RegExp(`^${re}$`, 'i')
}

function escape(s) {
  return s.replace(/[.+^${}()|[\]\\]/g, '\\$&')
}

export function matchesAny(rel, globs) {
  return globs.some((g) => globToRegExp(g).test(rel))
}
