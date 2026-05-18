import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  FIRECRAWL_API_KEY: z.string().min(1, 'FIRECRAWL_API_KEY ausente'),
  DATABASE_URL: z.string().url('DATABASE_URL inválida'),
  BRAND_URL: z.string().url('BRAND_URL inválida — ex.: https://www.fichacompleta.com.br/carros/byd/').optional().or(z.literal('')).transform((v) => v || ''),
  LOG_LEVEL: z
    .string()
    .default('info')
    .transform((v) => v.toLowerCase())
    .pipe(z.enum(['debug', 'info', 'warn', 'error'])),
  MODEL_FILTER: z
    .string()
    .optional()
    .transform((v) => (v ? v.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean) : [])),
  VERSION_URLS: z
    .string()
    .optional()
    .transform((v) => (v ? v.split(',').map((s) => s.trim()).filter(Boolean) : [])),
  YEAR_FILTER: z
    .string()
    .optional()
    .transform((v) => (v ? v.split(',').map((s) => parseInt(s.trim(), 10)).filter((n) => !isNaN(n)) : [])),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  console.error('Configuração inválida:');
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

export const config = parsed.data;
