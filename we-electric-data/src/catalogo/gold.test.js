import { describe, expect, it, vi } from 'vitest';
import { GoldRepository, goldDiagnosticCode } from './goldRepository.js';
import { parseGoldCommand, validateGoldInput } from './gold.js';
import { main } from '../../scripts/catalogo-local.mjs';

const revisionId = '11111111-1111-4111-8111-111111111111';
const publicationId = '22222222-2222-4222-8222-222222222222';
const options = (role) => ({ connectionString: `postgresql://catalogo_${role}_local:${'a'.repeat(64)}@127.0.0.1:15422/postgres`, options: `-c role=catalogo_${role}` });

function fixture(role = 'reviewer', implementation = async () => ({ rows: [{ result: { revisionId } }] })) {
  const statements = [];
  const release = vi.fn();
  const pool = { options: options(role), connect: vi.fn(async () => ({ release, query: async (sql, values) => {
    statements.push({ sql, values });
    return implementation(sql, values);
  } })) };
  return { pool, statements, release, repository: new GoldRepository(pool, role) };
}

describe('Gold bounded host contract', () => {
  it('rejects extra payload, unbounded text, invalid CAS and rollback without an event', () => {
    expect(() => validateGoldInput('build', { key: 'k', description: 'reviewed', values: [] })).toThrow('GOLD_INVALID_INPUT');
    expect(() => parseGoldCommand(['gold-build', 'k', 'x'.repeat(2001)])).toThrow('GOLD_INVALID_INPUT');
    expect(() => parseGoldCommand(['gold-activate', 'k', revisionId, 'wrong', 'reason'])).toThrow('GOLD_INVALID_INPUT');
    expect(() => parseGoldCommand(['gold-rollback', 'k', revisionId, 'none', 'reason'])).toThrow('GOLD_INVALID_INPUT');
    expect(parseGoldCommand(['gold-activate', 'k', revisionId, 'none', 'reason'])).toMatchObject({ expectedPublicationId: null });
    expect(() => parseGoldCommand(['gold-show', revisionId, 'extra'])).toThrow('GOLD_INVALID_INPUT');
  });
  it('accepts a 200-character operation key and rejects 201 characters before SQL', () => {
    for (const operation of ['build', 'activate', 'rollback']) {
      const input = operation === 'build' ? { description: 'reviewed' }
        : { revisionId, expectedPublicationId: publicationId, reason: 'reviewed' };
      expect(validateGoldInput(operation, { ...input, key: 'k'.repeat(200) }).key).toHaveLength(200);
      expect(() => validateGoldInput(operation, { ...input, key: 'k'.repeat(201) })).toThrow('GOLD_INVALID_INPUT');
    }
  });
  it('fences wrong login, database, target and capability before SQL', async () => {
    const f = fixture();
    await expect(f.repository.activate({ key: 'k', revisionId, expectedPublicationId: null, reason: 'reviewed' })).rejects.toMatchObject({ code: 'GOLD_ROLE_FORBIDDEN' });
    const publisher = fixture('publisher');
    await expect(publisher.repository.build({ key: 'k', description: 'reviewed' })).rejects.toMatchObject({ code: 'GOLD_ROLE_FORBIDDEN' });
    await expect(publisher.repository.show({})).rejects.toMatchObject({ code: 'GOLD_ROLE_FORBIDDEN' });
    expect(f.pool.connect).not.toHaveBeenCalled(); expect(publisher.pool.connect).not.toHaveBeenCalled();
    for (const connectionString of ['postgresql://postgres:a@127.0.0.1:15422/postgres', 'postgresql://catalogo_reviewer_local:a@127.0.0.1:15422/other']) {
      expect(() => new GoldRepository({ options: { ...options('reviewer'), connectionString } })).toThrow('INVALID_LOCAL_CONFIG');
    }
    expect(() => new GoldRepository({ options: { ...options('reviewer'), connectionString: options('reviewer').connectionString.replace('127.0.0.1', 'remote.example') } })).toThrow();
  });
  it('retries the entire serializable transaction preserving exact idempotent request', async () => {
    let calls = 0;
    const f = fixture('publisher', async (sql) => {
      if (sql.includes('activate_revision') && ++calls === 1) throw Object.assign(new Error('retry'), { code: '40001' });
      return { rows: [{ result: { publicationId, revisionId } }] };
    });
    const input = { key: 'original', revisionId, expectedPublicationId: null, reason: 'reviewed' };
    expect(await f.repository.activate(input)).toEqual({ publicationId, revisionId });
    expect(f.statements.filter((s) => s.sql === 'BEGIN ISOLATION LEVEL SERIALIZABLE')).toHaveLength(2);
    expect(f.statements.filter((s) => s.sql.includes('activate_revision')).map((s) => s.values)).toEqual([
      ['original', revisionId, null, 'reviewed'], ['original', revisionId, null, 'reviewed'],
    ]);
    expect(f.statements.filter((s) => s.sql === 'ROLLBACK')).toHaveLength(1);
    expect(f.statements.at(-1).sql).toBe('COMMIT'); expect(f.release).toHaveBeenCalledTimes(2);
  });
  it('bounds retries and returns stable safe errors without retrying CAS or key conflicts', async () => {
    const f = fixture('reviewer', async (sql) => {
      if (sql.includes('build_gold_revision')) throw Object.assign(new Error('secret'), { code: '40P01' });
      return { rows: [] };
    });
    await expect(f.repository.build({ key: 'k', description: 'reviewed' })).rejects.toMatchObject({ code: 'GOLD_TRANSACTION_RETRY_EXHAUSTED' });
    expect(f.pool.connect).toHaveBeenCalledTimes(3);
    for (const code of ['GOLD_CAS_CONFLICT', 'GOLD_IDEMPOTENCY_CONFLICT']) {
      const p = fixture('publisher', async (sql) => {
        if (sql.includes('activate_revision')) throw Object.assign(new Error(code), { code: 'P0001' });
        return { rows: [] };
      });
      await expect(p.repository.activate({ key: 'k', revisionId, expectedPublicationId: publicationId, reason: 'reviewed' })).rejects.toMatchObject({ code });
      expect(p.pool.connect).toHaveBeenCalledOnce(); expect(p.statements.at(-1).sql).toBe('ROLLBACK');
    }
    expect(goldDiagnosticCode(Object.assign(new Error('password=secret'), { code: 'P0001' }))).toBe('GOLD_OPERATION_FAILED');
  });
  it('reads only the public filtered functions in one readonly snapshot and fixes requested revision', async () => {
    const common = { revision_id: revisionId, evaluated_at: '2026-11-24T00:00:00Z', vehicle_id: revisionId };
    const f = fixture('reviewer', async (sql) => ({ rows: sql.includes('read_revision')
      ? [{ ...common, expires_at: '2026-11-24T00:15:00Z' }] : sql.includes('read_vehicles')
      ? [{ ...common, expires_at: '2026-11-24T00:15:00Z', attributes: {} }]
      : sql.includes('read_values') ? [{ ...common, expires_at: '2026-11-24T00:01:00Z', effective_state: 'conflicting', normalized_value: null }] : [] }));
    const result = await f.repository.show({ revisionId });
    expect(result).toMatchObject({ revisionId, expiresAt: '2026-11-24T00:01:00.000Z', counts: { vehicles: 1, values: 1, states: { conflicting: 1 } } });
    expect(f.statements[0].sql).toBe('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    expect(f.statements.filter((s) => s.sql.startsWith('SELECT'))).toEqual([
      { sql: 'SELECT * FROM gold.read_revision($1::uuid)', values: [revisionId] },
      { sql: 'SELECT * FROM gold.read_vehicles($1::uuid)', values: [revisionId] },
      { sql: 'SELECT * FROM gold.read_values($1::uuid)', values: [revisionId] },
    ]);
  });
  it('retains resolved revision metadata when authorization suppresses every row', async () => {
    const f = fixture('reviewer', async (sql) => ({ rows: sql.includes('read_revision')
      ? [{ revision_id: revisionId, evaluated_at: '2026-11-24T00:00:00Z', expires_at: '2026-11-24T00:15:00Z' }] : [] }));
    expect(await f.repository.show({})).toEqual({ revisionId, evaluatedAt: '2026-11-24T00:00:00Z', expiresAt: '2026-11-24T00:15:00.000Z',
      counts: { vehicles: 0, values: 0, states: {} }, vehicles: [], values: [] });
  });
  it('routes CLI publication to publisher without acquisition/storage initialization', async () => {
    const loadLocalRoleOptions = vi.fn(async (role) => options(role));
    const loadInventory = vi.fn(); const end = vi.fn(); const activate = vi.fn(async (input) => input);
    class Pool { constructor(poolOptions) { this.options = poolOptions; } end = end; }
    class Repository { constructor(pool, role) { expect(pool.options).toEqual({ ...options('publisher'), max: 4 }); expect(role).toBe('publisher'); } activate = activate; }
    const result = await main(['gold-activate', 'operation', revisionId, 'none', 'reviewed'], {
      environment: {}, loadLocalSettings: async () => ({}), importConfig: async () => ({ config: { WE_ENV: 'local' } }),
      loadLocalRoleOptions, loadInventory, importPg: async () => ({ default: { Pool } }), importGold: async () => ({ GoldRepository: Repository }),
    });
    expect(result).toEqual({ key: 'operation', revisionId, expectedPublicationId: null, reason: 'reviewed' });
    expect(loadLocalRoleOptions).toHaveBeenCalledWith('publisher'); expect(loadInventory).not.toHaveBeenCalled(); expect(end).toHaveBeenCalledOnce();
  });
});
