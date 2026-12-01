import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { assertLocalUrl, LOCAL_DATABASE_URL, LOCAL_SUPABASE_URL } from './localSafety.js';

const modeSchema = z.enum(['local', 'development', 'production', 'test']).optional();
if (!modeSchema.safeParse(process.env.WE_ENV).success) throw new Error('WE_ENV inválido');

// O modo local é escolhido antes do dotenv: o .env legado pode conter produção.
if (process.env.WE_ENV === 'local') {
  dotenv.config({ path: fileURLToPath(new URL('../.env.catalogo.local', import.meta.url)), override: false });
} else {
  dotenv.config();
}

const schema = z.object({
  WE_ENV: modeSchema,
  FIRECRAWL_API_KEY: z.string().optional(),
  DATABASE_URL: z.string().optional(),
  SUPABASE_URL: z.string().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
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
  ONLY_ELECTRIFIED: z
    .string()
    .optional()
    .transform((v) => {
      if (!v) return false;
      const s = v.trim().toLowerCase();
      return s === '1' || s === 'true' || s === 'yes' || s === 'sim';
    }),
});

export function parseConfig(environment) {
  const parsed = schema.safeParse(environment);
  if (!parsed.success) {
    const fields = [...new Set(parsed.error.issues.map((issue) => issue.path.join('.')))];
    throw new Error(`Configuração inválida: ${fields.join(', ')}`);
  }
  const data = parsed.data;
  if (data.WE_ENV === 'local') {
    data.DATABASE_URL ??= LOCAL_DATABASE_URL;
    data.SUPABASE_URL ??= LOCAL_SUPABASE_URL;
  }
  return data;
}

export const config = parseConfig(process.env);

function requireValue(value, field) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${field} ausente`);
  return value;
}

function requireUrl(value, field, configuration) {
  requireValue(value, field);
  if (configuration.WE_ENV === 'local') return assertLocalUrl(value, field);
  if (!z.string().url().safeParse(value).success) throw new Error(`${field} inválida`);
  return value;
}

// Credenciais são exigidas na operação que usa o serviço, nunca para importar parsers.
export function databaseOptions(configuration = config) {
  return { connectionString: requireUrl(configuration.DATABASE_URL, 'DATABASE_URL', configuration) };
}

export function storageOptions(configuration = config) {
  const url = requireUrl(configuration.SUPABASE_URL, 'SUPABASE_URL', configuration);
  const key = requireValue(configuration.SUPABASE_SERVICE_ROLE_KEY, 'SUPABASE_SERVICE_ROLE_KEY');
  return { url, key };
}

export function firecrawlOptions(configuration = config) {
  if (configuration.WE_ENV === 'local') {
    throw new Error('Conector pago suspenso até orçamento verificado');
  }
  return { apiKey: requireValue(configuration.FIRECRAWL_API_KEY, 'FIRECRAWL_API_KEY') };
}
