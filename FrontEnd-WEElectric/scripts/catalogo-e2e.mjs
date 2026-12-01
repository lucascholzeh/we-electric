import { spawn } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { createServer } from 'node:net'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import process from 'node:process'

const frontend = fileURLToPath(new URL('../', import.meta.url))
const workspace = resolve(frontend, '..')
const browsers = resolve(workspace, '.catalogo-local/playwright')
const operation = process.argv[2] ?? 'test'
const allowed = new Set(['test', 'serve', 'install', 'list', 'smoke'])
if (!allowed.has(operation)) throw new Error('Use test, serve, install, list or smoke')

// Only operating-system settings cross into the isolated local services.
const systemKeys = ['PATH', 'Path', 'PATHEXT', 'SystemRoot', 'WINDIR', 'COMSPEC', 'TEMP', 'TMP', 'USERPROFILE', 'LOCALAPPDATA', 'APPDATA', 'HOME']
const env = Object.fromEntries(systemKeys.filter((key) => process.env[key]).map((key) => [key, process.env[key]]))
Object.assign(env, { WE_ENV: 'local', HOST: '127.0.0.1', PORT: '3000',
  VITE_API_URL: 'http://127.0.0.1:3000/api', PLAYWRIGHT_BROWSERS_PATH: browsers })
const children = new Set()
function run(script, args = [], cwd = frontend) {
  const child = spawn(process.execPath, [script, ...args], { cwd, env, stdio: 'inherit', windowsHide: true })
  children.add(child)
  child.once('exit', () => children.delete(child))
  return child
}
async function finish(child) {
  return new Promise((resolveExit, reject) => {
    child.once('error', reject)
    child.once('exit', (code, signal) => resolveExit(code ?? (signal ? 1 : 0)))
  })
}
function cleanup() {
  // These are direct Node children owned by this invocation; no port/PID-wide kills.
  for (const child of children) child.kill()
}
process.once('SIGINT', () => { cleanup(); process.exitCode = 130 })
process.once('SIGTERM', () => { cleanup(); process.exitCode = 143 })
process.once('exit', cleanup)

const playwright = resolve(frontend, 'node_modules/@playwright/test/cli.js')
await mkdir(browsers, { recursive: true })
if (operation === 'serve') {
  for (const port of [3000, 5173]) {
    await new Promise((done, reject) => {
      const probe = createServer()
      probe.once('error', () => reject(new Error(`Loopback port ${port} is occupied; no process was stopped`)))
      probe.listen(port, '127.0.0.1', () => probe.close(done))
    })
  }
  const buildCode = await finish(run(resolve(frontend, 'node_modules/vite/bin/vite.js'), ['build', '--mode', 'catalogo-local']))
  if (buildCode !== 0) { process.exitCode = buildCode; throw new Error('Local frontend build failed') }
  const backend = run(resolve(workspace, 'BackEnd-WEElectric/scripts/local.js'), ['serve'], resolve(workspace, 'BackEnd-WEElectric'))
  const vite = run(resolve(frontend, 'node_modules/vite/bin/vite.js'), ['preview', '--mode', 'catalogo-local', '--host', '127.0.0.1', '--port', '5173', '--strictPort'])
  const code = await Promise.race([finish(backend), finish(vite)])
  cleanup()
  process.exitCode = code
} else if (operation === 'smoke') {
  process.env.PLAYWRIGHT_BROWSERS_PATH = browsers
  const { chromium } = await import('@playwright/test')
  const browser = await chromium.launch({ headless: true })
  try {
    const page = await browser.newPage()
    await page.setContent('<title>Local browser harness</title>')
    if (await page.title() !== 'Local browser harness') throw new Error('Browser smoke failed')
    console.log('Chromium local binary smoke passed')
  } finally { await browser.close() }
} else {
  const args = operation === 'install' ? ['install', 'chromium', '--only-shell']
    : ['test', ...(operation === 'list' ? ['--list'] : process.argv.slice(3))]
  process.exitCode = await finish(run(playwright, args))
}
