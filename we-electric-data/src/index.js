import { logger } from './logger.js';
import { config } from './config.js';
import { listModelUrls } from './fichacompleta/brandPage.js';
import { listVersionUrls, isEletrificado } from './fichacompleta/modelPage.js';
import { parseVersion } from './fichacompleta/versionParser.js';
import { loadInmetroData } from './inmetro/xlsxLoader.js';
import { loadAliases } from './inmetro/aliasesLoader.js';
import { MOTIVOS, writeUnmatchedReport } from './inmetro/unmatchedReport.js';
import { mergeWithInmetro } from './merge.js';
import { seedRecords } from './db/seed.js';
import { pool } from './db/pool.js';
import { autoGenerateAliases } from './inmetro/autoAliasGenerator.js';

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

// Extrai o nome da marca a partir de uma URL de versão
// (ex.: ".../carros/volvo/ex30-cross-country-2026" → "VOLVO")
function brandNameFromVersionUrl(url) {
  const m = url.match(/\/carros\/([^/]+)\/[^/]+\/?$/);
  if (!m) return 'Desconhecida';
  return m[1].toUpperCase();
}

async function main() {
  const brandUrl = config.BRAND_URL;
  const brandName = config.VERSION_URLS.length > 0 && !brandUrl
    ? brandNameFromVersionUrl(config.VERSION_URLS[0])
    : brandNameFromUrl(brandUrl);

  if (!brandUrl && config.VERSION_URLS.length === 0) {
    logger.error('Defina BRAND_URL ou VERSION_URLS — abortando');
    process.exit(1);
  }

  logger.info({ brandUrl: brandUrl || '(VERSION_URLS mode)', brandName }, 'Pipeline fichacompleta iniciando');

  const [aliases, inmetro] = await Promise.all([loadAliases(brandName), loadInmetroData(brandName)]);
  const inmetroBreakdown = Object.fromEntries(
    [...inmetro.byYear.entries()].map(([y, m]) => [y, m.size]),
  );
  logger.info(
    { aliasCount: Object.keys(aliases).length, anos: inmetro.years, registrosPorAno: inmetroBreakdown },
    'InMetro carregado',
  );

  const records = [];

  if (config.VERSION_URLS.length > 0) {
    // Modo direto: VERSION_URLS aponta para URLs de versão específicas,
    // pulando o scrape da página de marca e de modelo.
    logger.info({ urls: config.VERSION_URLS }, 'Modo VERSION_URLS: processando versões diretamente');
    for (const versionUrl of config.VERSION_URLS) {
      // Remove o ano final do nome derivado da URL (ex30-cross-country-2026 → "Ex30 Cross Country")
      const modelName = (modelNameFromUrl(versionUrl) || brandName).replace(/\s+\d{4}$/, '');
      try {
        const record = await parseVersion(versionUrl, modelName, brandName);
        if (record) records.push(record);
      } catch (err) {
        logger.error({ versionUrl, err: err.message }, 'Falha ao parsear versão — seguindo');
      }
      await sleep(500);
    }
  } else {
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

      if (config.YEAR_FILTER.length > 0) {
        const before = versions.length;
        versions = versions.filter((v) => v.ano != null && config.YEAR_FILTER.includes(v.ano));
        logger.info({ filter: config.YEAR_FILTER, antes: before, depois: versions.length }, 'Filtro de ano aplicado');
      }

      if (config.ONLY_ELECTRIFIED) {
        const before = versions.length;
        versions = versions.filter((v) => isEletrificado(v.fuelLabel));
        logger.info(
          { antes: before, depois: versions.length },
          'Filtro ONLY_ELECTRIFIED aplicado (apenas eletricidade / híbridos)',
        );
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
  }

  if (records.length === 0) {
    logger.error('Nenhum registro extraído — não vou tocar no banco');
    process.exit(3);
  }

  await autoGenerateAliases(records, inmetro.byYear, brandName);
  const aliases2 = await loadAliases(brandName);

  const { merged, matched, unmatched } = mergeWithInmetro(records, aliases2, inmetro.byYear);

  const inserted = await seedRecords(merged, brandName);

  logger.info(
    {
      inserted,
      matchedComInmetro: matched,
      semInmetro: unmatched.length,
      faltandoAlias: unmatched
        .filter((u) => u.motivo === MOTIVOS.SEM_ALIAS)
        .map((u) => u.modelo),
    },
    'Pipeline concluído',
  );

  await writeUnmatchedReport({ brand: brandName, items: unmatched, origem: 'pipeline' });

  await pool.end();
}

main().catch(async (err) => {
  logger.error({ err: err.message, stack: err.stack }, 'Pipeline falhou');
  await pool.end().catch(() => {});
  process.exit(1);
});
