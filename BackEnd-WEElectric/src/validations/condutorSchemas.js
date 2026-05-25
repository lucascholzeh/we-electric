import { z } from 'zod'

export const perfilCondutorSchema = z.object({
  possui_carro: z.enum(['sim', 'nao'], {
    errorMap: () => ({ message: 'Informe se possui carro (sim/nao)' }),
  }),
  perfil_deslocamento: z.enum(
    ['cidade_curta', 'cidade_longa', 'estrada_curta', 'estrada_longa'],
    { errorMap: () => ({ message: 'Perfil de deslocamento inválido' }) }
  ),
  km_mensal_medio: z.number().int('Deve ser número inteiro').min(0, 'Não pode ser negativo'),
  frequencia_viagens_longas: z.enum(
    ['nunca', 'ate_3_mes', 'ate_10_mes', 'mais_10_mes'],
    { errorMap: () => ({ message: 'Frequência inválida' }) }
  ),
  faixa_investimento: z.enum(
    ['nao_definido', 'ate_80k', '80k_150k', '150k_250k', '250k_mais'],
    { errorMap: () => ({ message: 'Faixa de investimento inválida' }) }
  ),
  passageiros_frequentes: z.number().int().min(1, 'Mínimo 1 passageiro').max(7, 'Máximo 7 passageiros'),
  prioridade: z.enum(
    ['economia', 'conforto', 'performance', 'sustentabilidade'],
    { errorMap: () => ({ message: 'Prioridade inválida' }) }
  ),
  uso_principal: z.enum(
    ['trabalho', 'lazer', 'familia', 'misto'],
    { errorMap: () => ({ message: 'Uso principal inválido' }) }
  ),
  foco_viagem: z
    .enum(['conforto_economia', 'performance', 'equilibrado'], {
      errorMap: () => ({ message: 'Foco de viagem inválido' }),
    })
    .nullable()
    .optional(),
})

export const perfilCondutorPatchSchema = perfilCondutorSchema.partial()
