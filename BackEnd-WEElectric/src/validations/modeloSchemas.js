import { z } from 'zod'

export const listarModelosQuerySchema = z.object({
  marca: z.string().trim().max(100).optional(),
  combustivel: z.enum(['eletrico', 'combustao', 'hibrido']).optional(),
  q: z.string().trim().max(100).optional(),
})
