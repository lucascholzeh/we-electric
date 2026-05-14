import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { logger } from './logger.js';
import { config } from './config.js';
import { listModelUrls } from './fichacompleta/brandPage.js';
import { listVersionUrls } from './fichacompleta/modelPage.js';
import { parseVersion } from './fichacompleta/versionParser.js';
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
    if (k.startsWith('_')) continue;
    filtered[k] = v;
  }
  return filtered;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

// Extrai o nome da marca a partir da URL (ex.: ".../carros/byd/" → "BYD")
function brandNameFromUrl(url) {
  const m = url.match(/\/carros\/([^/]+)\/?$/);
  if (!m) return 'Desconhecida';
  return m[1].toUpperCase();
}

// Extrai o nome do modelo a partir da URL do modelo (ex.: ".../carros/byd/dolphin-mini/" → "Dolphin Mini")
function modelNameFromUrl(url) {
  const m = url.match(/\/carros\/[^/]+\/([^/]+)\/?$/);
  if (!m) return '';
  return m[1]
    .replace(/-/g, ' ')
    .split(' ')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

async function main() {
  const brandUrl = config.BRAND_URL;
  const brandName = brandNameFromUrl(brandUrl);

  logger.info({ brandUrl, brandName }, 'Pipeline fichacompleta iniciando');

  const [aliases, inmetro] = await Promise.all([loadAliases(), loadInmetroData(brandName)]);
  const inmetroBreakdown = Object.fromEntries(
    [...inmetro.byYear.entries()].map(([y, m]) => [y, m.size]),
  );
  logger.info(
    { aliasCount: Object.keys(aliases).length, anos: inmetro.years, registrosPorAno: inmetroBreakdown },
    'InMetro carregado',
  );

  let models = await listModelUrls(brandUrl);
  if (models.length === 0) {
    logger.error('Nenhum modelo encontrado — abortando');
    process.exit(2);
  }

  if (config.MODEL_FILTER.length > 0) {
    models = models.filter((m) =>
      config.MODEL_FILTER.some((f) => m.name.toLowerCase().includes(f) || m.url.toLowerCase().includes(f)),
    );
    logger.info({ filter: config.MODEL_FILTER, count: models.length }, 'Filtro de modelos aplicado');
    if (models.length === 0) {
      logger.error('Nenhum modelo corresponde ao MODEL_FILTER — abortando');
      process.exit(2);
    }
  }

  const records = [];

  for (const model of models) {
    const modelName = modelNameFromUrl(model.url) || model.name;
    logger.info({ modelName, url: model.url }, 'Processando modelo');

    let versions;
    try {
      versions = await listVersionUrls(model.url);
    } catch (err) {
      logger.error({ modelUrl: model.url, err: err.message }, 'Falha ao listar versões — seguindo');
      await sleep(500);
      continue;
    }

    for (const version of versions) {
      try {
        // Se o label traz uma grade (ex.: "GS", "GL"), compõe o nome do modelo
        // como "Dolphin Mini GS" para bater na chave correta do aliases.json
        const versionModelName = version.grade ? `${modelName} ${version.grade}` : modelName;
        const record = await parseVersion(version.url, versionModelName, brandName);
        if (record) records.push(record);
      } catch (err) {
        logger.error({ versionUrl: version.url, err: err.message }, 'Falha ao parsear versão — seguindo');
      }
      await sleep(500);
    }

    await sleep(500);
  }

  if (records.length === 0) {
    logger.error('Nenhum registro extraído — não vou tocar no banco');
    process.exit(3);
  }

  const { merged, matched, unmatched } = mergeWithInmetro(records, aliases, inmetro.byYear);

  const inserted = await seedRecords(merged, brandName);

  logger.info(
    {
      inserted,
      matchedComInmetro: matched,
      semInmetro: unmatched.length,
      faltandoAlias: unmatched
        .filter((u) => u.motivo === 'sem alias em aliases.json')
        .map((u) => u.modelo),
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
