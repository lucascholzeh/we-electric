import { describe, expect, it, vi } from 'vitest'
import axios from 'axios'
import { buscarNoticias } from './noticiasService.js'

vi.mock('axios', () => ({ default: { get: vi.fn() } }))
vi.mock('../config/env.js', () => ({ env: { WE_ENV: 'local' } }))

describe('notícias no ambiente local', () => {
  it('bloqueia chamadas externas antes do cliente HTTP', async () => {
    await expect(buscarNoticias()).rejects.toMatchObject({ status: 503 })
    expect(axios.get).not.toHaveBeenCalled()
  })
})
