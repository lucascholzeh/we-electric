import { z } from 'zod'

const text = z.string().trim().min(1).max(160)
const year = z.coerce.number().int().min(1886).max(2200)
export const vehicleIdSchema = z.string().uuid().transform((id) => id.toLowerCase())
export const revisionQuerySchema = z.object({ revisao: vehicleIdSchema.optional() }).strict()
export const catalogoQuerySchema = z.object({
  marca: text.optional(), nome: text.optional(), anoMin: year.optional(), anoMax: year.optional(),
  motorizacao: z.enum(['BEV', 'HEV', 'PHEV', 'MHEV', 'ICE', 'combustion']).transform((v) => v === 'combustion' ? 'ICE' : v).optional(),
  combustivel: z.enum(['gasoline', 'ethanol', 'diesel', 'electricity', 'flex']).optional(),
  compra: z.enum(['new', 'used']).optional(), linha: z.enum(['current', 'history']).optional(),
  revisao: vehicleIdSchema.optional(), limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().min(1).max(4096).optional(),
}).strict().refine((q) => q.anoMin === undefined || q.anoMax === undefined || q.anoMin <= q.anoMax,
  { message: 'anoMin deve ser menor ou igual a anoMax' })
