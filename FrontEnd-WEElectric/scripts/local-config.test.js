import { describe, expect, it } from 'vitest'
import { localOptions } from './local-config.js'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { resolveConfig } from 'vite'

describe('frontend catálogo local', () => {
  it('ignora arquivos env e restringe dev/preview a loopback', () => {
    const options = localOptions()
    expect(options.envDir).toMatch(/catalogo-env[\\/]$/)
    expect(options.server.host).toBe('127.0.0.1')
    expect(options.preview.host).toBe('127.0.0.1')
    expect(JSON.parse(options.define['import.meta.env.VITE_API_URL'])).toBe('http://127.0.0.1:3000/api')
  })
  it.each([
    'https://production.example/api', 'http://127.0.0.1.example:3000/api',
    'http://0.0.0.0:3000/api', 'http://localhost:3000/api',
    'http://127.0.0.1:3000/api?host=remote', 'http://127.0.0.1:3000/api#remote',
    'http://user:secret@127.0.0.1:3000/api', 'http://127.0.0.1:99999/api',
  ])('rejeita destino ou formato inseguro %s', (VITE_API_URL) => {
    expect(() => localOptions({ VITE_API_URL })).toThrow()
  })
  it('aceita outra porta explícita de loopback', () => {
    expect(localOptions({ VITE_API_URL: 'http://[::1]:3100/api' }).envDir).toMatch(/catalogo-env[\\/]$/)
  })
  it('Vite resolvido não carrega o arquivo legado da raiz', async () => {
    const fixture = await mkdtemp(join(tmpdir(), 'we-catalogo-vite-'))
    try {
      await writeFile(join(fixture, '.env'), 'VITE_CATALOGO_FIXTURE=legado\n')
      const resolved = await resolveConfig({ configFile: false, root: fixture, ...localOptions() }, 'serve', 'catalogo-local')
      expect(resolved.envDir).not.toBe(fixture)
      expect(resolved.env.VITE_CATALOGO_FIXTURE).toBeUndefined()
      expect(resolved.server.host).toBe('127.0.0.1')
    } finally {
      await rm(fixture, { recursive: true, force: true })
    }
  })
})
