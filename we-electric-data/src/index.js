import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { logger } from './logger.js';
import { listModelUrls } from './byd/catalog.js';
import { extractFichaTecnicaLinks } from './byd/modelPage.js';
import { parseFichaTecnicaPdf } from './byd/pdfParser.js';
import { loadInmetroData } from './inmetro/xlsxLoader.js';
import { mergeWithInmetro } from './merge.js';
import { seedRecords } from './db/seed.js';
import { pool } from './db/pool.js';

const ALIASES_PATH = fileURLToPath(new URL('./inmetro/aliases.json', import.meta.url));

async function loadAliases() {
  const raw = await readFile(ALIASES_PATH, 'utf8');
  const obj = JSON.parse(raw);
  const filtered = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k.startsWith('_')) continue; // chaves de documentação
    filtered[k] = v;
  }
  return filtered;
}

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  logger.info('Pipeline BYD + InMetro iniciando');

  const [aliases, inmetroByName] = await Promise.all([loadAliases(), loadInmetroData()]);
  logger.info({ aliasCount: Object.keys(aliases).length, inmetroCount: inmetroByName.size }, 'InMetro carregado');

  const modelUrls = await listModelUrls();
  if (modelUrls.length === 0) {
    logger.error('Nenhum modelo encontrado no catálogo da BYD — abortando');
    process.exit(2);
  }

  const records = [];
  for (const modelUrl of modelUrls) {
    try {
      const links = await extractFichaTecnicaLinks(modelUrl);
      for (const { variantLabel, pdfUrl } of links) {
        const record = await parseFichaTecnicaPdf(pdfUrl, variantLabel);
        if (record) records.push(record);
        await sleep(500); // gentileza com a API
      }
    } catch (err) {
      logger.error({ modelUrl, err: err.message }, 'Falha processando modelo — seguindo para o próximo');
    }
    await sleep(500);
  }

  if (records.length === 0) {
    logger.error('Nenhum registro extraído — não vou tocar no banco');
    process.exit(3);
  }

  const { merged, matched, unmatched } = mergeWithInmetro(records, aliases, inmetroByName);

  const inserted = await seedRecords(merged);

  logger.info(
    {
      inserted,
      matchedComInmetro: matched,
      semInmetro: unmatched.length,
      faltandoAlias: unmatched.filter((u) => u.motivo === 'sem alias em aliases.json').map((u) => u.modelo),
    },
    'Pipeline concluído',
  );

  await pool.end();
}

main().catch(async (err) => {
  logger.error({ err: err.message, stack: err.stack }, 'Pipeline falhou');
  await pool.end().catch(() => {});
  process.exit(1);
});
