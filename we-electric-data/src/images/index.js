import fs from 'fs';
import { pool } from '../db/pool.js';
import { logger } from '../logger.js';
import { getCarsWithoutImages, updateImageUrl } from './db.js';
import { searchWikimedia, pickBestCandidate, resolveImageUrl, checkLicense } from './wikimedia.js';
import { downloadImage, getTempPath, cleanup } from './downloader.js';
import { removeBg } from './bgRemoval.js';
import { buildFileName, uploadImage, ensureBucketExists } from './storage.js';
import { config } from './config.js';

const RATE_LIMIT_MS = 350;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseArgs() {
  const args = process.argv.slice(2);
  const flags = {
    dryRun: false,
    skipBgRemoval: config.SKIP_BG_REMOVAL,
    brand: null,
    modelo: null,
    ano: null,
    combustivel: null,
    limit: null,
  };

  for (const arg of args) {
    if (arg === '--dry-run') { flags.dryRun = true; continue; }
    if (arg === '--skip-bg-removal') { flags.skipBgRemoval = true; continue; }
    const [key, val] = arg.replace(/^--/, '').split('=');
    if (key === 'brand') flags.brand = val;
    else if (key === 'modelo') flags.modelo = val;
    else if (key === 'ano') flags.ano = parseInt(val, 10);
    else if (key === 'combustivel') flags.combustivel = val;
    else if (key === 'limit') flags.limit = parseInt(val, 10);
  }
  return flags;
}

function slugify(text) {
  return text
    .toString()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function processCar(car, flags) {
  const slug = `${slugify(car.brand)}-${slugify(car.modelo)}-${car.ano}`;
  const tempPath = getTempPath(slug);

  try {
    await sleep(RATE_LIMIT_MS);

    const { query, results } = await searchWikimedia(car.brand, car.modelo, car.ano, car.combustivel);
    logger.info({ query, count: results.length }, 'Wikimedia search');

    const candidate = pickBestCandidate(results);
    if (!candidate) {
      const titles = results.map((r) => r.title);
      logger.warn({ brand: car.brand, modelo: car.modelo, ano: car.ano, query, titles }, 'Nenhum candidato válido encontrado no Wikimedia');
      return 'skipped';
    }

    const resolved = await resolveImageUrl(candidate.title);
    if (!resolved) {
      logger.warn({ title: candidate.title }, 'Não foi possível resolver URL da imagem');
      return 'skipped';
    }

    if (!checkLicense(resolved.license)) {
      logger.warn({ title: candidate.title, license: resolved.license }, 'Licença incompatível — pulando');
      return 'skipped';
    }

    logger.info({ brand: car.brand, modelo: car.modelo, ano: car.ano, license: resolved.license, file: candidate.title }, 'Imagem selecionada');

    await downloadImage(resolved.url, tempPath);
    const inputBuffer = await fs.promises.readFile(tempPath);
    const pngBuffer = await removeBg(inputBuffer, flags.skipBgRemoval);
    const fileName = buildFileName(car.brand, car.modelo, car.ano);

    if (flags.dryRun) {
      logger.info({ fileName }, '[DRY RUN] would upload to storage and update DB');
      return 'dry-run';
    }

    const publicUrl = await uploadImage(pngBuffer, fileName);
    await updateImageUrl(pool, car.id, publicUrl);
    logger.info({ brand: car.brand, modelo: car.modelo, ano: car.ano, publicUrl }, 'Imagem salva');
    return 'ok';
  } finally {
    await cleanup(tempPath);
  }
}

async function main() {
  const flags = parseArgs();

  logger.info({ flags }, 'Iniciando pipeline de imagens (Wikimedia)');

  if (!flags.dryRun) {
    await ensureBucketExists();
  }

  const filters = {
    brand: flags.brand,
    modelo: flags.modelo,
    ano: flags.ano,
    combustivel: flags.combustivel,
  };

  let cars = await getCarsWithoutImages(pool, filters);

  if (flags.limit) {
    cars = cars.slice(0, flags.limit);
  }

  logger.info(`${cars.length} veículos sem imagem para processar`);

  const stats = { ok: 0, skipped: 0, failed: 0, dryRun: 0 };

  for (const car of cars) {
    try {
      const result = await processCar(car, flags);
      if (result === 'ok') stats.ok++;
      else if (result === 'dry-run') stats.dryRun++;
      else stats.skipped++;
    } catch (err) {
      logger.error({ err, brand: car.brand, modelo: car.modelo, ano: car.ano }, 'Falha ao processar veículo');
      stats.failed++;
    }
  }

  logger.info(stats, 'Pipeline concluído');
  await pool.end();
}

main().catch((err) => {
  logger.error({ err }, 'Erro fatal no pipeline de imagens');
  process.exit(1);
});
