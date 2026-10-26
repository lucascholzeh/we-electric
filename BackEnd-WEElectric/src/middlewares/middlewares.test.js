import { describe, it, expect, vi } from 'vitest'
import dotenv from 'dotenv'
import jwt from 'jsonwebtoken'
import { z } from 'zod'
import { validate } from './validate.js'
import { authMiddleware } from './authMiddleware.js'
import { env } from '../config/env.js'

// O .env real aponta para o Supabase de PRODUÇÃO: config/env.js nunca pode carregá-lo nos testes.
vi.mock('dotenv', () => ({ default: { config: vi.fn(() => ({ parsed: {} })) } }))

function mockRes() {
  const res = {}
  res.status = vi.fn(() => res)
  res.json = vi.fn(() => res)
  return res
}

describe('config/env.js', () => {
  it('não lê o .env real nos testes (dotenv é mock; nada aponta para o Supabase)', () => {
    expect(vi.isMockFunction(dotenv.config)).toBe(true)
    expect(env.DATABASE_URL).not.toMatch(/supabase/i)
  })
})

describe('validate', () => {
  const schema = z.object({
    nome: z.string().min(2, 'Nome curto'),
    idade: z.number().min(0, 'Idade negativa'),
  })

  it('responde 400 com todas as mensagens quando o body é inválido', () => {
    const req = { body: { nome: 'a', idade: -1 } }
    const res = mockRes()
    const next = vi.fn()
    validate(schema)(req, res, next)
    expect(next).not.toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith({ success: false, error: 'Nome curto. Idade negativa' })
  })

  it('substitui o body pelo dado validado e segue', () => {
    const req = { body: { nome: 'Ana', idade: 30, extra: 'removido' } }
    const next = vi.fn()
    validate(schema)(req, mockRes(), next)
    expect(next).toHaveBeenCalledOnce()
    expect(req.body).toEqual({ nome: 'Ana', idade: 30 })
  })

  it('trata body ausente como inválido', () => {
    const res = mockRes()
    validate(schema)({}, res, vi.fn())
    expect(res.status).toHaveBeenCalledWith(400)
  })
})

describe('authMiddleware', () => {
  const run = (authorization) => {
    const req = { headers: authorization === undefined ? {} : { authorization } }
    const res = mockRes()
    const next = vi.fn()
    authMiddleware(req, res, next)
    return { req, res, next }
  }

  it.each([
    [undefined, 'Token não fornecido'],
    ['Basic abc', 'Token não fornecido'],
    ['Bearer token-invalido', 'Token inválido ou expirado'],
  ])('rejeita authorization=%j com 401', (header, erro) => {
    const { res, next } = run(header)
    expect(next).not.toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(401)
    expect(res.json).toHaveBeenCalledWith({ success: false, error: erro })
  })

  it('rejeita token assinado com outro segredo', () => {
    const token = jwt.sign({ id: 1 }, `${env.JWT_SECRET}-outro`)
    expect(run(`Bearer ${token}`).res.status).toHaveBeenCalledWith(401)
  })

  it('rejeita token expirado', () => {
    const token = jwt.sign({ id: 1, exp: Math.floor(Date.now() / 1000) - 60 }, env.JWT_SECRET)
    expect(run(`Bearer ${token}`).res.status).toHaveBeenCalledWith(401)
  })

  it('injeta req.user com token válido', () => {
    const token = jwt.sign({ id: 7, email: 'a@b.com' }, env.JWT_SECRET, { expiresIn: '5m' })
    const { req, next } = run(`Bearer ${token}`)
    expect(next).toHaveBeenCalledOnce()
    expect(req.user).toMatchObject({ id: 7, email: 'a@b.com' })
  })
})
