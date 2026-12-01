import { describe, expect, it, vi } from 'vitest';
import { acquireArtifact, acquisitionHash } from './acquire.js';
import { ArtifactRepository } from '../artifactRepository.js';
import { LOCAL_DATABASE_URL } from '../../localSafety.js';

function fixture() {
  const rows = new Map();
  const intents = new Map();
  const objects = new Map();
  const source = { id: 'source-1', retentionAllowed: true, usageTerms: 'Fixture permits retention' };
  const task = { id: 'task-1', runId: 'run-1' };
  const repository = {
    withAuthorizedAcquisition: vi.fn(async (_input, callback) => callback()),
    withArtifactLock: vi.fn(async (_key, callback) => callback()),
    findAcquisition: vi.fn(async (key) => rows.get(key)),
    findIntent: vi.fn(async (key) => intents.get(key)),
    prepareAcquisition: vi.fn(async (record) => { intents.set(record.idempotencyKey, structuredClone(record)); }),
    recordAcquisition: vi.fn(async (record) => { const row = { id: `artifact-${rows.size}`, ...record }; rows.set(record.idempotencyKey, row); return row; }),
  };
  const storage = {
    assertPrivateLocal: vi.fn(async () => {}),
    putImmutable: vi.fn(async (record) => { objects.set(record.path, Buffer.from(record.bytes)); }),
    getIfExists: vi.fn(async ({ path }) => objects.get(path) ?? null),
  };
  const bytes = Buffer.from([0, 255, 80, 68, 70]);
  const http = vi.fn(async () => ({ bytes, byteLength: bytes.length, mediaType: 'application/pdf', sourceUrl: 'https://manufacturer.example/a', finalUrl: 'https://cdn.example/a', statusCode: 200, acquiredAt: '2026-10-28T14:00:00.000Z', redirects: [], headers: { etag: 'fixture' } }));
  const input = { source, task, url: 'https://manufacturer.example/a', context: { publication: '2026', edition: null }, repository, storage, http };
  return { input, rows, intents, objects, repository, storage, http, bytes };
}

describe('bronze acquisition', () => {
  it('stores the exact original before the SQL record, retaining metadata and hash', async () => {
    const f = fixture();
    const result = await acquireArtifact(f.input);
    expect(result.reused).toBe(false);
    expect(result.artifact).toMatchObject({ kind: 'original', sha256: acquisitionHash(f.bytes), byteLength: f.bytes.length, sourceId: 'source-1', storageBucket: 'catalogo-artifacts', usageTerms: f.input.source.usageTerms, provenanceStatus: 'incomplete' });
    expect(f.objects.get(result.artifact.storagePath)).toEqual(f.bytes);
    expect(f.storage.putImmutable.mock.invocationCallOrder[0]).toBeLessThan(f.repository.recordAcquisition.mock.invocationCallOrder[0]);
    expect(f.repository.prepareAcquisition.mock.invocationCallOrder[0]).toBeLessThan(f.storage.putImmutable.mock.invocationCallOrder[0]);
    expect(f.storage.assertPrivateLocal.mock.invocationCallOrder[0]).toBeLessThan(f.http.mock.invocationCallOrder[0]);
    expect(result.context).toEqual(f.input.context);
    expect(result.http.finalUrl).toBe('https://cdn.example/a');
  });

  it('is idempotent within run, task, source, URL and canonical context without new HTTP', async () => {
    const f = fixture();
    const first = await acquireArtifact(f.input);
    const second = await acquireArtifact({ ...f.input, context: { edition: null, publication: '2026' } });
    expect(second.id).toBe(first.id);
    expect(second.reused).toBe(true);
    expect(f.http).toHaveBeenCalledTimes(1);
    expect(f.storage.putImmutable).toHaveBeenCalledTimes(1);
    expect(f.rows.size).toBe(1);
  });

  it('does not collapse the same hash from a different acquisition context', async () => {
    const f = fixture();
    await acquireArtifact(f.input);
    await acquireArtifact({ ...f.input, task: { ...f.input.task, runId: 'run-2' } });
    await acquireArtifact({ ...f.input, task: { ...f.input.task, id: 'task-2' } });
    await acquireArtifact({ ...f.input, url: 'https://manufacturer.example/b' });
    await acquireArtifact({ ...f.input, context: { publication: '2025' } });
    expect(f.rows.size).toBe(5);
    expect(new Set([...f.rows.values()].map((row) => row.artifact.sha256)).size).toBe(1);
    expect(f.objects.size).toBe(5);
  });

  it('retains a changed original only in a new capture context', async () => {
    const f = fixture();
    await acquireArtifact({ ...f.input, context: { publication: '2026', capture: 2 } });
    f.bytes[0] = 12;
    await acquireArtifact(f.input);
    expect(f.rows.size).toBe(2);
    expect(f.objects.size).toBe(2);
    expect([...f.objects.values()][0][0]).toBe(0);
  });

  it('does not create a bronze row when immutable storage fails, and can resume', async () => {
    const f = fixture();
    f.storage.putImmutable.mockRejectedValueOnce(new Error('Storage unavailable'));
    await expect(acquireArtifact(f.input)).rejects.toThrow('Storage unavailable');
    expect(f.repository.recordAcquisition).not.toHaveBeenCalled();
    expect((await acquireArtifact(f.input)).reused).toBe(false);
    expect(f.rows.size).toBe(1);
  });

  it('recovers original bytes and metadata after SQL fails even when the source is offline', async () => {
    const f = fixture();
    f.repository.recordAcquisition.mockRejectedValueOnce(new Error('SQL unavailable'));
    await expect(acquireArtifact(f.input)).rejects.toThrow('SQL unavailable');
    expect(f.objects.size).toBe(1);
    expect(f.rows.size).toBe(0);
    const intent = [...f.intents.values()][0];
    f.http.mockRejectedValue(new Error('Source is offline'));
    await acquireArtifact(f.input);
    expect(f.objects.size).toBe(1);
    expect(f.rows.size).toBe(1);
    expect(f.http).toHaveBeenCalledTimes(1);
    expect(f.storage.putImmutable).toHaveBeenCalledTimes(1);
    expect([...f.rows.values()][0].artifact).toEqual(intent.artifact);
    expect([...f.rows.values()][0].http).toEqual(intent.http);
  });

  it('does not replace an uploaded original when the source changes before recovery', async () => {
    const f = fixture();
    f.repository.recordAcquisition.mockRejectedValueOnce(new Error('Interrupted after upload'));
    await expect(acquireArtifact(f.input)).rejects.toThrow('Interrupted after upload');
    const intent = structuredClone([...f.intents.values()][0]);
    f.bytes[0] = 12;
    await acquireArtifact(f.input);
    expect(f.http).toHaveBeenCalledTimes(1);
    expect([...f.rows.values()][0].artifact).toEqual(intent.artifact);
    expect([...f.objects.values()][0][0]).toBe(0);
  });

  it('preserves a prepared intent if a pre-upload crash is followed by changed source bytes', async () => {
    const f = fixture();
    f.storage.putImmutable.mockRejectedValueOnce(new Error('Interrupted before upload'));
    await expect(acquireArtifact(f.input)).rejects.toThrow('Interrupted before upload');
    const intent = structuredClone([...f.intents.values()][0]);
    f.bytes[0] = 12;
    await expect(acquireArtifact(f.input)).rejects.toMatchObject({ code: 'ORIGINAL_CHANGED' });
    expect([...f.intents.values()][0]).toEqual(intent);
    expect(f.objects.size).toBe(0);
    expect(f.rows.size).toBe(0);
    expect(f.storage.putImmutable).toHaveBeenCalledTimes(1);
  });

  it.each(['retention revoked', 'task cancelled', 'run cancelled'])('blocks upload if %s during download', async (reason) => {
    const f = fixture();
    let allowed = true;
    let inTransaction = false;
    f.repository.withAuthorizedAcquisition.mockImplementation(async (_input, callback) => {
      if (!allowed) throw new Error(reason);
      inTransaction = true;
      try { return await callback(); } finally { inTransaction = false; }
    });
    const originalHttp = f.http.getMockImplementation();
    f.http.mockImplementation(async (...args) => {
      expect(inTransaction).toBe(false);
      allowed = false;
      return originalHttp(...args);
    });
    await expect(acquireArtifact(f.input)).rejects.toThrow(reason);
    expect(f.storage.putImmutable).not.toHaveBeenCalled();
    expect(f.repository.prepareAcquisition).not.toHaveBeenCalled();
    expect(f.repository.recordAcquisition).not.toHaveBeenCalled();
  });

  it('rechecks authorization after a recovery download without erasing its intent', async () => {
    const f = fixture();
    f.storage.putImmutable.mockRejectedValueOnce(new Error('Pre-upload interruption'));
    await expect(acquireArtifact(f.input)).rejects.toThrow('Pre-upload interruption');
    const originalHttp = f.http.getMockImplementation();
    f.http.mockImplementation(async (...args) => {
      f.repository.withAuthorizedAcquisition.mockRejectedValue(new Error('Retention revoked during recovery'));
      return originalHttp(...args);
    });
    await expect(acquireArtifact(f.input)).rejects.toThrow('Retention revoked during recovery');
    expect(f.storage.putImmutable).toHaveBeenCalledTimes(1);
    expect(f.intents.size).toBe(1);
    expect(f.objects.size).toBe(0);
    expect(f.rows.size).toBe(0);
  });

  it('never uploads if committing the durable intent fails', async () => {
    const f = fixture();
    f.repository.withAuthorizedAcquisition.mockImplementationOnce(async (_input, callback) => callback())
      .mockImplementationOnce(async (_input, callback) => {
        await callback();
        f.intents.clear();
        throw new Error('Preparation commit failed');
      });
    await expect(acquireArtifact(f.input)).rejects.toThrow('Preparation commit failed');
    expect(f.storage.putImmutable).not.toHaveBeenCalled();
    expect(f.repository.recordAcquisition).not.toHaveBeenCalled();
    expect(f.intents.size).toBe(0);
  });

  it('fails closed on Storage read failures instead of downloading the source again', async () => {
    const f = fixture();
    f.repository.recordAcquisition.mockRejectedValueOnce(new Error('Post-upload interruption'));
    await expect(acquireArtifact(f.input)).rejects.toThrow('Post-upload interruption');
    f.storage.getIfExists.mockRejectedValue(new Error('Storage permission denied'));
    await expect(acquireArtifact(f.input)).rejects.toThrow('Storage permission denied');
    expect(f.http).toHaveBeenCalledTimes(1);
    expect(f.rows.size).toBe(0);
  });

  it('rejects a corrupted stored original without redownloading or completing its intent', async () => {
    const f = fixture();
    f.repository.recordAcquisition.mockRejectedValueOnce(new Error('Post-upload interruption'));
    await expect(acquireArtifact(f.input)).rejects.toThrow('Post-upload interruption');
    f.storage.getIfExists.mockResolvedValue(Buffer.from('corrupted'));
    await expect(acquireArtifact(f.input)).rejects.toMatchObject({ code: 'INVALID_ORIGINAL' });
    expect(f.http).toHaveBeenCalledTimes(1);
    expect(f.rows.size).toBe(0);
  });

  it('rejects forbidden retention before downloading', async () => {
    const f = fixture();
    f.input.source.retentionAllowed = false;
    await expect(acquireArtifact(f.input)).rejects.toMatchObject({ code: 'RETENTION_FORBIDDEN' });
    expect(f.http).not.toHaveBeenCalled();
    expect(f.storage.putImmutable).not.toHaveBeenCalled();
  });

  it('checks retention in the repository before any HTTP or Storage request', async () => {
    const f = fixture();
    f.repository.withAuthorizedAcquisition.mockRejectedValue(new Error('Source registry forbids retention'));
    await expect(acquireArtifact(f.input)).rejects.toThrow('Source registry forbids retention');
    expect(f.http).not.toHaveBeenCalled();
    expect(f.storage.assertPrivateLocal).not.toHaveBeenCalled();
    expect(f.repository.recordAcquisition).not.toHaveBeenCalled();
  });

  it('rejects a remote or public storage destination before downloading', async () => {
    const f = fixture();
    f.storage.assertPrivateLocal.mockRejectedValue(new Error('Local private storage required'));
    await expect(acquireArtifact(f.input)).rejects.toThrow('Local private storage required');
    expect(f.http).not.toHaveBeenCalled();
  });

  it.each([undefined, NaN, new Date(), { missing: undefined }, Array(1)])('rejects lossy JSON acquisition context %#', async (context) => {
    const f = fixture();
    await expect(acquireArtifact({ ...f.input, context: { nested: context } })).rejects.toMatchObject({ code: 'INVALID_CONTEXT' });
    expect(f.http).not.toHaveBeenCalled();
  });

  it('rejects invalid bytes before storage or SQL', async () => {
    const f = fixture();
    f.http.mockResolvedValue({ bytes: 'text', byteLength: 4, mediaType: 'text/plain' });
    await expect(acquireArtifact(f.input)).rejects.toMatchObject({ code: 'INVALID_DOWNLOAD' });
    expect(f.storage.putImmutable).not.toHaveBeenCalled();
    expect(f.repository.recordAcquisition).not.toHaveBeenCalled();
  });
});

describe('artifact repository transaction lifecycle', () => {
  function database() {
    let authorized = true;
    let transaction = false;
    let staged;
    let durable;
    const client = {
      release: vi.fn(),
      query: vi.fn(async (sql, values = []) => {
        if (sql === 'BEGIN') { transaction = true; return { rows: [] }; }
        if (sql === 'COMMIT') { durable = staged ?? durable; staged = undefined; transaction = false; return { rows: [] }; }
        if (sql === 'ROLLBACK') { staged = undefined; transaction = false; return { rows: [] }; }
        if (sql.includes('pg_advisory_')) return { rows: [] };
        if (sql.includes('FROM catalogo_ops.tasks')) return { rows: [{ run_id: 'run-1', status: authorized ? 'running' : 'cancelled' }] };
        if (sql.includes('FROM catalogo_ops.runs')) return { rows: [{ status: 'running' }] };
        if (sql.includes('catalogo_ops.lock_acquisition_source')) return { rows: [] };
        if (sql.includes('SELECT record FROM bronze.acquisition_intents')) return { rows: durable ? [{ record: durable }] : [] };
        if (sql.includes('JOIN bronze.artifacts')) return { rows: [] };
        if (sql.includes('INSERT INTO bronze.acquisition_intents')) { staged = structuredClone(values[4]); return { rows: [] }; }
        throw new Error(`Unexpected SQL: ${sql}`);
      }),
    };
    const pool = { options: { connectionString: LOCAL_DATABASE_URL }, connect: vi.fn(async () => client) };
    return { repository: new ArtifactRepository(pool), client, durable: () => durable, transaction: () => transaction, cancel: () => { authorized = false; } };
  }

  it('commits a recovery intent before upload and preserves it after finalization rollback', async () => {
    const f = fixture();
    const db = database();
    const originalHttp = f.http.getMockImplementation();
    f.http.mockImplementation(async (...args) => {
      expect(db.transaction()).toBe(false);
      return originalHttp(...args);
    });
    f.storage.putImmutable.mockImplementation(async () => {
      expect(db.transaction()).toBe(true);
      expect(db.durable().artifact.sha256).toBe(acquisitionHash(f.bytes));
      throw new Error('Interrupted upload');
    });
    await expect(acquireArtifact({ ...f.input, repository: db.repository })).rejects.toThrow('Interrupted upload');
    expect(db.durable()).toBeDefined();
    expect(db.transaction()).toBe(false);
    expect(db.client.release).toHaveBeenCalledOnce();
    expect(db.client.query.mock.calls.at(-1)[0]).toContain('pg_advisory_unlock');
  });

  it('rejects a cancelled task before issuing any Storage or HTTP request', async () => {
    const f = fixture();
    const db = database();
    db.cancel();
    await expect(acquireArtifact({ ...f.input, repository: db.repository })).rejects.toThrow('cancelled task');
    expect(f.http).not.toHaveBeenCalled();
    expect(f.storage.assertPrivateLocal).not.toHaveBeenCalled();
    expect(db.client.release).toHaveBeenCalledOnce();
    expect(db.transaction()).toBe(false);
  });

  it('rolls back and releases the session lock after cancellation during HTTP', async () => {
    const f = fixture();
    const db = database();
    const originalHttp = f.http.getMockImplementation();
    f.http.mockImplementation(async (...args) => {
      expect(db.transaction()).toBe(false);
      db.cancel();
      return originalHttp(...args);
    });
    await expect(acquireArtifact({ ...f.input, repository: db.repository })).rejects.toThrow('cancelled task');
    expect(db.durable()).toBeUndefined();
    expect(f.storage.putImmutable).not.toHaveBeenCalled();
    expect(db.client.release).toHaveBeenCalledOnce();
    expect(db.transaction()).toBe(false);
  });
});
