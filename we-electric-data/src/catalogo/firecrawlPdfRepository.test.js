import { describe, it, expect, vi } from 'vitest';
import { FirecrawlPdfRepository } from './firecrawlPdfRepository.js';

const id = '00000000-0000-4000-8000-000000000001';
const key = 'a'.repeat(64);
function fixture() {
  const client = { query: vi.fn(async (sql) => ({ rows: sql.includes('record_firecrawl_pdf') ? [{ result: { derived: { id }, child: { id } } }] : [] })), release: vi.fn() };
  const pool = { options: { connectionString: 'postgresql://catalogo_ingest_local:example@127.0.0.1:15422/postgres', options: '-c role=catalogo_ingest' },
    query: vi.fn(async () => ({ rows: [] })), connect: vi.fn(async () => client) };
  const repository = new FirecrawlPdfRepository(pool);
  const lease = { task: { id }, attempt: { id }, token: id };
  const payload = { extractionKey: key };
  return { client, pool, repository, lease, payload };
}

describe('Firecrawl PDF restricted transaction repository', () => {
  it('rejects a remote pool, privileged login or missing effective ingest role', () => {
    for (const options of [{ connectionString: 'postgresql://catalogo_ingest_local:example@remote.example:15422/postgres', options: '-c role=catalogo_ingest' },
      { connectionString: 'postgresql://postgres:example@127.0.0.1:15422/postgres', options: '-c role=catalogo_ingest' },
      { connectionString: 'postgresql://catalogo_ingest_local:example@127.0.0.1:15422/postgres' }]) {
      expect(() => new FirecrawlPdfRepository({ options })).toThrow();
    }
  });
  it('does not allow registration outside the matching extraction lock and authorized transaction', async () => {
    const f = fixture();
    await expect(f.repository.recordDerived({})).rejects.toThrow('EXTRACTION_AUTHORIZATION_REQUIRED');
    await expect(f.repository.withAuthorizedPdf(f, () => {})).rejects.toThrow('EXTRACTION_AUTHORIZATION_REQUIRED');
    await f.repository.withExtractionLock(key, async () => {
      await expect(f.repository.recordExtraction({})).rejects.toThrow('EXTRACTION_AUTHORIZATION_REQUIRED');
      await expect(f.repository.withAuthorizedPdf({ ...f, payload: { extractionKey: 'b'.repeat(64) } }, () => {})).rejects.toThrow('EXTRACTION_AUTHORIZATION_REQUIRED');
    });
    expect(f.client.query.mock.calls.some(([sql]) => sql === 'BEGIN')).toBe(false);
  });
  it('checks the original SQL authorization both before callback and immediately before commit', async () => {
    const f = fixture(); const phases = [];
    await f.repository.withExtractionLock(key, () => f.repository.withAuthorizedPdf(f, async () => {
      phases.push('callback'); expect(await f.repository.recordDerived({ recipeVersion: 1 })).toEqual({ id });
    }));
    const sqlCalls = f.client.query.mock.calls;
    expect(phases).toEqual(['callback']);
    expect(sqlCalls.filter(([sql]) => sql.includes('record_firecrawl_pdf')).map(([, values]) => values[4])).toEqual(['check', 'derive', 'check']);
    expect(sqlCalls.find(([, values]) => values?.[4] === 'derive')[1]).toEqual([id, id, id, f.payload, 'derive', { recipeVersion: 1 }]);
    expect(sqlCalls.map(([sql]) => sql)).toContain('COMMIT'); expect(sqlCalls.map(([sql]) => sql)).not.toContain('ROLLBACK');
    expect(f.client.release).toHaveBeenCalledOnce();
  });
  it('rolls back when the post-upload lease check fails and still releases the session lock', async () => {
    const f = fixture(); let checks = 0;
    f.client.query.mockImplementation(async (sql) => {
      if (sql.includes('record_firecrawl_pdf') && ++checks === 2) throw Object.assign(new Error('EXTRACTION_LEASE_REJECTED'), { code: '23514' });
      return { rows: [{ result: {} }] };
    });
    await expect(f.repository.withExtractionLock(key, () => f.repository.withAuthorizedPdf(f, async () => {}))).rejects.toThrow('EXTRACTION_LEASE_REJECTED');
    const sql = f.client.query.mock.calls.map(([query]) => query);
    expect(sql).toContain('ROLLBACK'); expect(sql).not.toContain('COMMIT');
    expect(sql.some((query) => query.includes('pg_advisory_unlock'))).toBe(true);
    expect(f.client.release).toHaveBeenCalledOnce();
  });
});
