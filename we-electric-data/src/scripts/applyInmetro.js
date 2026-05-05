import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { pool } from '../db/pool.js';
import { loadInmetroData } from '../inmetro/xlsxLoader.js';
import { logger } from '../logger.js';

const ALIASES_PATH = fileURLToPath(new URL('../inmetro/aliases.json', import.meta.url));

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

async function main() {
  const brandName = process.argv[2];
  const yearArg = process.argv[3] ? parseInt(process.argv[3], 10) : null;
  if (!brandName) {
    console.error('Uso: node src/scripts/applyInmetro.js <MARCA> [ANO]');
    console.error('Ex.:  node src/scripts/applyInmetro.js BYD');
    console.error('Ex.:  node src/scripts/applyInmetro.js BYD 2025');
    process.exit(1);
  }

  const [aliases, inmetro] = await Promise.all([loadAliases(), loadInmetroData(brandName, yearArg)]);

  if (!inmetro.year) {
    logger.error('Não foi possível determinar o ano da planilha InMetro — abortando');
    await pool.end();
    process.exit(2);
  }

  const { rows: cars } = await pool.query(
    `SELECT c.id, c.modelo, c.combustivel
       FROM cars c
       JOIN brands b ON b.id = c.brand_id
      WHERE UPPER(b.nome) = $1
        AND c.ano = $2`,
    [brandName.toUpperCase(), inmetro.year],
  );

  logger.info(
    { brandName, year: inmetro.year, candidatos: cars.length, aliasCount: Object.keys(aliases).length, inmetroCount: inmetro.byKey.size },
    'Aplicando InMetro nos carros do banco',
  );

  let updated = 0;
  let combustivelAjustado = 0;
  const semAlias = [];
  const semMatch = [];

  for (const car of cars) {
    const alias = aliases[car.modelo];
    if (!alias) {
      semAlias.push(car.modelo);
      continue;
    }

    const key = `${alias.modelo.toUpperCase().trim()}||${(alias.versao ?? '').toUpperCase().trim()}`;
    const data = inmetro.byKey.get(key);
    if (!data) {
      semMatch.push({ modelo: car.modelo, key });
      continue;
    }

    await pool.query(
      `UPDATE car_specs
          SET consumo_cidade           = $2,
              consumo_estrada          = $3,
              consumo_cidade_eletrico  = $4,
              consumo_estrada_eletrico = $5,
              classificacao_inmetro    = $6
        WHERE car_id = $1`,
      [
        car.id,
        data.consumo_cidade,
        data.consumo_estrada,
        data.consumo_cidade_eletrico,
        data.consumo_estrada_eletrico,
        data.classificacao_inmetro,
      ],
    );
    updated++;

    // Reclassifica combustível baseado nos dados do INMETRO (autoridade mais
    // confiável que a heurística do scraper).
    if (data.combustivel && data.combustivel !== car.combustivel) {
      await pool.query(`UPDATE cars SET combustivel = $1 WHERE id = $2`, [data.combustivel, car.id]);
      logger.info(
        { modelo: car.modelo, de: car.combustivel, para: data.combustivel },
        'Combustível reclassificado pelo INMETRO',
      );
      combustivelAjustado++;
    }
  }

  logger.info(
    { updated, combustivelAjustado, semAlias: semAlias.length, semMatch: semMatch.length },
    'Aplicação concluída',
  );
  if (semAlias.length) logger.warn({ semAlias }, 'Modelos sem alias em aliases.json');
  if (semMatch.length) logger.warn({ semMatch }, 'Aliases que não bateram com a planilha');

  await pool.end();
}

main().catch(async (err) => {
  logger.error({ err: err.message, stack: err.stack }, 'applyInmetro falhou');
  await pool.end().catch(() => {});
  process.exit(1);
});
