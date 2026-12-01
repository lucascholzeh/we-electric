import { it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { sha256 } from './security.js';

const fixture = vi.hoisted(() => ({ root: '' }));
vi.mock('./package.js', async importOriginal => ({
  ...await importOriginal(), preparePackage: vi.fn(async () => fixture.root),
}));
import { exportCatalog, ALLOWLIST } from './export.js';

const bytes = Buffer.from('{"publicCatalogueDocument":true}');
const id = '11111111-1111-4111-8111-111111111111';
const asset = { id, parent_id: null, source_id: id, kind: 'original', sha256: sha256(bytes), storage_bucket: 'catalogo-artifacts', storage_path: 'safe/original.json',
  byte_length: String(bytes.length), media_type: 'application/json' };
function runtime(overrides = {}, count = 37) {
  const query = vi.fn(async sql => {
    if (sql.includes('pg_catalog.pg_class')) return { rows: structuredClone(ALLOWLIST) };
    if (sql.startsWith('SELECT id::text,sha256')) return { rows: Array.from({ length: count }, (_, index) => ({ ...asset, id: String(index), ...overrides })) };
    return { rows: [] };
  });
  const storage = { assertPrivateLocal: vi.fn(async () => {}), get: vi.fn(async () => bytes) };
  return { id, client: { query }, storage,
    connectionString: 'postgresql://postgres:postgres@127.0.0.1:15422/postgres', url: 'http://127.0.0.1:15421' };
}
beforeEach(async () => {
  fixture.root = await mkdtemp(resolve(tmpdir(), 'catalogo-transfer-fixture-'));
  for (const folder of ['tables', 'assets', 'migrations']) await mkdir(resolve(fixture.root, folder));
});
afterEach(async () => { await rm(fixture.root, { recursive: true, force: true }); });

it('builds a complete fixture using the current artifact count, raw tables, migrations and deduplicated blobs', async () => {
  const result = await exportCatalog(runtime({}, 40));
  expect(result).toMatchObject({ status: 'complete', tables: 45, artifacts: 40, blobs: 1, pilotEntries: 3, pilotComplete: false });
  const manifest = JSON.parse(await readFile(resolve(fixture.root, 'manifest.json'), 'utf8'));
  expect(manifest.files.filter(file => file.path.startsWith('migrations/'))).toHaveLength(19);
  expect(manifest.tables.every(table => table.rowCount === '0')).toBe(true);
  expect(manifest.pilot.accepted).toBe(false);
  expect(manifest.assets).toHaveLength(40);
  expect(manifest.limits.assets).toBe(40);
  expect(manifest.assets.every(item => !Object.hasOwn(item, 'storage_path'))).toBe(true);
});
it('resumes identical fixture bytes and refuses corrupted resumed bytes', async () => {
  await exportCatalog(runtime());
  await expect(exportCatalog(runtime())).resolves.toMatchObject({ status: 'complete' });
  await writeFile(resolve(fixture.root, `assets/${asset.sha256}`), 'corruption');
  await expect(exportCatalog(runtime())).rejects.toThrow('TRANSFER_RESUME_DIVERGENCE');
});
it('finishes a fixture interrupted before completion after validating retained files', async () => {
  await exportCatalog(runtime());
  await rm(resolve(fixture.root, 'manifest.json'));
  await rm(resolve(fixture.root, 'tables/bronze.artifacts.jsonl'));
  await expect(exportCatalog(runtime())).resolves.toMatchObject({ status: 'complete' });
  expect((await readFile(resolve(fixture.root, 'tables/bronze.artifacts.jsonl'))).length).toBe(0);
});
it.each([{ storage_path: '../outside' }, { storage_bucket: 'public' }, { byte_length: String(50 * 1024 * 1024 + 1) }])('refuses invalid artifact metadata without publishing completion: %j', async overrides => {
  const input = runtime(overrides);
  await expect(exportCatalog(input)).rejects.toThrow('TRANSFER_ASSET_INVALID');
  expect(input.storage.get).not.toHaveBeenCalled();
  await expect(readFile(resolve(fixture.root, 'manifest.json'))).rejects.toMatchObject({ code: 'ENOENT' });
});
it('refuses altered original bytes before publishing completion', async () => {
  const input = runtime(); input.storage.get.mockResolvedValue(Buffer.from('changed'));
  await expect(exportCatalog(input)).rejects.toThrow('TRANSFER_ASSET_INTEGRITY');
  await expect(readFile(resolve(fixture.root, 'manifest.json'))).rejects.toMatchObject({ code: 'ENOENT' });
});
