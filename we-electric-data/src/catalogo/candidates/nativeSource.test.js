import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { nativeSourceFixture } from '../../../scripts/fixtures/nativeSource.mjs';
import { extractionHash } from '../extraction/persist.js';
import { verifyNativeSource } from './nativeSource.js';

describe('native manufacturer proof before private byte I/O', () => {
  it('reaches byte verification only after complete metadata, and refuses corrupt original bytes', async () => {
    const f = await nativeSourceFixture(), storage = { get: vi.fn(async ({ path }) => path === f.lineage.extraction.storage_path ? f.extractionBytes : Buffer.from('corrupt')) };
    expect(extractionHash(f.extractionBytes)).toBe(f.contract.source.extractionSha256);
    await expect(verifyNativeSource({ ...f, storage })).rejects.toThrow('DOCUMENTARY_SOURCE_CHAIN_INVALID');
    expect(storage.get).toHaveBeenCalledTimes(2);
  });
  it('compares equivalent ISO publication timestamps without converting unknown values to dates', async () => {
    const f = await nativeSourceFixture(), storage = { get: vi.fn(async () => Buffer.from('corrupt')) };
    f.lineage.intent.record.artifact.publishedAt = '2013-02-01T00:00:00.000Z';
    f.lineage.original.published_at = f.lineage.extraction.published_at = '2013-02-01T00:00:00+00:00';
    await expect(verifyNativeSource({ ...f, storage })).rejects.toThrow('DOCUMENTARY_SOURCE_CHAIN_INVALID');
    expect(storage.get).toHaveBeenCalledTimes(2);
    storage.get.mockClear();
    f.lineage.intent.record.artifact.publishedAt = 'invalid';
    await expect(verifyNativeSource({ ...f, storage })).rejects.toThrow('DOCUMENTARY_SOURCE_CHAIN_INVALID');
    expect(storage.get).not.toHaveBeenCalled();
  });
  const mutations = {
    derived: (f) => { f.lineage.original.kind = 'derived'; },
    parent: (f) => { f.lineage.original.parent_id = randomUUID(); },
    source: (f) => { f.lineage.source.kind = 'inmetro'; },
    retention: (f) => { f.lineage.source.retention_allowed = false; },
    terms: (f) => { f.lineage.source.terms = 'changed'; },
    url: (f) => { f.lineage.original.source_url = 'https://example.org'; },
    finalUrl: (f) => { f.lineage.intent.record.http.finalUrl = 'https://example.org'; },
    redirect: (f) => { f.lineage.intent.record.http.redirects = [{ url: 'https://example.org', statusCode: 301 }]; },
    context: (f) => { f.lineage.intent.record.context.documentType = 'owner_manual_pdf'; },
    nativeGrantClaim: (f) => { f.lineage.intent.response_authorization_id = randomUUID(); },
    byteLength: (f) => { f.lineage.original.byte_length++; },
    descriptor: (f) => { f.extractorDescriptor = { ...f.extractorDescriptor, version: 'other' }; },
    cancelledAcquire: (f) => { f.lineage.acquisitionTask.status = 'cancelled'; },
    cancelledExtract: (f) => { f.lineage.extractionTask.status = 'cancelled'; },
    cancelledRun: (f) => { f.lineage.runs[1].status = 'cancelled'; },
    taskPayload: (f) => { f.lineage.extractionTask.payload.options = { guessed: true }; },
    responseContext: (f) => { f.lineage.acquisitionTask.payload.format = 'firecrawl_pdf'; },
    recordDigest: (f) => { f.lineage.intent.record.artifact.sha256 = 'a'.repeat(64); },
    provenance: (f) => { f.lineage.original.provenance_status = 'incomplete'; },
  };
  it.each(Object.keys(mutations))('blocks changed %s before Storage', async (kind) => {
    const f = await nativeSourceFixture(), storage = { get: vi.fn() };
    mutations[kind](f);
    await expect(verifyNativeSource({ ...f, storage })).rejects.toThrow();
    expect(storage.get).not.toHaveBeenCalled();
  });
});
