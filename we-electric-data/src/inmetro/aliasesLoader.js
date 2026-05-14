import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { logger } from '../logger.js';

const ALIASES_DIR = fileURLToPath(new URL('./aliases/', import.meta.url));

/**
 * Carrega aliases InMetro de `inmetro/aliases/{marca}.json`.
 *
 * - Com `brandName`: lê só o arquivo da marca (ex.: brandName="BYD" → byd.json).
 *   Se não existir, retorna {} e loga warning (pipeline segue, todos os modelos
 *   da marca virão como unmatched).
 * - Sem `brandName`: mescla TODOS os arquivos da pasta. Útil para diagnósticos
 *   ou se algum dia precisarmos rodar multi-marca em um único pipeline.
 *
 * Chaves começando com `_` (ex.: `_doc`) são ignoradas.
 */
export async function loadAliases(brandName) {
  if (brandName) {
    const slug = String(brandName).toLowerCase().trim();
    const path = join(ALIASES_DIR, `${slug}.json`);
    try {
      const raw = await readFile(path, 'utf8');
      return stripDocKeys(JSON.parse(raw));
    } catch (err) {
      if (err.code === 'ENOENT') {
        logger.warn({ brandName, path }, 'Arquivo de aliases da marca não existe — seguindo sem aliases');
        return {};
      }
      throw err;
    }
  }

  const entries = await readdir(ALIASES_DIR);
  const jsonFiles = entries.filter((n) => n.endsWith('.json'));
  const merged = {};
  for (const file of jsonFiles) {
    const raw = await readFile(join(ALIASES_DIR, file), 'utf8');
    Object.assign(merged, stripDocKeys(JSON.parse(raw)));
  }
  return merged;
}

function stripDocKeys(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k.startsWith('_')) continue;
    out[k] = v;
  }
  return out;
}
