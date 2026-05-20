import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  SUPABASE_URL: z.string().url('SUPABASE_URL inválida'),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1, 'SUPABASE_SERVICE_ROLE_KEY ausente'),
  IMAGE_BUCKET: z.string().default('vehicle-images'),
  WIKIMEDIA_USER_AGENT: z
    .string()
    .default('WE-Electric-Image-Pipeline/1.0 (lucasschoff@gmail.com)'),
  SKIP_BG_REMOVAL: z
    .string()
    .optional()
    .transform((v) => {
      if (!v) return false;
      const s = v.trim().toLowerCase();
      return s === '1' || s === 'true' || s === 'yes' || s === 'sim';
    }),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  console.error('Configuração inválida (images pipeline):');
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

export const config = parsed.data;
