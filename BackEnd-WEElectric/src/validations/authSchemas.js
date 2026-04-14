import { z } from 'zod'

export const registerSchema = z.object({
  nome_completo: z.string().min(3, 'Nome deve ter pelo menos 3 caracteres'),
  sexo: z.enum(['masculino', 'feminino', 'outro', 'prefiro_nao_dizer'], {
    errorMap: () => ({ message: 'Sexo inválido' }),
  }),
  data_nascimento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de data inválido (AAAA-MM-DD)'),
  email: z.string().email('Email inválido'),
  senha: z.string().min(6, 'Senha deve ter pelo menos 6 caracteres'),
  rua: z.string().min(2, 'Rua é obrigatória'),
  numero: z.string().min(1, 'Número é obrigatório'),
  bairro: z.string().min(2, 'Bairro é obrigatório'),
  cidade: z.string().min(2, 'Cidade é obrigatória'),
  estado: z.string().length(2, 'Estado deve ter 2 caracteres (ex: SC)'),
  cep: z.string().regex(/^\d{5}-?\d{3}$/, 'CEP inválido (ex: 88900-000)'),
  tipos_veiculo: z.array(
    z.enum(['combustao', 'eletrico', 'hibrido'])
  ).min(1, 'Selecione pelo menos um tipo de veículo'),
})

export const loginSchema = z.object({
  email: z.string().email('Email inválido'),
  senha: z.string().min(1, 'Senha é obrigatória'),
})

export const atualizarPerfilBasicoSchema = z.object({
  nome_completo: z.string().min(3, 'Nome deve ter pelo menos 3 caracteres'),
  sexo: z.enum(['masculino', 'feminino', 'outro', 'prefiro_nao_dizer'], {
    errorMap: () => ({ message: 'Sexo inválido' }),
  }),
  data_nascimento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de data inválido (AAAA-MM-DD)'),
  rua: z.string().min(2, 'Rua é obrigatória'),
  numero: z.string().min(1, 'Número é obrigatório'),
  bairro: z.string().min(2, 'Bairro é obrigatório'),
  cidade: z.string().min(2, 'Cidade é obrigatória'),
  estado: z.string().length(2, 'Estado deve ter 2 caracteres (ex: SC)'),
  cep: z.string().regex(/^\d{5}-?\d{3}$/, 'CEP inválido (ex: 88900-000)'),
  tipos_veiculo: z.array(
    z.enum(['combustao', 'eletrico', 'hibrido'])
  ).min(1, 'Selecione pelo menos um tipo de veículo'),
})
