import { describe, it, expect, vi } from 'vitest';
import { canonicalJson, descriptorFromManifest, extractionPayload, extractionHash, extractionPath,
  extractionEnvelope, persistExtraction, validateExtractionPayload, validateExtractionChild } from './persist.js';

const descriptor = { id: 'fixture-pdf-text', version: '6.5.438', validatorVersion: 1, imageId: 'sha256:' + '1'.repeat(64),
  buildInputsSha256: '2'.repeat(64), outputContractVersion: 1 };
const bytes = Buffer.from('synthetic original');
const original = { id: '11111111-1111-4111-8111-111111111111', source_id: '22222222-2222-4222-8222-222222222222',
  kind: 'original', sha256: extractionHash(bytes), byte_length: bytes.length, storage_bucket: 'catalogo-artifacts',
  storage_path: 'originals/fixture.pdf', media_type: 'application/pdf', usage_terms: 'Reviewed fixture',
  provenance_status: 'incomplete', source_url: 'https://example.org/source.pdf', edition: '2013', document_date: null, published_at: null };
const payload = extractionPayload({ originalArtifactId: original.id, inputSha256: original.sha256, extractorDescriptor: descriptor });
const result = () => ({ schemaVersion: 1, parser: { name: 'pdfjs', version: '6.5.438' },
  input: { sha256: original.sha256, byteLength: bytes.length }, pages: [{ pageNumber: 1, view: [0, 0, 100, 100], rotate: 0,
    userUnit: 1, viewport: { width: 100, height: 100, transform: [1, 0, 0, -1, 0, 100], scale: 1, rotation: 0 }, items: [] }] });
function fixture() {
  let child;
  const objects = new Map([[original.storage_path, bytes]]);
  const repository = { withExtractionLock: vi.fn(async (_key, cb) => cb()),
    withAuthorizedExtraction: vi.fn(async (_ctx, cb) => cb(original)), assertLiveLease: vi.fn(async () => {}),
    findExtraction: vi.fn(async () => child), recordExtraction: vi.fn(async (input) => {
      child = { ...original, id: 'child', parent_id: original.id, kind: 'extraction', media_type: 'application/json',
        storage_path: extractionPath(payload), sha256: input.sha256, byte_length: input.byteLength };
      return child;
    }) };
  const storage = { get: vi.fn(async ({ path, sha256 }) => {
    const data = objects.get(path);
    if (!data || extractionHash(data) !== sha256) throw new Error('Storage unavailable or corrupt');
    return data;
  }), putImmutable: vi.fn(async ({ path, bytes: value }) => {
    if (objects.has(path) && !objects.get(path).equals(value)) throw new Error('Immutable bytes differ');
    objects.set(path, value);
  }) };
  const runner = vi.fn(async () => result());
  const input = { lease: {}, payload, approvedDescriptor: descriptor, repository, storage, runner };
  return { ...input, input, objects };
}

describe('deterministic extraction identity and envelope', () => {
  it('sorts recursive UTF-16 object keys and preserves arrays without whitespace', () => {
    expect(canonicalJson({ z: 1, a: { z: 2, a: [3, 1] } })).toBe('{"a":{"a":[3,1],"z":2},"z":1}');
    expect(extractionPayload({ extractorDescriptor: descriptor, inputSha256: original.sha256, originalArtifactId: original.id })).toEqual(payload);
  });
  it.each([undefined, NaN, Infinity, 1n, new Date(), Array(2), { a: undefined }, { toJSON() { return {}; } }])('rejects non-JSON and volatile values %#', (value) => {
    expect(() => canonicalJson(value)).toThrow();
  });
  it('rejects cyclic and symbolic objects', () => {
    const value = {}; value.self = value;
    expect(() => canonicalJson(value)).toThrow();
    expect(() => canonicalJson({ [Symbol('x')]: 1 })).toThrow();
  });
  it('changes key for version, options and original, independent from result bytes', () => {
    for (const change of [{ originalArtifactId: '33333333-3333-4333-8333-333333333333' },
      { extractorDescriptor: { ...descriptor, validatorVersion: 2 } }, { options: { scale: 2 } }]) {
      expect(extractionPayload({ ...payload, ...change }).extractionKey).not.toBe(payload.extractionKey);
    }
    const first = extractionEnvelope(payload, original, result());
    const second = extractionEnvelope(payload, original, JSON.parse(JSON.stringify(result())));
    expect(second.bytes.equals(first.bytes)).toBe(true);
    expect(second.sha256).toBe(first.sha256);
    expect(first.bytes.toString()).not.toMatch(/acquired_at|run_id|elapsedMs|storage_path/);
  });
  it('rejects task extras, descriptor changes and options even with a recomputed key', () => {
    for (const candidate of [{ ...payload, command: 'arbitrary' }, extractionPayload({ ...payload, options: { scale: 2 } }),
      extractionPayload({ ...payload, extractorDescriptor: { ...descriptor, imageId: 'sha256:' + '0'.repeat(64) } }),
      { ...payload, extractionKey: '0'.repeat(64) }]) expect(() => validateExtractionPayload(candidate, descriptor)).toThrow();
  });
  it('requires the approved builder metadata and options', () => {
    const manifest = { schemaVersion: 1, imageId: descriptor.imageId, buildInputsSha256: descriptor.buildInputsSha256 };
    for (const change of [{ imageId: 'sha256:' + '0'.repeat(64) }, { buildInputs: [] }, { pdfOptions: {} }]) {
      expect(() => descriptorFromManifest({ ...manifest, ...change })).toThrow();
    }
  });
});

describe('extraction persistence and offline recovery', () => {
  it('persists validated canonical bytes then reuses without executing the parser', async () => {
    const f = fixture();
    expect(await persistExtraction(f.input)).toMatchObject({ parent_id: original.id, provenance_status: 'incomplete', reused: false });
    expect(await persistExtraction(f.input)).toMatchObject({ reused: true });
    expect(f.runner).toHaveBeenCalledOnce();
    expect(f.storage.putImmutable).toHaveBeenCalledOnce();
    expect(f.repository.recordExtraction).toHaveBeenCalledOnce();
    expect(f.repository.assertLiveLease).toHaveBeenCalled();
  });
  it('recovers an upload with no SQL child only when the repeated bytes match', async () => {
    const f = fixture();
    f.repository.recordExtraction.mockRejectedValueOnce(new Error('crash after upload'));
    await expect(persistExtraction(f.input)).rejects.toThrow('crash');
    expect(await persistExtraction(f.input)).toMatchObject({ reused: false });
    expect(f.runner).toHaveBeenCalledTimes(2);
    expect(f.storage.putImmutable).toHaveBeenCalledTimes(2);
  });
  it('rejects divergent output for the same key without replacing its object', async () => {
    const f = fixture();
    f.repository.recordExtraction.mockRejectedValueOnce(new Error('crash'));
    await expect(persistExtraction(f.input)).rejects.toThrow();
    const saved = f.objects.get(extractionPath(payload));
    const changed = result(); changed.pages[0].rotate = 90; changed.pages[0].viewport.rotation = 90;
    f.runner.mockResolvedValue(changed);
    await expect(persistExtraction(f.input)).rejects.toThrow('Immutable bytes differ');
    expect(f.objects.get(extractionPath(payload))).toBe(saved);
    expect(f.repository.recordExtraction).toHaveBeenCalledOnce();
  });
  it.each(['missing', 'corrupt', 'inaccessible'])('fails reuse for %s Storage without parser or repair', async (failure) => {
    const f = fixture();
    await persistExtraction(f.input);
    if (failure === 'missing') f.objects.delete(extractionPath(payload));
    else if (failure === 'corrupt') f.objects.set(extractionPath(payload), Buffer.from('corrupt'));
    else f.storage.get.mockRejectedValue(new Error('403'));
    await expect(persistExtraction(f.input)).rejects.toThrow();
    expect(f.runner).toHaveBeenCalledOnce();
    expect(f.storage.putImmutable).toHaveBeenCalledOnce();
  });
  it('rejects invalid output, extra volatile values and input hash mismatch before upload', async () => {
    for (const invalid of [{ invalid: true }, { ...result(), timestamp: 'now' }, { ...result(), pages: [{ ...result().pages[0], items: Array(2).fill({}) }] }]) {
      const f = fixture(); f.runner.mockResolvedValue(invalid);
      await expect(persistExtraction(f.input)).rejects.toThrow();
      expect(f.storage.putImmutable).not.toHaveBeenCalled();
    }
    const f = fixture(); f.storage.get.mockResolvedValue(Buffer.alloc(bytes.length));
    await expect(persistExtraction(f.input)).rejects.toMatchObject({ code: 'INPUT_HASH_MISMATCH' });
    expect(f.runner).not.toHaveBeenCalled();
  });
  it('does not insert after a lease expires during upload', async () => {
    const f = fixture(); f.repository.assertLiveLease.mockRejectedValue(new Error('expired'));
    await expect(persistExtraction(f.input)).rejects.toThrow('expired');
    expect(f.repository.recordExtraction).not.toHaveBeenCalled();
  });
  it('rejects reused metadata that promotes provenance or changes parent/document metadata', async () => {
    const f = fixture(); const child = await persistExtraction(f.input);
    for (const change of [{ parent_id: 'wrong' }, { source_id: 'wrong' }, { provenance_status: 'documented' },
      { usage_terms: 'changed' }, { edition: '2026' }, { sha256: 'invalid' }]) {
      expect(() => validateExtractionChild({ ...child, ...change }, original, payload)).toThrow();
    }
  });
});
