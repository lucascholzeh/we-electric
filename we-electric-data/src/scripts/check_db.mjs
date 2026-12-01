import { createClient } from '@supabase/supabase-js';
import { storageOptions } from '../config.js';
import { logger } from '../logger.js';

const { url, key } = storageOptions();
const sb = createClient(url, key);
const { data, error } = await sb.from('veiculos_eletricos').select('modelo, combustivel').order('modelo');
if (error) {
  logger.error({ code: error.code }, 'Falha ao consultar veículos');
  process.exitCode = 1;
} else {
  data.forEach(({ modelo, combustivel }) => logger.info({ modelo, combustivel }, 'Veículo'));
}
