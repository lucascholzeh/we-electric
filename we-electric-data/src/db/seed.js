import { pool } from './pool.js';
import { logger } from '../logger.js';

function slugify(text) {
  return text
    .toString()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function upsertBrand(client, nome, slug) {
  const { rows } = await client.query(
    `INSERT INTO brands (nome, slug)
     VALUES ($1, $2)
     ON CONFLICT (nome) DO UPDATE SET nome = EXCLUDED.nome
     RETURNING id`,
    [nome, slug],
  );
  return rows[0].id;
}

async function insertCar(client, brandId, record) {
  const carRes = await client.query(
    `INSERT INTO cars (brand_id, modelo, ano, combustivel, imagem_url, descricao)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id`,
    [
      brandId,
      record.modelo,
      record.ano,
      record.combustivel,
      record.imagem_url ?? null,
      record.descricao ?? null,
    ],
  );
  const carId = carRes.rows[0].id;

  await client.query(
    `INSERT INTO car_specs (
      car_id, consumo_cidade, consumo_estrada, consumo_eletrico,
      autonomia_km,
      potencia_eletrica_cv, potencia_combustao_cv, potencia_combinada_cv,
      porta_malas_l, preco_base,
      capacidade_tanque_l, capacidade_bateria_kwh, tempo_0_100,
      velocidade_maxima_kmh, numero_lugares, classificacao_inmetro,
      fonte_dados, confiabilidade
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18
    )`,
    [
      carId,
      record.consumo_cidade ?? null,
      record.consumo_estrada ?? null,
      record.consumo_eletrico ?? null,
      record.autonomia_km ?? null,
      record.potencia_eletrica_cv ?? null,
      record.potencia_combustao_cv ?? null,
      record.potencia_combinada_cv ?? null,
      record.porta_malas_l ?? null,
      record.preco_base ?? null,
      record.capacidade_tanque_l ?? null,
      record.capacidade_bateria_kwh ?? null,
      record.tempo_0_100 ?? null,
      record.velocidade_maxima_kmh ?? null,
      record.numero_lugares ?? 5,
      record.classificacao_inmetro ?? null,
      record.fonte_dados ?? 'fichacompleta',
      record.confiabilidade ?? 85,
    ],
  );

  if (record.preco_base != null) {
    await client.query(
      `INSERT INTO price_history (car_id, preco) VALUES ($1, $2)`,
      [carId, record.preco_base],
    );
  }

  if (record.version_url) {
    await client.query(
      `INSERT INTO scraping_metadata (car_id, fonte, url, status)
       VALUES ($1, $2, $3, 'ok')`,
      [carId, record.fonte_dados ?? 'fichacompleta', record.version_url],
    );
  }

  return carId;
}

/**
 * Upsert por marca: remove os registros existentes da marca e reinserece.
 * Marcas não informadas ficam intocadas no banco.
 */
export async function seedRecords(records, brandName) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const brandSlug = slugify(brandName);
    const brandId = await upsertBrand(client, brandName, brandSlug);

    // Remove apenas os registros da marca atual (cascade apaga car_specs, price_history, scraping_metadata)
    await client.query('DELETE FROM cars WHERE brand_id = $1', [brandId]);

    // Deduplica por (modelo, ano) mantendo o último registro de cada par
    const seen = new Map();
    for (const r of records) seen.set(`${r.modelo}|${r.ano}`, r);
    const unique = [...seen.values()];

    let inserted = 0;
    for (const record of unique) {
      await insertCar(client, brandId, record);
      inserted++;
    }

    await client.query('COMMIT');
    logger.info({ brandName, inserted }, 'Seed concluído');
    return inserted;
  } catch (err) {
    await client.query('ROLLBACK');
    logger.error({ err }, 'Seed falhou — rollback executado');
    throw err;
  } finally {
    client.release();
  }
}
