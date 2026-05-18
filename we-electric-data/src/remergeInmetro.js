/**
 * Re-aplica o merge InMetro sobre registros já existentes no banco,
 * sem fazer nenhuma requisição ao Firecrawl.
 *
 * Uso:
 *   BRAND_NAME=mercedes-benz node src/remergeInmetro.js
 */

import 'dotenv/config';
import { pool } from './db/pool.js';
import { loadInmetroData } from './inmetro/xlsxLoader.js';
import { loadAliases } from './inmetro/aliasesLoader.js';
import { mergeWithInmetro } from './merge.js';
import { writeUnmatchedReport } from './inmetro/unmatchedReport.js';
import { logger } from './logger.js';

const brandSlug = (process.env.BRAND_NAME || '').trim().toLowerCase();
if (!brandSlug) {
  console.error('Defina BRAND_NAME — ex.: BRAND_NAME=mercedes-benz node src/remergeInmetro.js');
  process.exit(1);
}

// Normaliza para o formato usado no banco ("MERCEDES-BENZ")
const brandName = brandSlug.toUpperCase().replace(/-/g, '-');

async function main() {
  logger.info({ brandName }, 'Remerge InMetro iniciando');

  // 1. Busca registros existentes no banco para a marca
  const { rows } = await pool.query(
    `SELECT c.id, c.modelo, c.ano, c.combustivel,
            cs.consumo_cidade, cs.consumo_estrada,
            cs.consumo_cidade_eletrico, cs.consumo_estrada_eletrico,
            cs.classificacao_inmetro
     FROM cars c
     JOIN brands b ON b.id = c.brand_id
     LEFT JOIN car_specs cs ON cs.car_id = c.id
     WHERE UPPER(b.nome) = $1
     ORDER BY c.modelo, c.ano`,
    [brandName],
  );

  if (rows.length === 0) {
    logger.error({ brandName }, 'Nenhum registro encontrado no banco para essa marca');
    process.exit(2);
  }

  logger.info({ count: rows.length }, 'Registros carregados do banco');

  // 2. Carrega aliases e planilhas InMetro
  const [aliases, inmetro] = await Promise.all([loadAliases(brandName), loadInmetroData(brandName)]);
  logger.info(
    { aliasCount: Object.keys(aliases).length, anos: inmetro.years },
    'Aliases e InMetro carregados',
  );

  // 3. Aplica merge (mesma lógica do pipeline principal)
  const { merged, matched, unmatched } = mergeWithInmetro(rows, aliases, inmetro.byYear);

  // 4. Atualiza só os campos InMetro no banco (sem tocar em dados do scraper)
  const client = await pool.connect();
  let updated = 0;
  try {
    await client.query('BEGIN');
    for (const r of merged) {
      await client.query(
        `UPDATE car_specs SET
           consumo_cidade           = $1,
           consumo_estrada          = $2,
           consumo_cidade_eletrico  = $3,
           consumo_estrada_eletrico = $4,
           classificacao_inmetro    = $5
         WHERE car_id = $6`,
        [
          r.consumo_cidade ?? null,
          r.consumo_estrada ?? null,
          r.consumo_cidade_eletrico ?? null,
          r.consumo_estrada_eletrico ?? null,
          r.classificacao_inmetro ?? null,
          r.id,
        ],
      );
      updated++;
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    logger.error({ err }, 'Update falhou — rollback executado');
    throw err;
  } finally {
    client.release();
  }

  logger.info({ updated, matched, semInmetro: unmatched.length }, 'Remerge concluído');

  await writeUnmatchedReport({ brand: brandName, items: unmatched, origem: 'remerge' });

  await pool.end();
}

main().catch(async (err) => {
  logger.error({ err: err.message, stack: err.stack }, 'Remerge falhou');
  await pool.end().catch(() => {});
  process.exit(1);
});
