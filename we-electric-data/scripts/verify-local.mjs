// Verificação somente leitura da etapa 1; não lê o ambiente legado.
process.env.WE_ENV = 'local';
const { databaseOptions, storageOptions } = await import('../src/config.js');
const { default: pg } = await import('pg');
const { createClient } = await import('@supabase/supabase-js');

const pool = new pg.Pool(databaseOptions());
try {
  const { rows: [state] } = await pool.query(`
    SELECT current_setting('server_version') AS version,
      (SELECT count(*)::int FROM information_schema.tables
       WHERE table_schema = 'public' AND table_type = 'BASE TABLE') AS public_tables
  `);
  const { url, key } = storageOptions();
  const storage = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await storage.storage.listBuckets();
  if (error) throw new Error('Storage local não respondeu à leitura autenticada');
  process.stdout.write(JSON.stringify({ database: 'local', postgresVersion: state.version,
    publicTables: state.public_tables, storage: 'local', buckets: data.length }) + '\n');
} finally {
  await pool.end();
}
