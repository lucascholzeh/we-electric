import { describe, it, expect, vi, afterEach } from 'vitest';
import { mkdtemp, mkdir, writeFile, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { ALLOWLIST, validateInventory, tableBytes, snapshot } from './export.js';
import { assertTransferSource, sha256, inspectText, inspectAsset, collectKnownSecrets } from './security.js';
import { packagePath, putImmutable, verifyFiles } from './package.js';
import { PrivateLocalStorage } from '../privateStorage.js';

const directories = [];
const fixtureCredential = () => ['unit', 'service', 'credential'].join('-');
afterEach(async () => { await Promise.all(directories.splice(0).map(path => rm(path, { recursive: true, force: true }))); });
async function temporary() {
  const root = await mkdtemp(resolve(tmpdir(), 'catalogo-transfer-test-')); directories.push(root);
  await mkdir(resolve(root, 'tables')); await mkdir(resolve(root, 'assets')); await mkdir(resolve(root, 'migrations'));
  return root;
}
const local = { connectionString: 'postgresql://postgres:postgres@127.0.0.1:15422/postgres', url: 'http://127.0.0.1:15421' };

describe('local transfer boundaries', () => {
  it('pins the principal ports and literal host before connection', () => {
    expect(() => assertTransferSource(local)).not.toThrow();
    for (const connectionString of [local.connectionString.replace('15422', '5432'), local.connectionString.replace('127.0.0.1', 'localhost'), `${local.connectionString}?sslmode=disable`]) {
      expect(() => assertTransferSource({ ...local, connectionString })).toThrow();
    }
    expect(() => assertTransferSource({ ...local, url: 'http://127.0.0.1:15423' })).toThrow();
  });
  it('declares only four schemas, 45 tables and two expected views', () => {
    expect(ALLOWLIST).toHaveLength(47);
    expect([...new Set(ALLOWLIST.map(item => item.schema))]).toEqual(['bronze', 'catalogo_ops', 'gold', 'silver']);
    expect(ALLOWLIST.filter(item => item.kind === 'r')).toHaveLength(45);
    expect(ALLOWLIST.filter(item => item.kind === 'v').map(item => item.name)).toEqual(['documentary_active_manifests', 'documentary_batch_manifests']);
    expect(() => validateInventory(structuredClone(ALLOWLIST))).not.toThrow();
  });
  it.each(['schema', 'name', 'kind', 'columns'])('refuses changed relation %s', property => {
    const changed = structuredClone(ALLOWLIST);
    changed[0][property] = property === 'columns' ? [...changed[0].columns, { column: 'secret', type: 'text' }] : 'unexpected';
    expect(() => validateInventory(changed)).toThrow('TRANSFER_SCHEMA_CHANGED');
  });
  it('refuses an extra relation or omitted relation', () => {
    expect(() => validateInventory([...ALLOWLIST, ALLOWLIST[0]])).toThrow();
    expect(() => validateInventory(ALLOWLIST.slice(1))).toThrow();
  });
  it('preserves raw numeric values and timestamp microseconds exactly', () => {
    const raw = '{"unsafe": 900719925474099312345, "decimal": 1.00000000000000000001, "at": "2026-11-26T10:12:13.123456+00:00"}';
    expect(tableBytes([{ raw }], []).toString()).toBe(`${raw}\n`);
    expect(() => tableBytes([{ raw: `${raw}\n` }], [])).toThrow('TRANSFER_INVALID_ROW');
  });
  it('takes a read-only UTC snapshot and never reads view rows', async () => {
    const query = vi.fn(async sql => {
      if (sql.includes('pg_catalog.pg_class')) return { rows: structuredClone(ALLOWLIST) };
      if (sql.startsWith('SELECT id::text,sha256')) return { rows: Array.from({ length: 37 }, () => ({})) };
      return { rows: [] };
    });
    const result = await snapshot({ query }, []);
    expect(query.mock.calls[0][0]).toBe('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    expect(query.mock.calls.some(([sql]) => sql === "SET LOCAL TIME ZONE 'UTC'")).toBe(true);
    expect(query.mock.calls.at(-1)[0]).toBe('COMMIT');
    expect(result.tables).toHaveLength(45);
    expect(query.mock.calls.filter(([sql]) => sql.includes('to_jsonb(row)') && /documentary_(?:active|batch)_manifests/u.test(sql))).toHaveLength(0);
    expect(query.mock.calls.some(([sql]) => /(?:auth|vault|public)\./u.test(sql))).toBe(false);
  });
  it('rolls back unexpected schema before any row export', async () => {
    const query = vi.fn(async sql => ({ rows: sql.includes('pg_catalog.pg_class') ? [] : [] }));
    await expect(snapshot({ query }, [])).rejects.toThrow('TRANSFER_SCHEMA_CHANGED');
    expect(query.mock.calls.at(-1)[0]).toBe('ROLLBACK');
    expect(query.mock.calls.some(([sql]) => sql.startsWith('SELECT to_jsonb'))).toBe(false);
  });
  it('refuses a public Storage bucket', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ id: 'catalogo-artifacts', public: true })));
    const storage = new PrivateLocalStorage({ ...local, key: 'unit-only-credential', fetchImpl });
    await expect(storage.assertPrivateLocal()).rejects.toThrow('must be private');
  });
});

describe('package integrity and privacy', () => {
  it('does not classify non-JSON PDF or script escape syntax as a secret', async () => {
    const bytes = Buffer.from('%PDF-1.7\n"font\\q"\n');
    await expect(inspectAsset(bytes, 'application/pdf', [], { preservedExtractionValidated: true })).resolves.toBeUndefined();
    expect(() => inspectText('const label = "\\x41";')).not.toThrow();
    expect(() => inspectText('const label = "\\x41"; {"password":"hidden"}')).toThrow('TRANSFER_SENSITIVE_CONTENT');
  });
  it('still rejects malformed JSON assets after scanning their raw text', async () => {
    await expect(inspectAsset(Buffer.from('{"label":"\\q"}'), 'application/json', [])).rejects.toThrow('TRANSFER_DOCUMENT_REVIEW_REQUIRED');
  });
  it.each(['../manifest.json', 'assets/../../.env', '/assets/abc', 'tables/auth.users.jsonl', 'migrations/../../x.sql', 'assets/' + 'a'.repeat(64) + '/x'])('refuses path %s', path => {
    expect(() => packagePath('/safe', path)).toThrow('TRANSFER_UNSAFE_PATH');
  });
  it('reuses equal files and refuses divergent resumed bytes', async () => {
    const root = await temporary(); const bytes = Buffer.from('original');
    await putImmutable(root, 'pilot.json', bytes);
    await putImmutable(root, 'pilot.json', bytes);
    await expect(putImmutable(root, 'pilot.json', Buffer.from('changed'))).rejects.toThrow('TRANSFER_RESUME_DIVERGENCE');
    expect((await readFile(resolve(root, 'pilot.json'))).toString()).toBe('original');
  });
  it('refuses corrupted, missing, and unlisted files', async () => {
    const root = await temporary(); const bytes = Buffer.from('original');
    const files = [{ path: 'pilot.json', byteLength: bytes.length, sha256: sha256(bytes) }];
    await expect(verifyFiles(root, files)).rejects.toThrow();
    await writeFile(resolve(root, 'pilot.json'), bytes);
    await expect(verifyFiles(root, files)).resolves.toBeUndefined();
    await writeFile(resolve(root, 'pilot.json'), 'corrupt!');
    await expect(verifyFiles(root, files)).rejects.toThrow('TRANSFER_FILE_INTEGRITY');
    await writeFile(resolve(root, 'pilot.json'), bytes);
    await writeFile(resolve(root, 'unexpected.txt'), 'extra');
    await expect(verifyFiles(root, files)).rejects.toThrow('TRANSFER_UNEXPECTED_FILE');
  });
  it.each(['{"api_key":"x"}', '{"password":"x"}', 'Bearer abcdefghijklmnopqrstuvwxyz', 'person@example.com', '123.456.789-09', '-----BEGIN ' + ['PRIVATE', 'KEY'].join(' ') + '-----'])('rejects sensitive data without echoing the finding', text => {
    expect(() => inspectText(text)).toThrow('TRANSFER_SENSITIVE_CONTENT');
  });
  it('rejects exact known secrets but permits operational lease UUID history', () => {
    const secrets = collectKnownSecrets({ SERVICE_ROLE_KEY: fixtureCredential() }, local.connectionString);
    expect(() => inspectText(JSON.stringify({ value: fixtureCredential() }), secrets)).toThrow('TRANSFER_SENSITIVE_CONTENT');
    expect(() => inspectText(JSON.stringify({ lease_token: ['73c4e4d6', '0228', '4d99', 'a506', 'ff03c39b8871'].join('-') }))).not.toThrow();
    expect(() => inspectText('short key leaked', collectKnownSecrets({ API_KEY: ['short', 'key'].join(' ') }, local.connectionString))).toThrow('TRANSFER_SENSITIVE_CONTENT');
  });
  it('inspects secrets and PII in escaped nested JSON strings', () => {
    expect(() => inspectText(JSON.stringify({ nested: JSON.stringify({ api_key: fixtureCredential() }) }))).toThrow('TRANSFER_SENSITIVE_CONTENT');
    expect(() => inspectText('{"value":"person\\u0040example.com"}')).toThrow('TRANSFER_SENSITIVE_CONTENT');
  });
  it('rejects unknown binary formats, oversize or sensitive documents', async () => {
    await expect(inspectAsset(Buffer.from('unknown'), 'application/octet-stream', [])).rejects.toThrow('TRANSFER_DOCUMENT_REVIEW_REQUIRED');
    await expect(inspectAsset(Buffer.from('{"api_key":"x"}'), 'application/json', [])).rejects.toThrow('TRANSFER_SENSITIVE_CONTENT');
    await expect(inspectAsset(Buffer.from('{"safe":true}'), 'application/json', [])).resolves.toBeUndefined();
    await expect(inspectAsset(Buffer.from('%PDF hidden'), 'application/json', [])).rejects.toThrow('TRANSFER_DOCUMENT_REVIEW_REQUIRED');
  });
});
