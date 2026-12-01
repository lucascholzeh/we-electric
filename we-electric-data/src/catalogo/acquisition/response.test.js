import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { persistFirecrawlResponse, recoverFirecrawlResponse, replayFirecrawlResponse } from './response.js';
import { acquisitionHash, canonical } from './persist.js';

function fixture(body = '{"success":true,"data":{"raw":"AQID"},"unknown":[1]}', statusCode = 200) {
  const intents = new Map(); const rows = new Map(); const objects = new Map();
  let authorized = true;
  const repository = {
    withArtifactLock: vi.fn(async (_key, callback) => callback()),
    withAuthorizedAcquisition: vi.fn(async (_authorization, callback) => {
      if (!authorized) throw new Error('Authorization revoked');
      return callback();
    }),
    readResponseIntent: vi.fn(async (key) => intents.get(key) ?? null),
    findIntent: vi.fn(async (key) => intents.get(key)?.record ?? null),
    prepareAcquisition: vi.fn(async (record) => intents.set(record.idempotencyKey, { record: structuredClone(record), status: 'prepared', artifact_id: null })),
    findAcquisition: vi.fn(async (key) => rows.get(key) ?? null),
    recordAcquisition: vi.fn(async (record) => {
      const id = randomUUID(); const row = { id, artifact_id: id, ...structuredClone(record) };
      rows.set(record.idempotencyKey, row);
      intents.get(record.idempotencyKey).status = 'completed'; intents.get(record.idempotencyKey).artifact_id = id;
      return row;
    }),
  };
  const storage = {
    assertPrivateLocal: vi.fn(async () => {}),
    getIfExists: vi.fn(async ({ path }) => objects.get(path) ?? null),
    putImmutable: vi.fn(async ({ path, bytes }) => objects.set(path, Buffer.from(bytes))),
  };
  const bytes = Buffer.isBuffer(body) ? body : Buffer.from(body);
  const capture = { bytes, byteLength: bytes.length, statusCode, receivedAt: '2026-11-16T10:00:00.000Z',
    endpoint: 'https://api.firecrawl.dev/v2/scrape', contractVersion: 1, headers: { contentType: 'application/json; charset=utf-8', date: null, retryAfter: null } };
  const input = { capture, credential: 'synthetic-in-memory-credential',
    targetSource: { id: randomUUID(), sourceKey: 'synthetic-target', usageTerms: 'Synthetic target terms', retentionAllowed: true },
    providerSource: { id: randomUUID(), sourceKey: 'firecrawl', usageTerms: 'Synthetic provider terms', retentionAllowed: true },
    targetUrl: 'https://target.example/doc/', task: { id: randomUUID(), runId: randomUUID() },
    attemptId: randomUUID(), reservationId: randomUUID(), authorizationId: randomUUID(), repository, storage };
  const key = acquisitionHash(Buffer.from(canonical({ kind: 'response', reservationId: input.reservationId })));
  return { input, repository, storage, intents, rows, objects, key,
    offline: { idempotencyKey: key, repository, storage }, revoke: () => { authorized = false; } };
}

describe('captured response persistence and offline replay', () => {
  it.each([100,199,300,399])('rejects HTTP %i, which cannot be a complete capture from A', async (status) => {
    const f = fixture('{}',status);
    await expect(persistFirecrawlResponse(f.input)).rejects.toMatchObject({ code:'INVALID_RESPONSE' });
    expect(f.repository.withArtifactLock).not.toHaveBeenCalled();
  });
  it.each([200,299,400,599])('accepts the complete capture HTTP boundary %i', async (status) => {
    const f = fixture('{}',status); expect((await persistFirecrawlResponse(f.input)).http.statusCode).toBe(status);
  });
  it.each([['{}',200],['not JSON',200],['',200],['{"success":false,"extra":9}',429],['server error',500]])('preserves exact complete bytes %j / HTTP %i before any JSON interpretation', async (body, status) => {
    const f = fixture(body, status);
    const saved = await persistFirecrawlResponse(f.input);
    expect(saved.artifact).toMatchObject({ kind: 'response', sourceId: f.input.providerSource.id,
      byteLength: Buffer.byteLength(body), sha256: acquisitionHash(Buffer.from(body)), provenanceStatus: 'incomplete',
      edition: null, documentDate: null, publishedAt: null, acquiredAt: f.input.capture.receivedAt });
    expect(f.objects.get(saved.artifact.storagePath)).toEqual(Buffer.from(body));
    expect(saved.http).toMatchObject({ statusCode: status, redirects: [], finalUrl: f.input.capture.endpoint });
    expect(f.repository.prepareAcquisition.mock.invocationCallOrder[0]).toBeLessThan(f.storage.putImmutable.mock.invocationCallOrder[0]);
  });

  it('copies bytes and metadata before the first await', async () => {
    const f = fixture();
    const expected = Buffer.from(f.input.capture.bytes);
    f.repository.withArtifactLock.mockImplementationOnce(async (_key, callback) => {
      f.input.capture.bytes.fill(0); f.input.capture.headers.contentType = 'image/png';
      f.input.targetSource.usageTerms = 'Changed';
      return callback();
    });
    const saved = await persistFirecrawlResponse(f.input);
    expect(f.objects.get(saved.artifact.storagePath)).toEqual(expected);
    expect(saved.artifact.mediaType).toBe('application/json');
    expect(saved.context.target.usageTerms).toBe('Synthetic target terms');
  });

  it('reuses a reservation without replacing metadata, bytes or context', async () => {
    const f = fixture(); const saved = await persistFirecrawlResponse(f.input);
    expect((await persistFirecrawlResponse(f.input)).reused).toBe(true);
    expect(f.storage.putImmutable).toHaveBeenCalledTimes(1);
    const mutations = [
      { capture: { ...f.input.capture, statusCode: 500 } },
      { capture: { ...f.input.capture, bytes: Buffer.from('{}'), byteLength: 2 } },
      { authorizationId: randomUUID() }, { task: { ...f.input.task, id: randomUUID() } },
      { targetUrl: 'https://target.example/other/' },
      { targetSource: { ...f.input.targetSource, usageTerms: 'Changed terms' } },
    ];
    for (const change of mutations) await expect(persistFirecrawlResponse({ ...f.input, ...change })).rejects.toMatchObject({ code: 'ACQUISITION_CONFLICT' });
    expect(f.rows.size).toBe(1); expect(f.rows.get(f.key).id).toBe(saved.id);
  });

  it.each(['bytes','url','targetTerms','providerTerms','sourceKey','header','extraMetadata','quotedCredential'])('rejects literal secret in %s with constant diagnostics before lock/intent/upload', async (location) => {
    const f = fixture(); let credential = f.input.credential;
    if (location === 'quotedCredential') { credential = 'quote"slash\\key'; f.input.credential = credential; f.input.targetSource.usageTerms = credential; }
    if (location === 'bytes') { f.input.capture.bytes = Buffer.from(credential); f.input.capture.byteLength = credential.length; }
    if (location === 'url') f.input.targetUrl += credential;
    if (location === 'targetTerms') f.input.targetSource.usageTerms += credential;
    if (location === 'providerTerms') f.input.providerSource.usageTerms += credential;
    if (location === 'sourceKey') f.input.targetSource.sourceKey += credential;
    if (location === 'header') f.input.capture.headers.date = credential;
    if (location === 'extraMetadata') f.input.capture.forbidden = { nested: credential };
    const error = await persistFirecrawlResponse(f.input).catch((failure) => failure);
    expect(error.code).toBe('RESPONSE_SECRET_DETECTED'); expect(error.message).toBe('RESPONSE_SECRET_DETECTED');
    expect(Object.hasOwn(error, 'cause')).toBe(false);
    expect(f.repository.withArtifactLock).not.toHaveBeenCalled();
    expect(f.repository.prepareAcquisition).not.toHaveBeenCalled(); expect(f.storage.putImmutable).not.toHaveBeenCalled();
  });

  it.each([undefined,'','a b','\nkey','é'])('requires the same in-memory credential restrictions as capture A (%j)', async (credential) => {
    const f = fixture(); await expect(persistFirecrawlResponse({ ...f.input, credential })).rejects.toMatchObject({ code: 'INVALID_CREDENTIAL' });
    expect(f.repository.withArtifactLock).not.toHaveBeenCalled();
  });

  it.each(['length','partial','headers','version','endpoint','status','date','source','retention','url'])('rejects invalid capture %s before persistence', async (mutation) => {
    const f = fixture();
    if (mutation === 'length') f.input.capture.byteLength++;
    if (mutation === 'partial') f.input.capture.partial = true;
    if (mutation === 'headers') f.input.capture.headers.authorization = 'forbidden';
    if (mutation === 'version') f.input.capture.contractVersion = 3;
    if (mutation === 'endpoint') f.input.capture.endpoint += '/other';
    if (mutation === 'status') f.input.capture.statusCode = 600;
    if (mutation === 'date') f.input.capture.receivedAt = 'invalid';
    if (mutation === 'source') f.input.providerSource.id = f.input.targetSource.id;
    if (mutation === 'retention') f.input.targetSource.retentionAllowed = false;
    if (mutation === 'url') f.input.targetUrl = 'https://user:pass@target.example/doc/';
    await expect(persistFirecrawlResponse(f.input)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
    expect(f.repository.prepareAcquisition).not.toHaveBeenCalled(); expect(f.storage.putImmutable).not.toHaveBeenCalled();
  });

  it('uses octet-stream for unapproved content types', async () => {
    const f = fixture(); f.input.capture.headers.contentType = 'image/png';
    expect((await persistFirecrawlResponse(f.input)).artifact.mediaType).toBe('application/octet-stream');
  });

  it.each(['prepare','upload','finalize'])('recovers safely after %s failure without transport or new attempt', async (stage) => {
    const f = fixture();
    const method = stage === 'prepare' ? f.repository.prepareAcquisition : stage === 'upload' ? f.storage.putImmutable : f.repository.recordAcquisition;
    method.mockRejectedValueOnce(new Error('Synthetic interruption'));
    await expect(persistFirecrawlResponse(f.input)).rejects.toThrow('Synthetic interruption');
    if (stage === 'prepare') {
      expect(f.intents.size).toBe(0); expect(f.objects.size).toBe(0);
      await expect(recoverFirecrawlResponse(f.offline)).rejects.toMatchObject({ code: 'RESPONSE_INTENT_MISSING' });
    } else {
      expect(f.intents.get(f.key).status).toBe('prepared');
      await expect(replayFirecrawlResponse(f.offline)).rejects.toMatchObject({ code: 'RESPONSE_NOT_COMPLETED' });
      if (stage === 'upload') {
        await expect(recoverFirecrawlResponse(f.offline)).rejects.toMatchObject({ code: 'RESPONSE_BYTES_MISSING' });
        expect(f.intents.get(f.key).status).toBe('prepared'); expect(f.storage.putImmutable).toHaveBeenCalledTimes(1);
      } else expect((await recoverFirecrawlResponse(f.offline)).reused).toBe(false);
    }
    await persistFirecrawlResponse(f.input);
    expect(f.rows.size).toBe(1); expect(f.intents.get(f.key).status).toBe('completed');
    expect((await replayFirecrawlResponse(f.offline)).payload.data.raw).toBe('AQID');
  });

  it.each(['corrupt','missing','revoked'])('blocks replay/recovery of %s evidence', async (mutation) => {
    const f = fixture(); await persistFirecrawlResponse(f.input);
    if (mutation === 'corrupt') f.objects.set([...f.objects.keys()][0], Buffer.from('invalid'));
    if (mutation === 'missing') f.objects.clear();
    if (mutation === 'revoked') f.revoke();
    for (const fn of [recoverFirecrawlResponse,replayFirecrawlResponse]) await expect(fn(f.offline)).rejects.toThrow();
    expect(f.storage.putImmutable).toHaveBeenCalledTimes(1);
  });

  it('revalidates the exact intent after preliminary metadata loading', async () => {
    const f = fixture(); await persistFirecrawlResponse(f.input);
    const old = structuredClone(f.intents.get(f.key));
    f.repository.readResponseIntent.mockResolvedValueOnce(old).mockImplementationOnce(async () => ({ ...old, status: 'prepared' }));
    await expect(replayFirecrawlResponse(f.offline)).rejects.toMatchObject({ code: 'RESPONSE_NOT_COMPLETED' });
  });
});
