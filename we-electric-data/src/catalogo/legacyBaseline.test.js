import { describe, it, expect, vi } from 'vitest';
import { assertLocalBaselineClient, importLegacyBaseline, LEGACY_CATALOG_TABLES, snapshotHash } from './legacyBaseline.js';

describe('legacy catalogue baseline safety', () => {
  it.each(['example.com', '127.0.0.1.example.com', '/var/run/postgresql', undefined])('refuses host %s before any query', async (host) => {
    const client = { connectionParameters: { host, port: 15422 }, query: vi.fn() };
    await expect(importLegacyBaseline(client, { captureKey: 'fixture' })).rejects.toThrow('loopback');
    expect(client.query).not.toHaveBeenCalled();
  });
  it.each([{ host: '127.0.0.1', port: 5432 }, { host: '127.0.0.1', port: 15422, ssl: true }])('refuses non-catalogue connection', (connectionParameters) => {
    expect(() => assertLocalBaselineClient({ connectionParameters })).toThrow('loopback');
  });
  it('permits only the local catalogue endpoint', () => {
    expect(() => assertLocalBaselineClient({ connectionParameters: { host: '127.0.0.1', port: 15422, ssl: false } })).not.toThrow();
  });
  it('keeps an explicit catalogue allowlist with no account/profile tables', () => {
    expect(LEGACY_CATALOG_TABLES).toEqual(['brands', 'cars', 'car_specs', 'price_history', 'scraping_metadata', 'combustion_vehicles', 'combustion_brands']);
    expect(Object.isFrozen(LEGACY_CATALOG_TABLES)).toBe(true);
  });
  it('hashes original raw text without reparsing precise values or old columns', () => {
    const raw = '{"potencia_cv":99,"consumo_eletrico":13.5,"extra":9007199254740993}';
    expect(snapshotHash(raw)).toMatch(/^[a-f0-9]{64}$/);
    expect(snapshotHash(raw)).not.toBe(snapshotHash(JSON.stringify(JSON.parse(raw))));
  });
  it('rolls back an acquisition failure and releases the session lock', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockRejectedValueOnce(new Error('fixture failure'));
    const client = { connectionParameters: { host: '127.0.0.1', port: 15422 }, query };
    await expect(importLegacyBaseline(client, { captureKey: 'fixture' })).rejects.toThrow('fixture failure');
    expect(query.mock.calls.map(([sql]) => sql)).toEqual(expect.arrayContaining(['ROLLBACK', 'SELECT pg_advisory_unlock($1, $2)']));
    expect(query).not.toHaveBeenCalledWith('COMMIT');
  });
  it('refuses missing capture identity before locking or reading', async () => {
    const client = { connectionParameters: { host: '127.0.0.1', port: 15422 }, query: vi.fn() };
    await expect(importLegacyBaseline(client, { captureKey: '' })).rejects.toThrow('captureKey');
    expect(client.query).not.toHaveBeenCalled();
  });
  it.each(['addition', 'change', 'removal'])('refuses %s in an existing capture without extending its snapshot', async (mutation) => {
    const raw = '{"id":1,"nome":"Fixture"}';
    const query = vi.fn(async (sql, parameters) => {
      if (sql.startsWith('SELECT id FROM catalogo_ops.runs')) return { rows: [{ id: 'run' }] };
      if (sql.startsWith('SELECT id FROM bronze.legacy_captures')) return { rows: [{ id: 'capture' }] };
      if (sql.startsWith('SELECT to_regclass')) return { rows: [{ present: parameters[0] === 'public.brands' }] };
      if (sql.includes('FROM public."brands"')) return { rows: mutation === 'removal' ? [] : [{ legacy_id: '1', raw }] };
      if (sql.startsWith('SELECT id, sha256 FROM bronze.legacy_snapshots')) {
        return { rows: mutation === 'addition' ? [] : [{ id: 'snapshot', sha256: snapshotHash('{"id":1,"nome":"Earlier"}') }] };
      }
      if (sql.startsWith('SELECT count(*)::int AS total')) return { rows: [{ total: 1 }] };
      return { rows: [] };
    });
    const client = { connectionParameters: { host: '127.0.0.1', port: 15422 }, query };
    await expect(importLegacyBaseline(client, { captureKey: 'existing' })).rejects.toThrow('new captureKey');
    expect(query.mock.calls.map(([sql]) => sql)).toContain('ROLLBACK');
    expect(query.mock.calls.some(([sql]) => sql.startsWith('INSERT INTO bronze.legacy_snapshots'))).toBe(false);
    expect(query.mock.calls.some(([sql]) => sql.startsWith('UPDATE catalogo_ops.runs'))).toBe(false);
    expect(query.mock.calls.map(([sql]) => sql)).not.toContain('COMMIT');
  });
});
