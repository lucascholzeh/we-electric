import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { join, dirname } from 'path';

const envPath = join(dirname(fileURLToPath(import.meta.url)), '../../.env');
const env = Object.fromEntries(
  readFileSync(envPath, 'utf8').split('\n')
    .filter(l => l.includes('=') && !l.startsWith('#'))
    .map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; })
);

const sb = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
const { data, error } = await sb.from('veiculos_eletricos').select('modelo, combustivel').order('modelo');
if (error) { console.error(error); process.exit(1); }
data.forEach(r => console.log(r.combustivel.padEnd(10), '|', r.modelo));
