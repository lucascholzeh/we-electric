import { z } from 'zod';

export const EVRecord = z.object({
  marca: z.string().min(1),
  modelo: z.string().min(1),
  ano: z.number().int().min(2015).max(2030),
  combustivel: z.enum(['eletrico', 'hibrido']),

  // Campos da ficha técnica (BYD via Firecrawl)
  autonomia_km: z.number().int().positive().nullable().optional(),
  potencia_cv: z.number().int().positive().nullable().optional(),
  capacidade_bateria_kwh: z.number().positive().nullable().optional(),
  capacidade_tanque_l: z.number().positive().nullable().optional(),
  tempo_0_100: z.number().positive().nullable().optional(),
  velocidade_maxima_kmh: z.number().int().positive().nullable().optional(),
  numero_lugares: z.number().int().min(2).max(9).nullable().optional(),
  porta_malas_l: z.number().int().positive().nullable().optional(),
  preco_base: z.number().positive().nullable().optional(),
  imagem_url: z.string().url().nullable().optional(),
  descricao: z.string().nullable().optional(),

  // Campos do InMetro (preenchidos no merge.js)
  consumo_cidade: z.number().positive().nullable().optional(),
  consumo_estrada: z.number().positive().nullable().optional(),
  consumo_eletrico: z.number().positive().nullable().optional(),
  classificacao_inmetro: z.string().max(10).nullable().optional(),

  fonte_dados: z.string().default('byd-firecrawl'),
  confiabilidade: z.number().int().min(0).max(100).default(80),

  // Origem do PDF (para metadata)
  pdf_url: z.string().url().nullable().optional(),
});
