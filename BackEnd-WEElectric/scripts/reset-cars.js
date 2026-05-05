/**
 * Limpa os dados de cars/car_specs/price_history/scraping_metadata e reseta as sequences.
 * Execute antes de rodar seed-supabase.js quando quiser renumerar os IDs do zero.
 *
 * Uso: node scripts/reset-cars.js
 */

import 'dotenv/config'
import pg from 'pg'

const { Pool } = pg

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
})

async function reset() {
  console.log('🗑️  Iniciando limpeza dos dados de veículos no Supabase...\n')

  // Ordem importa: tabelas filhas antes das pai
  const steps = [
    { table: 'scraping_metadata', seq: 'scraping_metadata_id_seq' },
    { table: 'price_history',     seq: 'price_history_id_seq' },
    { table: 'car_specs',         seq: null },
    { table: 'cars',              seq: 'cars_id_seq' },
    { table: 'brands',            seq: 'brands_id_seq' },
  ]

  for (const { table, seq } of steps) {
    await pool.query(`DELETE FROM ${table}`)
    console.log(`✅ ${table} limpa.`)

    if (seq) {
      await pool.query(`ALTER SEQUENCE ${seq} RESTART WITH 1`)
      console.log(`   ↩️  sequence ${seq} resetada para 1.`)
    }
  }

  console.log('\n🎉 Limpeza concluída. Agora rode: node scripts/seed-supabase.js')
}

reset()
  .catch(err => { console.error('❌ Erro:', err.message); process.exit(1) })
  .finally(() => pool.end())
