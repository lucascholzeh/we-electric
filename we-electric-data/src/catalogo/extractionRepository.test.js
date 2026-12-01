import { describe, it, expect, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { ExtractionRepository } from './extractionRepository.js';
import { extractionPayload } from './extraction/persist.js';

const taskId = '11111111-1111-4111-8111-111111111111';
const runId = '22222222-2222-4222-8222-222222222222';
const attemptId = '33333333-3333-4333-8333-333333333333';
const token = randomUUID();
const original = { id: '55555555-5555-4555-8555-555555555555', source_id: '66666666-6666-4666-8666-666666666666',
  kind: 'original', sha256: 'a'.repeat(64), storage_bucket: 'catalogo-artifacts', storage_path: 'original/fixture.pdf',
  media_type: 'application/pdf', byte_length: 3, usage_terms: 'Reviewed local fixture', provenance_status: 'incomplete' };
const payload = extractionPayload({ originalArtifactId: original.id, inputSha256: original.sha256, extractorDescriptor: { version: 1 } });
function fixture() {
  const task = { id: taskId, run_id: runId, operation: 'extract', status: 'running', lease_token: token, live: true,
    idempotency_key: payload.extractionKey, payload, attempt_count: 1 };
  const attempt = { id: attemptId, task_id: taskId, attempt_number: 1, status: 'running' };
  const run = { id: runId, operation: 'extract', status: 'pending' };
  const query = vi.fn(async (sql) => {
    if (sql.includes('FROM catalogo_ops.tasks')) return { rows: [{ ...task }] };
    if (sql.includes('FROM catalogo_ops.attempts')) return { rows: [{ ...attempt }] };
    if (sql.includes('FROM catalogo_ops.runs')) return { rows: [{ ...run }] };
    if (sql.includes('FROM bronze.artifacts WHERE id')) return { rows: [{ ...original }] };
    return { rows: [] };
  });
  const client = { query, release: vi.fn() };
  const pool = { options: { connectionString: `postgresql://catalogo_ingest_local:${'a'.repeat(64)}@127.0.0.1:15422/postgres`,
    options: '-c role=catalogo_ingest' }, connect: vi.fn(async () => client), query };
  const repository = new ExtractionRepository(pool);
  const lease = { task: { id: taskId, run_id: runId }, attempt: { id: attemptId }, token };
  const authorized = (callback = async () => {}) => repository.withExtractionLock(payload.extractionKey,
    () => repository.withAuthorizedExtraction({ lease, payload }, callback));
  return { repository, pool, client, task, attempt, run, lease, authorized };
}

describe('extraction repository SQL fences', () => {
  it('requires direct loopback and dedicated ingest login before opening connections', () => {
    const f = fixture();
    for (const change of [{ connectionString: `postgresql://postgres:${'a'.repeat(64)}@127.0.0.1:15422/postgres` },
      { connectionString: `postgresql://catalogo_ingest_local:${'a'.repeat(64)}@remote.example:15422/postgres` },
      { connectionString: `postgresql://catalogo_ingest_local:${'a'.repeat(64)}@127.0.0.1:5432/postgres` }, { options: '' }]) {
      expect(() => new ExtractionRepository({ ...f.pool, options: { ...f.pool.options, ...change } })).toThrow();
    }
    expect(f.pool.connect).not.toHaveBeenCalled();
  });
  it('holds session lock across transactions, never locks the immutable original row, then unlocks', async () => {
    const f = fixture();
    await f.authorized(async (parent) => expect(parent).toEqual(original));
    const calls = f.client.query.mock.calls.map(([sql]) => sql);
    expect(calls[0]).toBe("SET lock_timeout='10s'");
    expect(calls[1]).toContain('pg_advisory_lock');
    expect(calls.at(-2)).toContain('pg_advisory_unlock');
    expect(calls.at(-1)).toBe('RESET lock_timeout');
    expect(calls).toContain('COMMIT');
    expect(calls.some((sql) => /bronze.artifacts.*FOR/.test(sql))).toBe(false);
    expect(calls.some((sql) => /UPDATE bronze.sources/.test(sql))).toBe(false);
    expect(f.client.query).toHaveBeenCalledWith('SELECT catalogo_ops.lock_acquisition_source($1,$2)', [original.source_id, original.usage_terms]);
    expect(f.client.release).toHaveBeenCalledOnce();
  });
  it.each(['expired', 'token', 'task-cancelled', 'task-operation', 'task-run', 'task-payload', 'task-key',
    'attempt-foreign', 'attempt-old', 'attempt-finished', 'run-cancelled', 'run-operation'])(
    'rejects %s and rolls back before parser/storage access', async (failure) => {
      const f = fixture();
      const changes = {
        expired: () => { f.task.live = false; }, token: () => { f.task.lease_token = attemptId; },
        'task-cancelled': () => { f.task.status = 'cancelled'; }, 'task-operation': () => { f.task.operation = 'acquire'; },
        'task-run': () => { f.task.run_id = attemptId; }, 'task-payload': () => { f.task.payload = {}; },
        'task-key': () => { f.task.idempotency_key = 'wrong'; }, 'attempt-foreign': () => { f.attempt.task_id = attemptId; },
        'attempt-old': () => { f.attempt.attempt_number = 2; }, 'attempt-finished': () => { f.attempt.status = 'succeeded'; },
        'run-cancelled': () => { f.run.status = 'cancelled'; }, 'run-operation': () => { f.run.operation = 'acquire'; },
      };
      changes[failure](); const callback = vi.fn();
      await expect(f.authorized(callback)).rejects.toMatchObject({ code: 'EXTRACTION_LEASE_REJECTED' });
      expect(callback).not.toHaveBeenCalled();
      expect(f.client.query).toHaveBeenCalledWith('ROLLBACK');
    });
  it('rechecks lease after authorization lock waits and immediately before SQL commit', async () => {
    const f = fixture();
    const originalQuery = f.client.query.getMockImplementation();
    f.client.query.mockImplementation(async (sql, values) => {
      if (sql.includes('lock_acquisition_source')) f.task.live = false;
      return originalQuery(sql, values);
    });
    const callback = vi.fn();
    await expect(f.authorized(callback)).rejects.toMatchObject({ code: 'EXTRACTION_LEASE_REJECTED' });
    expect(callback).not.toHaveBeenCalled();
    const g = fixture();
    await expect(g.authorized(async () => { g.task.live = false; })).rejects.toMatchObject({ code: 'EXTRACTION_LEASE_REJECTED' });
    expect(g.client.query).not.toHaveBeenCalledWith('COMMIT');
  });
  it('rejects unauthorized source and protects reads/inserts outside authorization', async () => {
    const f = fixture(); const originalQuery = f.client.query.getMockImplementation();
    f.client.query.mockImplementation(async (sql, values) => {
      if (sql.includes('lock_acquisition_source')) throw new Error('revoked');
      return originalQuery(sql, values);
    });
    await expect(f.authorized()).rejects.toMatchObject({ code: 'SOURCE_UNAUTHORIZED' });
    await expect(f.repository.findExtraction('x')).rejects.toThrow();
    await expect(f.repository.assertLiveLease()).rejects.toThrow();
  });
  it('releases the session lock and resets timeout after callback failure', async () => {
    const f = fixture(); const failure = new Error('fixture failure');
    await expect(f.authorized(async () => { throw failure; })).rejects.toBe(failure);
    expect(f.client.query).toHaveBeenCalledWith('ROLLBACK');
    expect(f.client.query.mock.calls.at(-2)[0]).toContain('pg_advisory_unlock');
    expect(f.client.query).toHaveBeenLastCalledWith('RESET lock_timeout');
    expect(f.client.release).toHaveBeenCalledWith(undefined);
  });
  it('discards a connection when session lock cleanup fails', async () => {
    const f = fixture(); const query = f.client.query.getMockImplementation();
    const failure = new Error('connection closed');
    f.client.query.mockImplementation(async (sql, values) => {
      if (sql.includes('pg_advisory_unlock')) throw failure;
      return query(sql, values);
    });
    await f.authorized();
    expect(f.client.release).toHaveBeenCalledWith(failure);
  });
});
