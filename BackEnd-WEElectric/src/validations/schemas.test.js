import { describe, it, expect } from 'vitest'
import { registerSchema, loginSchema, atualizarPerfilBasicoSchema } from './authSchemas.js'
import { perfilCondutorSchema, perfilCondutorPatchSchema } from './condutorSchemas.js'
import { listarModelosQuerySchema } from './modeloSchemas.js'

const registroValido = {
  nome_completo: 'Maria Silva',
  sexo: 'feminino',
  data_nascimento: '1990-05-20',
  email: 'maria@example.com',
  senha: 'segura123',
  rua: 'Rua A',
  numero: '10',
  bairro: 'Centro',
  cidade: 'Itajaí',
  estado: 'SC',
  cep: '88900-000',
  tipos_veiculo: ['eletrico'],
}

const perfilValido = {
  possui_carro: 'sim',
  perfil_deslocamento: 'cidade_curta',
  km_mensal_medio: 1200,
  frequencia_viagens_longas: 'ate_3_mes',
  faixa_investimento: '150k_250k',
  passageiros_frequentes: 4,
  prioridade: 'economia',
  uso_principal: 'familia',
}

describe('registerSchema', () => {
  it('aceita payload válido e descarta campos desconhecidos', () => {
    const r = registerSchema.safeParse({ ...registroValido, admin: true })
    expect(r.success).toBe(true)
    expect(r.data).not.toHaveProperty('admin')
  })

  it.each([
    ['email', 'nao-e-email'],
    ['senha', '12345'],
    ['estado', 'SCC'],
    ['cep', '8890-000'],
    ['data_nascimento', '20/05/1990'],
    ['sexo', 'x'],
    ['tipos_veiculo', []],
    ['tipos_veiculo', ['diesel']],
  ])('rejeita %s inválido (%j)', (campo, valor) => {
    expect(registerSchema.safeParse({ ...registroValido, [campo]: valor }).success).toBe(false)
  })

  it('aceita CEP sem hífen', () => {
    expect(registerSchema.safeParse({ ...registroValido, cep: '88900000' }).success).toBe(true)
  })

  it('perfil básico não aceita troca de email/senha', () => {
    const { email: _e, senha: _s, ...basico } = registroValido
    const r = atualizarPerfilBasicoSchema.safeParse({ ...basico, email: 'outro@example.com', senha: 'x' })
    expect(r.success).toBe(true)
    expect(r.data).not.toHaveProperty('email')
    expect(r.data).not.toHaveProperty('senha')
  })
})

describe('loginSchema', () => {
  it('exige email válido e senha não vazia', () => {
    expect(loginSchema.safeParse({ email: 'a@b.com', senha: 'x' }).success).toBe(true)
    expect(loginSchema.safeParse({ email: 'a@b.com', senha: '' }).success).toBe(false)
    expect(loginSchema.safeParse({ senha: 'x' }).success).toBe(false)
  })
})

describe('perfilCondutorSchema', () => {
  it('aceita perfil válido com foco_viagem nulo ou ausente', () => {
    expect(perfilCondutorSchema.safeParse(perfilValido).success).toBe(true)
    expect(perfilCondutorSchema.safeParse({ ...perfilValido, foco_viagem: null }).success).toBe(true)
  })

  it.each([
    ['km_mensal_medio', -1],
    ['km_mensal_medio', 10.5],
    ['km_mensal_medio', '1200'],
    ['passageiros_frequentes', 0],
    ['passageiros_frequentes', 8],
    ['prioridade', 'velocidade'],
    ['foco_viagem', 'turismo'],
  ])('rejeita %s = %j', (campo, valor) => {
    expect(perfilCondutorSchema.safeParse({ ...perfilValido, [campo]: valor }).success).toBe(false)
  })

  it('patch aceita objeto parcial mas ainda valida os tipos', () => {
    expect(perfilCondutorPatchSchema.safeParse({}).success).toBe(true)
    expect(perfilCondutorPatchSchema.safeParse({ prioridade: 'conforto' }).success).toBe(true)
    expect(perfilCondutorPatchSchema.safeParse({ passageiros_frequentes: 9 }).success).toBe(false)
  })
})

describe('listarModelosQuerySchema', () => {
  it('normaliza espaços e aceita filtros opcionais', () => {
    const r = listarModelosQuerySchema.safeParse({ marca: '  BYD ', q: ' dol ' })
    expect(r.success).toBe(true)
    expect(r.data).toEqual({ marca: 'BYD', q: 'dol' })
  })

  it('limita tamanho e valida combustível', () => {
    expect(listarModelosQuerySchema.safeParse({ q: 'a'.repeat(101) }).success).toBe(false)
    expect(listarModelosQuerySchema.safeParse({ combustivel: 'diesel' }).success).toBe(false)
  })
})
