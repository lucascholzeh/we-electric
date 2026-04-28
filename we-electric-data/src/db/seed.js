import { pool } from './pool.js';
import { logger } from '../logger.js';

async function ensureBrand(client, nome, slug) {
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
      autonomia_km, potencia_cv, porta_malas_l, preco_base,
      capacidade_tanque_l, capacidade_bateria_kwh, tempo_0_100,
      velocidade_maxima_kmh, numero_lugares, classificacao_inmetro,
      fonte_dados, confiabilidade
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16
    )`,
    [
      carId,
      record.consumo_cidade ?? null,
      record.consumo_estrada ?? null,
      record.consumo_eletrico ?? null,
      record.autonomia_km ?? null,
      record.potencia_cv ?? null,
      record.porta_malas_l ?? null,
      record.preco_base ?? null,
      record.capacidade_tanque_l ?? null,
      record.capacidade_bateria_kwh ?? null,
      record.tempo_0_100 ?? null,
      record.velocidade_maxima_kmh ?? null,
      record.numero_lugares ?? 5,
      record.classificacao_inmetro ?? null,
      record.fonte_dados ?? 'byd-firecrawl',
      record.confiabilidade ?? 80,
    ],
  );

  if (record.preco_base != null) {
    await client.query(
      `INSERT INTO price_history (car_id, preco) VALUES ($1, $2)`,
      [carId, record.preco_base],
    );
  }

  if (record.pdf_url) {
    await client.query(
      `INSERT INTO scraping_metadata (car_id, fonte, url, status)
       VALUES ($1, $2, $3, 'ok')`,
      [carId, record.fonte_dados ?? 'byd-firecrawl', record.pdf_url],
    );
  }

  return carId;
}

export async function seedRecords(records) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('TRUNCATE cars, car_specs, price_history, scraping_metadata RESTART IDENTITY CASCADE');

    const brandsCache = new Map();
    let inserted = 0;

    for (const record of records) {
      const cacheKey = record.marca.toLowerCase();
      if (!brandsCache.has(cacheKey)) {
        const brandId = await ensureBrand(client, record.marca, slugify(record.marca));
        brandsCache.set(cacheKey, brandId);
      }
      const brandId = brandsCache.get(cacheKey);
      await insertCar(client, brandId, record);
      inserted++;
    }

    await client.query('COMMIT');
    logger.info({ inserted }, 'Seed concluído');
    return inserted;
  } catch (err) {
    await client.query('ROLLBACK');
    logger.error({ err }, 'Seed falhou — rollback executado');
    throw err;
  } finally {
    client.release();
  }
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
