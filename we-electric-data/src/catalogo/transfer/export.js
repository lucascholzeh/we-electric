import { readFile, readdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validatePilotManifest } from '../pilot/manifest.js';
import { sha256, fail, inspectText, assertTransferSource, MAX_ASSET_BYTES } from './security.js';
import { preparePackage, putImmutable, readRegular, verifyFiles, HASH, UUID } from './package.js';
import { loadContactReviews, inspectPreservedAssets } from './lineage.js';

export const SCHEMAS = Object.freeze(['bronze', 'catalogo_ops', 'gold', 'silver']);
export const ALLOWLIST = JSON.parse(await readFile(new URL('./allowlist.json', import.meta.url), 'utf8'));
const MIGRATIONS = JSON.parse(await readFile(new URL('./migrations.json', import.meta.url), 'utf8'));
const PROJECT = fileURLToPath(new URL('../../../', import.meta.url));
const WORKSPACE = resolve(PROJECT, '..');
const SOURCE = { database: '127.0.0.1:15422/postgres', storage: 'http://127.0.0.1:15421', bucket: 'catalogo-artifacts' };
// Local measurement: silver.candidates is 182,930,728 JSONL bytes (5,229 rows).
// This archive limit is independent of the unchanged 50 MiB parser input limit.
const MAX_TABLE_BYTES = 256 * 1024 * 1024;
const descriptor = (path, bytes, extra = {}) => ({ path, byteLength: bytes.length, sha256: sha256(bytes), ...extra });
const json = value => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);

export function validateInventory(actual) {
  if (actual.length !== ALLOWLIST.length) fail('TRANSFER_SCHEMA_CHANGED');
  for (let index = 0; index < ALLOWLIST.length; index++) {
    const expected = ALLOWLIST[index]; const found = actual[index];
    if (found.schema !== expected.schema || found.name !== expected.name || found.kind !== expected.kind
      || JSON.stringify(found.columns) !== JSON.stringify(expected.columns)) fail('TRANSFER_SCHEMA_CHANGED');
  }
}

export function tableBytes(rows, knownSecrets) {
  // PostgreSQL already serialized each row. Never parse/re-encode row JSON:
  // JS would round int8/numeric values and truncate timestamp microseconds.
  let length = 0;
  for (const { raw } of rows) {
    if (typeof raw !== 'string' || !raw.startsWith('{') || !raw.endsWith('}') || /[\r\n]/u.test(raw)) fail('TRANSFER_INVALID_ROW');
    inspectText(raw, knownSecrets); length += Buffer.byteLength(raw) + 1;
    if (length > MAX_TABLE_BYTES) fail('TRANSFER_TABLE_LIMIT');
  }
  return Buffer.from(rows.map(({ raw }) => `${raw}\n`).join(''));
}

export async function snapshot(client, knownSecrets) {
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  try {
    await client.query("SET LOCAL TIME ZONE 'UTC'");
    await client.query("SET LOCAL DateStyle = 'ISO, YMD'");
    await client.query("SET LOCAL IntervalStyle = 'iso_8601'");
    await client.query("SET LOCAL extra_float_digits = 3");
    await client.query("SET LOCAL statement_timeout = '60s'");
    const { rows: inventory } = await client.query(`SELECT n.nspname AS schema, c.relname AS name, c.relkind AS kind,
      COALESCE((SELECT json_agg(json_build_object('column',a.attname,'type',t.typname) ORDER BY a.attnum)
      FROM pg_catalog.pg_attribute a JOIN pg_catalog.pg_type t ON t.oid=a.atttypid
      WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped),'[]'::json) AS columns
      FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname=ANY($1) AND c.relkind IN ('r','p','v','m','f') ORDER BY n.nspname COLLATE "C",c.relname COLLATE "C"`, [SCHEMAS]);
    validateInventory(inventory);
    const tables = [];
    for (const relation of ALLOWLIST.filter(item => item.kind === 'r')) {
      // Identifiers originate only from the versioned static allowlist.
      const name = `"${relation.schema}"."${relation.name}"`;
      const { rows } = await client.query(`SELECT to_jsonb(row)::text AS raw FROM ${name} AS row ORDER BY to_jsonb(row)::text COLLATE "C"`);
      const bytes = tableBytes(rows, knownSecrets);
      tables.push({ ...descriptor(`tables/${relation.schema}.${relation.name}.jsonl`, bytes, { rowCount: String(rows.length) }), bytes });
    }
    const { rows: assets } = await client.query('SELECT id::text,sha256,storage_bucket,storage_path,media_type,byte_length::text,parent_id::text,source_id::text,kind FROM bronze.artifacts ORDER BY id');
    const { rows: active } = await client.query('SELECT to_jsonb(row)::text AS raw FROM gold.active_revision AS row');
    const { rows: revisions } = await client.query('SELECT to_jsonb(row)::text AS raw FROM gold.manifests AS row ORDER BY revision_id');
    const revisionState = { active: active.map(row => row.raw), manifests: revisions.map(row => row.raw) };
    inspectText(JSON.stringify(revisionState), knownSecrets);
    await client.query('COMMIT');
    return { tables, assets, revisionState, inventorySha256: sha256(json(inventory)) };
  } catch (error) { await client.query('ROLLBACK').catch(() => {}); throw error; }
}

export async function exportCatalog({ client, storage, connectionString, url, knownSecrets = [], id = randomUUID(),
  base = resolve(WORKSPACE, '.catalogo-local/transfer') }) {
  assertTransferSource({ connectionString, url });
  if (!UUID.test(id) || resolve(base) !== resolve(WORKSPACE, '.catalogo-local/transfer')) fail('TRANSFER_UNSAFE_PATH');
  await storage.assertPrivateLocal();
  const contactReviews = await loadContactReviews(WORKSPACE);
  const pilotBytes = await readFile(resolve(PROJECT, 'pilot/manifest.json'));
  inspectText(pilotBytes.toString('utf8'), knownSecrets);
  let pilot;
  try { pilot = validatePilotManifest(JSON.parse(pilotBytes)); } catch { fail('TRANSFER_PILOT_INVALID'); }
  if (!pilot.valid) fail('TRANSFER_PILOT_INVALID');
  const migrationsDirectory = resolve(PROJECT, 'supabase/migrations');
  const migrationNames = (await readdir(migrationsDirectory)).sort();
  if (JSON.stringify(migrationNames) !== JSON.stringify(MIGRATIONS.map(item => item.name))) fail('TRANSFER_MIGRATIONS_CHANGED');
  const files = []; const contents = [];
  for (const migration of MIGRATIONS) {
    const bytes = await readFile(resolve(migrationsDirectory, migration.name));
    if (sha256(bytes) !== migration.sha256) fail('TRANSFER_MIGRATIONS_CHANGED');
    inspectText(bytes.toString('utf8'), knownSecrets);
    files.push(descriptor(`migrations/${migration.name}`, bytes)); contents.push(bytes);
  }
  files.push(descriptor('pilot.json', pilotBytes)); contents.push(pilotBytes);
  const data = await snapshot(client, knownSecrets);
  for (const { bytes, ...file } of data.tables) { files.push(file); contents.push(bytes); }
  const assets = [];
  const blobs = new Map();
  for (const asset of data.assets) {
    if (!HASH.test(asset.sha256) || asset.storage_bucket !== SOURCE.bucket
      || typeof asset.storage_path !== 'string' || !/^[a-zA-Z0-9/_.,-]+$/u.test(asset.storage_path)
      || asset.storage_path.startsWith('/') || asset.storage_path.split('/').some(part => !part || part === '.' || part === '..')
      || !/^\d+$/u.test(asset.byte_length) || BigInt(asset.byte_length) > BigInt(MAX_ASSET_BYTES)) fail('TRANSFER_ASSET_INVALID');
    // Paths are consumed only by the validated private Storage client; the local
    // filename is always the byte digest, never a URL or Storage key.
    const bytes = await storage.get({ bucket: asset.storage_bucket, path: asset.storage_path, sha256: asset.sha256 });
    if (sha256(bytes) !== asset.sha256 || BigInt(bytes.length) !== BigInt(asset.byte_length)) fail('TRANSFER_ASSET_INTEGRITY');
    assets.push({ id: asset.id, sha256: asset.sha256, byteLength: asset.byte_length, mediaType: asset.media_type });
    if (!blobs.has(asset.sha256)) { blobs.set(asset.sha256, bytes); files.push(descriptor(`assets/${asset.sha256}`, bytes)); contents.push(bytes); }
  }
  const extractionProofs = await inspectPreservedAssets(data.assets, blobs, knownSecrets, contactReviews);
  const state = { format: 'catalogo-local-transfer-v1', id, source: SOURCE, schemaSha256: data.inventorySha256,
    tables: data.tables.map(({ bytes: _bytes, ...file }) => file), files, assets, revisionState: data.revisionState,
    extractionProofs, contactReviews,
    pilot: { coverage: pilot.coverage, compositionComplete: pilot.compositionComplete, accepted: false },
    limits: { assets: assets.length, maximumAssetBytes: MAX_ASSET_BYTES, noDestination: true, noImport: true,
      partialPilot: true, stratifiedReview20Complete: false,
      privacy: 'Heuristic secret/PII triage of raw bytes and previously preserved isolated extraction JSON; no original parser executes during export. Uninterpreted image/metadata resources require independent review.',
      structure: 'Versioned SQL migrations only; no instance roles, passwords, memberships, ACL dump, auth, public, vault, profiles or Storage metadata.' } };
  const root = await preparePackage(base, id);
  // A completed package can only be reused after full integrity validation and
  // comparison against a fresh consistent source snapshot.
  const stateBytes = json(state);
  await putImmutable(root, 'state.json', stateBytes);
  for (let index = 0; index < files.length; index++) await putImmutable(root, files[index].path, contents[index]);
  let completed = false;
  try { await readRegular(root, 'manifest.json'); completed = true; } catch (error) { if (error.code !== 'ENOENT') throw error; }
  await verifyFiles(root, files, { complete: completed });
  const manifest = { ...state, status: 'complete', stateSha256: sha256(stateBytes) };
  await putImmutable(root, 'manifest.json', json(manifest));
  await verifyFiles(root, files, { complete: true });
  return { id, status: 'complete', tables: data.tables.length, artifacts: assets.length, blobs: blobs.size,
    pilotEntries: pilot.coverage.current.total, pilotComplete: pilot.compositionComplete };
}
