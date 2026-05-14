import { pool } from '../db/pool.js';
import { loadInmetroData } from '../inmetro/xlsxLoader.js';
import { loadAliases } from '../inmetro/aliasesLoader.js';
import { MOTIVOS, writeUnmatchedReport } from '../inmetro/unmatchedReport.js';
import { resolveAlias } from '../merge.js';
import { logger } from '../logger.js';

async function main() {
  const brandName = process.argv[2];
  const yearArg = process.argv[3] ? parseInt(process.argv[3], 10) : null;
  if (!brandName) {
    console.error('Uso: node src/scripts/applyInmetro.js <MARCA> [ANO]');
    console.error('Ex.:  node src/scripts/applyInmetro.js BYD            (roda todos os anos com planilha)');
    console.error('Ex.:  node src/scripts/applyInmetro.js BYD 2025       (roda só 2025)');
    process.exit(1);
  }

  const [aliases, inmetro] = await Promise.all([loadAliases(brandName), loadInmetroData(brandName)]);

  if (inmetro.byYear.size === 0) {
    logger.error('Nenhuma planilha InMetro carregada — abortando');
    await pool.end();
    process.exit(2);
  }

  const anosAlvo = yearArg
    ? (inmetro.byYear.has(yearArg) ? [yearArg] : [])
    : inmetro.years;

  if (anosAlvo.length === 0) {
    logger.error({ yearArg, disponiveis: inmetro.years }, 'Ano solicitado não tem planilha — abortando');
    await pool.end();
    process.exit(2);
  }

  let totalUpdated = 0;
  let totalCombustivelAjustado = 0;
  const unmatchedItems = [];

  for (const ano of anosAlvo) {
    const yearMap = inmetro.byYear.get(ano);

    const { rows: cars } = await pool.query(
      `SELECT c.id, c.modelo, c.combustivel
         FROM cars c
         JOIN brands b ON b.id = c.brand_id
        WHERE UPPER(b.nome) = $1
          AND c.ano = $2`,
      [brandName.toUpperCase(), ano],
    );

    logger.info(
      { brandName, ano, candidatos: cars.length, inmetroCount: yearMap.size },
      'Aplicando InMetro nos carros do banco',
    );

    for (const car of cars) {
      const aliasEntry = aliases[car.modelo];
      if (!aliasEntry) {
        unmatchedItems.push({ modelo: car.modelo, ano, motivo: MOTIVOS.SEM_ALIAS });
        continue;
      }

      const { alias, herdadoDe } = resolveAlias(aliasEntry, ano);
      if (!alias) {
        unmatchedItems.push({ modelo: car.modelo, ano, motivo: MOTIVOS.ALIAS_SEM_ENTRADA_PARA_ANO });
        continue;
      }

      const key = `${String(alias.modelo).toUpperCase().trim()}||${String(alias.versao ?? '').toUpperCase().trim()}`;
      const data = yearMap.get(key);
      if (!data) {
        unmatchedItems.push({
          modelo: car.modelo,
          ano,
          alias,
          key,
          motivo: MOTIVOS.VERSAO_NAO_ENCONTRADA_NO_XLSX,
          ...(herdadoDe ? { herdadoDe } : {}),
        });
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
      totalUpdated++;

      if (herdadoDe) {
        unmatchedItems.push({
          modelo: car.modelo,
          ano,
          alias,
          key,
          motivo: MOTIVOS.HERDADO_DE_ANO_ANTERIOR,
          herdadoDe,
        });
        logger.warn(
          { modelo: car.modelo, ano, herdadoDe },
          'Alias herdado de ano anterior — confirmar manualmente se a versão INMETRO se manteve',
        );
      }

      if (data.combustivel && data.combustivel !== car.combustivel) {
        await pool.query(`UPDATE cars SET combustivel = $1 WHERE id = $2`, [data.combustivel, car.id]);
        logger.info(
          { modelo: car.modelo, ano, de: car.combustivel, para: data.combustivel },
          'Combustível reclassificado pelo INMETRO',
        );
        totalCombustivelAjustado++;
      }
    }
  }

  const summary = {};
  for (const it of unmatchedItems) summary[it.motivo] = (summary[it.motivo] ?? 0) + 1;

  logger.info(
    {
      anos: anosAlvo,
      updated: totalUpdated,
      combustivelAjustado: totalCombustivelAjustado,
      unmatched: unmatchedItems.length,
      porMotivo: summary,
    },
    'Aplicação concluída',
  );

  await writeUnmatchedReport({ brand: brandName, items: unmatchedItems, origem: 'applyInmetro' });

  await pool.end();
}

main().catch(async (err) => {
  logger.error({ err: err.message, stack: err.stack }, 'applyInmetro falhou');
  await pool.end().catch(() => {});
  process.exit(1);
});
