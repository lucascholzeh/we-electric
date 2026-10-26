import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { PROJECT_DIR } from './paths.mjs'

// Ecossistemas reconhecidos mas sem runner automático no Harness (ficam como NOT VERIFIED).
const OTHER_STACKS = [
  { file: 'pyproject.toml', stack: 'python', hint: 'pytest / ruff / mypy' },
  { file: 'requirements.txt', stack: 'python', hint: 'pytest / ruff / mypy' },
  { file: 'composer.json', stack: 'php', hint: 'PHPUnit / Pest / PHPStan' },
  { file: 'go.mod', stack: 'go', hint: 'go test / go vet' },
  { file: 'Cargo.toml', stack: 'rust', hint: 'cargo test / clippy' },
]

function localBin(appDir, rel) {
  const p = path.join(appDir, 'node_modules', rel)
  return existsSync(p) ? p : null
}

// Detecta apps (diretórios de 1º nível com manifesto) e as ferramentas que eles realmente têm instaladas.
export function detectApps(dir = PROJECT_DIR) {
  const apps = []
  const candidates = [{ name: '.', dir }, ...readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.startsWith('.') && e.name !== 'node_modules')
    .map((e) => ({ name: e.name, dir: path.join(dir, e.name) }))]

  for (const { name, dir: appDir } of candidates) {
    const pkgPath = path.join(appDir, 'package.json')
    if (existsSync(pkgPath)) {
      const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
      const deps = { ...pkg.dependencies, ...pkg.devDependencies }
      apps.push({
        name,
        dir: appDir,
        stack: 'node',
        type: pkg.type || 'commonjs',
        scripts: pkg.scripts || {},
        tools: {
          eslint: deps.eslint ? localBin(appDir, 'eslint/bin/eslint.js') : null,
          vitest: deps.vitest ? localBin(appDir, 'vitest/vitest.mjs') : null,
          vite: deps.vite && pkg.scripts?.build ? localBin(appDir, 'vite/bin/vite.js') : null,
        },
        hasVue: Boolean(deps.vue),
      })
      continue
    }
    const other = OTHER_STACKS.find((s) => existsSync(path.join(appDir, s.file)))
    if (other && name !== '.') apps.push({ name, dir: appDir, stack: other.stack, hint: other.hint, scripts: {}, tools: {} })
  }
  return apps
}

export function appForFile(rel, apps) {
  return apps.find((a) => a.name !== '.' && (rel === a.name || rel.startsWith(`${a.name}/`))) || null
}

export function relToApp(rel, app) {
  return app.name === '.' ? rel : rel.slice(app.name.length + 1)
}
