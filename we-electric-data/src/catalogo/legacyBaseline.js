import { createHash, randomUUID } from 'node:crypto';

// Identifiers are code constants, never supplied by a caller. Do not add auth tables.
export const LEGACY_CATALOG_TABLES = Object.freeze([
  'brands', 'cars', 'car_specs', 'price_history', 'scraping_metadata',
  'combustion_vehicles', 'combustion_brands',
]);
const VEHICLE_ORIGINS = new Set(['cars', 'combustion_vehicles']);
const LOCK_NAMESPACE = 743921;
const LOCK_KEY = 3;

export function assertLocalBaselineClient(client) {
  const connection = client?.connectionParameters;
  if (!connection || !['127.0.0.1', '::1', 'localhost'].includes(connection.host)
    || Number(connection.port) !== 15422 || connection.ssl) {
    throw new Error('Baseline requires a dedicated local catalogue connection on loopback:15422');
  }
}

export function snapshotHash(raw) {
  if (typeof raw !== 'string') throw new TypeError('Snapshot must be the original database JSON text');
  return createHash('sha256').update(raw, 'utf8').digest('hex');
}

// The caller provides a dedicated connected pg.Client, never the legacy pool.
// No dotenv, pipeline, normalization SQL, network API, or CLI is imported here.
// Rows are preserved as PostgreSQL JSON text to avoid JS numeric precision loss.
export async function importLegacyBaseline(client, { captureKey }) {
  assertLocalBaselineClient(client);
  if (typeof captureKey !== 'string' || !captureKey.trim() || captureKey.length > 200) {
    throw new Error('A nonempty captureKey of at most 200 characters is required');
  }
  let locked = false;
  let transaction = false;
  try {
    // Acquire before opening the repeatable-read snapshot: concurrent baseline
    // imports must see the preceding committed map after waiting for this lock.
    await client.query('SELECT pg_advisory_lock($1, $2)', [LOCK_NAMESPACE, LOCK_KEY]);
    locked = true;
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
    transaction = true;
    await client.query(`INSERT INTO catalogo_ops.runs(operation, idempotency_key, status)
      VALUES ('legacy_baseline', $1, 'running') ON CONFLICT (idempotency_key) DO NOTHING`, [`legacy_baseline:${captureKey}`]);
    const { rows: [run] } = await client.query('SELECT id FROM catalogo_ops.runs WHERE idempotency_key = $1', [`legacy_baseline:${captureKey}`]);
    const { rows: createdCaptures } = await client.query(`INSERT INTO bronze.legacy_captures(capture_key, run_id)
      VALUES ($1, $2) ON CONFLICT (capture_key) DO NOTHING RETURNING id`, [captureKey, run.id]);
    const captureCreated = createdCaptures.length > 0;
    const capture = captureCreated ? createdCaptures[0]
      : (await client.query('SELECT id FROM bronze.legacy_captures WHERE capture_key = $1', [captureKey])).rows[0];
    const counts = {};
    let newVehicles = 0;
    let snapshots = 0;
    for (const origin of LEGACY_CATALOG_TABLES) {
      const { rows: [{ present }] } = await client.query('SELECT to_regclass($1) IS NOT NULL AS present', [`public.${origin}`]);
      if (!present) { counts[origin] = 0; continue; }
      const idColumn = origin === 'car_specs' ? 'car_id' : 'id';
      const { rows } = await client.query(`SELECT t."${idColumn}"::text AS legacy_id, to_jsonb(t)::text AS raw FROM public."${origin}" t ORDER BY t."${idColumn}"`);
      counts[origin] = rows.length;
      for (const row of rows) {
        const hash = snapshotHash(row.raw);
        const { rows: [existingSnapshot] } = await client.query(`SELECT id, sha256 FROM bronze.legacy_snapshots
          WHERE capture_id = $1 AND origin = $2 AND legacy_id = $3`, [capture.id, origin, row.legacy_id]);
        if ((!captureCreated && !existingSnapshot) || (existingSnapshot && existingSnapshot.sha256 !== hash)) {
          throw new Error('Capture key already contains different catalogue data; use a new captureKey');
        }
        let snapshot = existingSnapshot;
        if (!snapshot) {
          const { rows: [inserted] } = await client.query(`INSERT INTO bronze.legacy_snapshots(capture_id, origin, legacy_id, raw, sha256)
            VALUES ($1, $2, $3, $4::jsonb, $5) RETURNING id, sha256`, [capture.id, origin, row.legacy_id, row.raw, hash]);
          snapshot = inserted;
        }
        snapshots++;
        if (!VEHICLE_ORIGINS.has(origin)) continue;
        const { rows: existing } = await client.query('SELECT vehicle_id FROM silver.legacy_map WHERE origin = $1 AND legacy_id = $2', [origin, row.legacy_id]);
        if (existing.length) continue;
        const vehicleId = randomUUID();
        await client.query("INSERT INTO silver.subjects(id, kind) VALUES ($1, 'vehicle')", [vehicleId]);
        // Preserve all legacy identity assertions in raw. Resolution is a separate
        // evidenced operation; no year, seats, family, fuel or engine is inferred.
        await client.query('INSERT INTO silver.vehicles(id) VALUES ($1)', [vehicleId]);
        await client.query(`INSERT INTO silver.legacy_map(origin, legacy_id, vehicle_id, first_snapshot_id)
          VALUES ($1, $2, $3, $4)`, [origin, row.legacy_id, vehicleId, snapshot.id]);
        newVehicles++;
      }
    }
    const { rows: [{ total }] } = await client.query('SELECT count(*)::int AS total FROM bronze.legacy_snapshots WHERE capture_id = $1', [capture.id]);
    if (total !== snapshots) throw new Error('Capture key no longer matches catalogue rows; use a new captureKey');
    await client.query("UPDATE catalogo_ops.runs SET status = 'succeeded', finished_at = now() WHERE id = $1 AND status <> 'succeeded'", [run.id]);
    await client.query('COMMIT');
    transaction = false;
    return { captureId: capture.id, runId: run.id, snapshots, newVehicles, tables: counts };
  } catch (error) {
    if (transaction) await client.query('ROLLBACK');
    throw error;
  } finally {
    if (locked) await client.query('SELECT pg_advisory_unlock($1, $2)', [LOCK_NAMESPACE, LOCK_KEY]);
  }
}
