import { describe, expect, it, vi } from 'vitest'

const { listen } = vi.hoisted(() => ({ listen: vi.fn(() => 'listener') }))
vi.mock('./app.js', () => ({ default: { listen } }))
vi.mock('./config/env.js', () => ({ env: { PORT: 3000, HOST: '127.0.0.1' } }))
vi.mock('./database/setup.js', () => { throw new Error('O boot não pode importar o executor de DDL') })

describe('inicialização da API', () => {
  it('importa sem iniciar servidor; inicia em loopback sem importar DDL', async () => {
    const { startServer } = await import('./server.js')
    expect(listen).not.toHaveBeenCalled()
    expect(startServer()).toBe('listener')
    expect(listen).toHaveBeenCalledWith(3000, '127.0.0.1', expect.any(Function))
  })
})
