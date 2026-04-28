import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  FIRECRAWL_API_KEY: z.string().min(1, 'FIRECRAWL_API_KEY ausente'),
  DATABASE_URL: z.string().url('DATABASE_URL inválida'),
  LOG_LEVEL: z
    .string()
    .default('info')
    .transform((v) => v.toLowerCase())
    .pipe(z.enum(['debug', 'info', 'warn', 'error'])),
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
