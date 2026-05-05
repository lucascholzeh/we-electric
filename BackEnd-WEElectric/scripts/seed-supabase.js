/**
 * Seed direto no Supabase com os dados exportados do banco local Docker.
 * Execute uma única vez: node scripts/seed-supabase.js
 */

import 'dotenv/config'
import pg from 'pg'

const { Pool } = pg

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
})

const brands = [
  { id: 1, nome: 'BYD', slug: 'byd' },
]

const cars = [
  { id: 1,  brand_id: 1, modelo: 'Atto 8',         ano: 2026, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 2,  brand_id: 1, modelo: 'D1 EV',           ano: 2023, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 3,  brand_id: 1, modelo: 'Dolphin',         ano: 2024, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 4,  brand_id: 1, modelo: 'Dolphin EV',      ano: 2024, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 5,  brand_id: 1, modelo: 'Dolphin EV',      ano: 2025, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 6,  brand_id: 1, modelo: 'Dolphin',         ano: 2025, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 7,  brand_id: 1, modelo: 'Dolphin GS',      ano: 2026, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 8,  brand_id: 1, modelo: 'Dolphin',         ano: 2026, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 9,  brand_id: 1, modelo: 'Dolphin Mini EV', ano: 2024, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 10, brand_id: 1, modelo: 'Dolphin Mini EV', ano: 2025, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 11, brand_id: 1, modelo: 'Dolphin Mini GS', ano: 2025, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 12, brand_id: 1, modelo: 'Dolphin Mini GL', ano: 2026, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 13, brand_id: 1, modelo: 'Dolphin Mini GS', ano: 2026, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 14, brand_id: 1, modelo: 'Et3 BEV',         ano: 2022, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 15, brand_id: 1, modelo: 'Et3 BEV',         ano: 2023, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 16, brand_id: 1, modelo: 'Han EV',          ano: 2022, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 17, brand_id: 1, modelo: 'Han EV',          ano: 2023, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 18, brand_id: 1, modelo: 'Han EV',          ano: 2024, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 19, brand_id: 1, modelo: 'Han EV',          ano: 2025, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 20, brand_id: 1, modelo: 'King',            ano: 2025, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 21, brand_id: 1, modelo: 'King',            ano: 2026, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 22, brand_id: 1, modelo: 'Seagull EV',      ano: 2024, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 23, brand_id: 1, modelo: 'Seal EV',         ano: 2024, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 24, brand_id: 1, modelo: 'Seal EV',         ano: 2025, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 25, brand_id: 1, modelo: 'Sealion 7 EV',    ano: 2026, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 26, brand_id: 1, modelo: 'Shark',           ano: 2025, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 27, brand_id: 1, modelo: 'Shark',           ano: 2026, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 28, brand_id: 1, modelo: 'Song Plus',       ano: 2023, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 29, brand_id: 1, modelo: 'Song Plus',       ano: 2024, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 30, brand_id: 1, modelo: 'Song Plus',       ano: 2025, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 31, brand_id: 1, modelo: 'Song Plus',       ano: 2026, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 32, brand_id: 1, modelo: 'Song Pro',        ano: 2025, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 33, brand_id: 1, modelo: 'Song Pro',        ano: 2026, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 34, brand_id: 1, modelo: 'Tan EV',          ano: 2022, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 35, brand_id: 1, modelo: 'Tan EV',          ano: 2023, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 36, brand_id: 1, modelo: 'Tan EV',          ano: 2025, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 37, brand_id: 1, modelo: 'U9',              ano: 2025, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 38, brand_id: 1, modelo: 'Yuan Plus EV',    ano: 2023, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 39, brand_id: 1, modelo: 'Yuan Plus EV',    ano: 2024, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 40, brand_id: 1, modelo: 'Yuan Plus EV',    ano: 2025, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 41, brand_id: 1, modelo: 'Yuan Plus GL',    ano: 2026, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 42, brand_id: 1, modelo: 'Yuan Pro EV',     ano: 2025, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
  { id: 43, brand_id: 1, modelo: 'Yuan Pro GS',     ano: 2026, combustivel: 'eletrico', criado_em: '2026-04-30 22:09:09.917299+00' },
]

// Estes carros são todos EVs puros — `consumo_cidade`/`consumo_estrada`
// (que são para o motor a combustão) ficam NULL e o consumo do INMETRO
// (km/kWh) vai em `consumo_cidade_eletrico`/`consumo_estrada_eletrico`.
//
// [car_id, consumo_cidade_eletrico, consumo_estrada_eletrico, autonomia_km,
//  potencia_eletrica_cv, potencia_combustao_cv, potencia_combinada_cv,
//  porta_malas_l, preco_base, capacidade_tanque_l, capacidade_bateria_kwh,
//  tempo_0_100, velocidade_maxima_kmh, numero_lugares, classificacao_inmetro,
//  fonte_dados, confiabilidade]
const specs = [
  [1,  30.10, 27.00, null, 216,  156,  488, null,      null, null,  35.6,  4.9, null,  7, 'A',  'fichacompleta', 85],
  [2,   null,  null,  258, 136,  null, null,  400, 168368, null,  53.0, 14.0, null,  5, null, 'fichacompleta', 85],
  [3,  51.90, 43.50,  309, 204,  null, null,  250, 138942, null,  60.5,  7.0, null,  5, 'A',  'fichacompleta', 85],
  [4,  51.90, 43.50,  291,  95,  null, null,  250, 117769, null,  44.9, 10.9, null,  5, 'A',  'fichacompleta', 85],
  [5,  51.90, 43.50,  291,  95,  null, null,  250, 121205, null,  44.9, 10.9, null,  5, 'A',  'fichacompleta', 85],
  [6,  51.90, 43.50,  330, 204,  null, null,  345, 149372, null,  60.5,  7.0, null,  5, 'A',  'fichacompleta', 85],
  [7,  51.90, 43.50,  291,  95,  null, null,  250, 132798, null,  44.9, 10.9, null,  5, 'A',  'fichacompleta', 85],
  [8,  51.90, 43.50,  330, 204,  null, null,  345, 132798, null,  60.5,  7.0, null,  5, 'A',  'fichacompleta', 85],
  [9,  58.60, 41.90,  280,  75,  null, null,  230,  98784, null,  38.0, 14.9, null,  4, 'A',  'fichacompleta', 85],
  [10, 58.60, 41.90,  280,  75,  null, null,  230, 104914, null,  38.0, 14.9, null,  4, 'A',  'fichacompleta', 85],
  [11, 58.60, 41.90,  280,  75,  null, null,  230, 104914, null,  38.0, 14.9, null,  5, 'A',  'fichacompleta', 85],
  [12, 60.60, 44.40,  224,  75,  null, null,  230, 114689, null,  30.0, 14.9, null,  5, 'A',  'fichacompleta', 85],
  [13, 58.60, 41.90,  280,  75,  null, null,  230, 114689, null,  38.0, 14.9, null,  5, 'A',  'fichacompleta', 85],
  [14, 30.70, 26.30,  300, 109,  null, null, 3300, 162076, null,  44.9, 18.9, null,  3, 'A',  'fichacompleta', 85],
  [15, 30.70, 26.30,  170, 109,  null, null, 3300, 167122, null,  44.9, 18.9, null,  3, 'A',  'fichacompleta', 85],
  [16, 30.80, 28.10,  500, 272,  null,  494,  410, 286945, null,  76.9,  3.9, null,  5, 'A',  'fichacompleta', 85],
  [17, 30.80, 28.10,  349, 272,  null,  517,  410, 300020, null,  85.4,  3.9, null,  5, 'A',  'fichacompleta', 85],
  [18, 30.80, 28.10,  349, 272,  null,  517,  410, 328089, null,  85.4,  3.9, null,  5, 'A',  'fichacompleta', 85],
  [19, 30.80, 28.10,  349, 272,  null,  517,  410, 389451, null,  85.4,  3.9, null,  5, 'A',  'fichacompleta', 85],
  [20, 43.50, 33.10, null, 197,   110,  235,  450, 148719, null,  18.3,  7.3, null,  5, 'A',  'fichacompleta', 85],
  [21, 43.50, 33.10, null, 197,   110,  235,  450, 162226, null,  18.3,  7.3, null,  5, 'A',  'fichacompleta', 85],
  [22, 10.42,  null,  213,  75,  null, null,  121,   null,  null,  30.1, 13.0, null,  5, null, 'fichacompleta', 85],
  [23, 34.90, 30.50,  372, 313,  null,  530,  400, 205823, null,  82.5,  3.8, null,  5, 'A',  'fichacompleta', 85],
  [24, 34.90, 30.50,  372, 313,  null,  530,  400, 218909, null,  82.5,  3.8, null,  5, 'A',  'fichacompleta', 85],
  [25,  null,  null,  350, 313,  null,  530,  520, 164845, null,  91.3,  4.5, null,  5, null, 'fichacompleta', 85],
  [26, 24.30, 20.30, null, 204,   180,  435, null, 284311, null,  29.6,  5.7, null,  5, 'A',  'fichacompleta', 85],
  [27, 24.30, 20.30, null, 204,   183,  437, null, 316689, null,  29.6,  5.7, null,  5, 'A',  'fichacompleta', 85],
  [28, 39.50, 30.20, null, 179,   110, null,  574, 164409, null,   8.3,  7.9, null,  5, 'A',  'fichacompleta', 85],
  [29, 39.50, 30.20, null, 179,   110,  235,  574, 169705, null,   8.3,  8.5, null,  5, 'A',  'fichacompleta', 85],
  [30, 39.50, 30.20, null, 161,   129,  308,  574, 215867, null,  18.3,  5.2, null,  5, 'A',  'fichacompleta', 85],
  [31, 39.50, 30.20, null, 163,   130,  324,  552, 254699, null,  26.6,  5.2, null,  5, 'A',  'fichacompleta', 85],
  [32, 38.40, 30.00, null, 197,  null,  235,  520, 163795, null,  18.3,  7.9, null,  5, 'A',  'fichacompleta', 85],
  [33, 38.40, 30.00, null, 197,  null,  235,  520, 180759, null,  18.3,  7.9, null,  5, 'A',  'fichacompleta', 85],
  [34, 30.20, 25.30,  437, 272,  null,  517, null, 239676, null,  86.4,  4.6, null,  7, 'A',  'fichacompleta', 85],
  [35, 30.20, 25.30,  309, 272,  null,  517, null, 271910, null,  86.4,  4.6, null,  7, 'A',  'fichacompleta', 85],
  [36, 30.20, 25.30,  430, 272,  null,  517, null, 364042, null, 108.8,  4.9, null,  7, 'A',  'fichacompleta', 85],
  [37,  null,  null,  280, 755,  null, 3019,  120,   null,  null,  80.0,  1.8, null,  2, null, 'fichacompleta', 85],
  [38, 39.80, 33.10,  294, 204,  null, null,  440, 160769, null,  60.5,  7.3, null,  5, 'A',  'fichacompleta', 85],
  [39, 39.80, 33.10,  294, 204,  null, null,  440, 166632, null,  60.5,  7.3, null,  5, 'A',  'fichacompleta', 85],
  [40, 39.80, 33.10,  294, 204,  null, null,  440, 178338, null,  60.5,  7.3, null,  5, 'A',  'fichacompleta', 85],
  [41, 39.80, 33.10,  294, 204,  null, null,  312, 188748, null,  60.5,  7.3, null,  5, 'A',  'fichacompleta', 85],
  [42, 44.00, 35.70,  280, 177,  null, null,  440, 155278, null,  45.0,  7.9, null,  5, 'A',  'fichacompleta', 85],
  [43, 44.00, 35.70,  250, 177,  null, null,  265, 164845, null,  45.1,  7.9, null,  5, 'A',  'fichacompleta', 85],
]

async function seed() {
  console.log('🌱 Iniciando seed no Supabase...\n')

  // brands
  console.log(`📦 Inserindo ${brands.length} brand(s)...`)
  for (const b of brands) {
    await pool.query(
      `INSERT INTO brands (id, nome, slug) VALUES ($1,$2,$3) ON CONFLICT (id) DO NOTHING`,
      [b.id, b.nome, b.slug]
    )
  }
  await pool.query(`SELECT setval('brands_id_seq', (SELECT MAX(id) FROM brands))`)
  console.log('✅ brands inseridas.\n')

  // cars
  console.log(`📦 Inserindo ${cars.length} car(s)...`)
  for (const c of cars) {
    await pool.query(
      `INSERT INTO cars (id, brand_id, modelo, ano, combustivel, imagem_url, descricao, criado_em)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (id) DO NOTHING`,
      [c.id, c.brand_id, c.modelo, c.ano, c.combustivel, null, null, c.criado_em]
    )
  }
  await pool.query(`SELECT setval('cars_id_seq', (SELECT MAX(id) FROM cars))`)
  console.log('✅ cars inseridos.\n')

  // car_specs
  console.log(`📦 Inserindo ${specs.length} car_spec(s)...`)
  for (const s of specs) {
    await pool.query(
      `INSERT INTO car_specs (
         car_id, consumo_cidade_eletrico, consumo_estrada_eletrico,
         autonomia_km, potencia_eletrica_cv, potencia_combustao_cv, potencia_combinada_cv,
         porta_malas_l, preco_base, capacidade_tanque_l, capacidade_bateria_kwh,
         tempo_0_100, velocidade_maxima_kmh, numero_lugares, classificacao_inmetro,
         fonte_dados, confiabilidade
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
       ON CONFLICT (car_id) DO NOTHING`,
      s
    )
  }
  console.log('✅ car_specs inseridas.\n')

  const { rows: [b] } = await pool.query('SELECT COUNT(*) FROM brands')
  const { rows: [c] } = await pool.query('SELECT COUNT(*) FROM cars')
  const { rows: [s] } = await pool.query('SELECT COUNT(*) FROM car_specs')
  console.log(`📊 Resultado final no Supabase:`)
  console.log(`   brands:    ${b.count}`)
  console.log(`   cars:      ${c.count}`)
  console.log(`   car_specs: ${s.count}`)
  console.log('\n🎉 Seed concluído!')
}

seed()
  .catch(err => { console.error('❌ Erro:', err.message); process.exit(1) })
  .finally(() => pool.end())
