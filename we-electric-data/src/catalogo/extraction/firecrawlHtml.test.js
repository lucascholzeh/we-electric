import { describe, it, expect, vi } from 'vitest';
import { deriveFirecrawlHtml, firecrawlHtmlPayload, validateFirecrawlHtmlPayload, firecrawlHtmlEnvelope,
  firecrawlHtmlPath, persistFirecrawlHtml, FIRECRAWL_HTML_IMAGE, FIRECRAWL_HTML_BUILD } from './firecrawlHtml.js';
import { canonicalJson, extractionHash } from './persist.js';
import { HTML_LIMITS } from './htmlSchema.js';

const id = '00000000-0000-4000-8000-000000000001';
const derivedId = '00000000-0000-4000-8000-000000000002';
const descriptor = { imageId: FIRECRAWL_HTML_IMAGE, buildInputsSha256: FIRECRAWL_HTML_BUILD };
function fixture(html = ' <p>Olá🙂</p>\n') {
  const response = { id, kind: 'response', sha256: 'a'.repeat(64) };
  const payload = firecrawlHtmlPayload({ responseArtifactId: id, responseSha256: response.sha256, extractorDescriptor: descriptor });
  const context = { contractVersion: 2, target: { sourceId: id, sourceKey: 'inmetro', url: 'https://target.example/doc/', usageTerms: 'Approved target terms' },
    provider: { sourceId: derivedId, sourceKey: 'firecrawl', url: 'https://api.firecrawl.dev/v2/scrape', usageTerms: 'Approved provider terms' }, authorizationId: id };
  const record = { context, artifact: { sha256: response.sha256 } };
  const replay = { artifactId: id, contractVersion: 2, statusCode: 200,
    payload: { success: true, data: { rawHtml: html, markdown: 'Must not parse', metadata: { statusCode: 200, contentType: 'text/html; charset=utf-8', sourceURL: context.target.url } } } };
  const inventory = { sources: [{ id: 'inmetro', allowedHosts: ['target.example'], allowedPathPrefixes: ['/doc/'] }] };
  return { response, payload, record, replay, inventory };
}
function result(input) {
  return { schemaVersion: 1, parser: { name: 'cheerio', version: '1.2.0' }, input: { sha256: input.manifest.htmlSha256, byteLength: input.bytes.length },
    document: { encoding: 'utf-8', offsetUnit: 'utf16-code-unit', textLength: input.manifest.textLength },
    nodes: [{ index: 0, parent: null, type: 'text', path: [0], locator: { startOffset: 0, endOffset: 1 }, value: ' ' }], links: [], tables: [] };
}

describe('Firecrawl HTML closed bridge', () => {
  it('uses exactly rawHtml, preserving UTF-8 bytes, whitespace, target/provider and UTF-16 length', () => {
    const f = fixture(); const input = deriveFirecrawlHtml(f);
    expect(input.bytes.toString('utf8')).toBe(f.replay.payload.data.rawHtml);
    expect(input.manifest.textLength).toBe(f.replay.payload.data.rawHtml.length);
    expect(input.manifest.byteLength).toBe(input.bytes.length);
    expect(input.manifest.target).toEqual(f.record.context.target);
    expect(input.manifest.provider).toEqual(f.record.context.provider);
    expect(input.manifest.field).toBe('$.data.rawHtml');
    expect(input.bytes.toString()).not.toContain('Must not parse');
    expect(input.bytes.toString()).not.toContain('"success"');
  });
  it('derives identity without a run, with canonical fixed JSONPath and empty options', () => {
    const f = fixture();
    expect(f.payload.bridgeKey).toBe(extractionHash(canonicalJson({ version: 1, responseArtifactId: id, responseSha256: f.response.sha256, field: '$.data.rawHtml' })));
    expect(validateFirecrawlHtmlPayload(f.payload, descriptor)).toEqual(f.payload);
    for (const mutation of [{ options: { url: 'https://evil.example/' } }, { field: '$.data.markdown' }, { runId: id }, { contractVersion: 2 }, { bridgeKey: 'b'.repeat(64) }, { extractionKey: 'c'.repeat(64) }]) {
      expect(() => validateFirecrawlHtmlPayload({ ...f.payload, ...mutation }, descriptor)).toThrow('INVALID_EXTRACTION_TASK');
    }
    expect(() => validateFirecrawlHtmlPayload(f.payload, { ...descriptor, imageId: 'other' })).toThrow();
  });
  it.each([null, undefined, 1, {}, [], '', '  \t\r\n', '\uD800', '\uDC00', 'a\uD800b', '\uDC00\uD800'])('rejects rawHtml %j', (html) => {
    const f = fixture(); f.replay.payload.data.rawHtml = html;
    expect(() => deriveFirecrawlHtml(f)).toThrow('FIRECRAWL_HTML_INVALID');
  });
  it.each([199, 300, 301, 400, 500, '200', null])('rejects upstream status %j', (status) => {
    const f = fixture(); f.replay.payload.data.metadata.statusCode = status;
    expect(() => deriveFirecrawlHtml(f)).toThrow();
  });
  it.each([200, 201, 299, 304])('accepts captured successful upstream status %i', (status) => {
    const f = fixture(); f.replay.payload.data.metadata.statusCode = status;
    expect(deriveFirecrawlHtml(f).bytes.length).toBeGreaterThan(0);
  });
  it.each(['application/json', 'text/plain', null, '', 'application/xhtml+xml'])('rejects content type %j', (contentType) => {
    const f = fixture(); f.replay.payload.data.metadata.contentType = contentType;
    expect(() => deriveFirecrawlHtml(f)).toThrow();
  });
  it.each(['https://evil.example/doc/', 'https://target.example/other/', 'http://target.example/doc/', '/doc/', 'https://target.example/doc/?changed=1', 'https://u:p@target.example/doc/'])('rejects URL %s offline', (url) => {
    const f = fixture(); f.replay.payload.data.metadata.sourceURL = url;
    expect(() => deriveFirecrawlHtml(f)).toThrow();
  });
  it('checks both metadata URLs when present and requires at least one', () => {
    const f = fixture(); f.replay.payload.data.metadata.url = 'https://evil.example/doc/';
    expect(() => deriveFirecrawlHtml(f)).toThrow();
    delete f.replay.payload.data.metadata.url; delete f.replay.payload.data.metadata.sourceURL;
    expect(() => deriveFirecrawlHtml(f)).toThrow();
  });
  it('rejects JSON envelope/markdown fallback, version1 and mismatched response identity', () => {
    for (const mutate of [(f) => { f.replay.payload.success = false; }, (f) => { f.replay.payload.data = []; },
      (f) => { delete f.replay.payload.data.rawHtml; }, (f) => { f.replay.contractVersion = 1; },
      (f) => { f.record.context.contractVersion = 1; }, (f) => { f.replay.statusCode = 429; },
      (f) => { f.response.sha256 = 'b'.repeat(64); }, (f) => { f.replay.artifactId = derivedId; }]) {
      const f = fixture(); mutate(f); expect(() => deriveFirecrawlHtml(f)).toThrow();
    }
  });
  it('enforces 50 MiB on UTF-8 bytes rather than string length', () => {
    expect(deriveFirecrawlHtml(fixture('x'.repeat(HTML_LIMITS.inputBytes))).bytes.length).toBe(HTML_LIMITS.inputBytes);
    expect(() => deriveFirecrawlHtml(fixture('á'.repeat(HTML_LIMITS.inputBytes / 2 + 1)))).toThrow('PARSER_INPUT_LIMIT');
  });
  it('produces the canonical closed extraction envelope and validates input references', () => {
    const f = fixture(); const input = deriveFirecrawlHtml(f);
    const encoded = firecrawlHtmlEnvelope(f.payload, { id: derivedId }, input.manifest, result(input));
    expect(encoded.envelope.derivedArtifactId).toBe(derivedId);
    expect(encoded.envelope.extractionKey).toBe(f.payload.extractionKey);
    expect(encoded.bytes.toString()).toBe(canonicalJson(encoded.envelope));
    const invalid = result(input); invalid.document.textLength++;
    expect(() => firecrawlHtmlEnvelope(f.payload, { id: derivedId }, input.manifest, invalid)).toThrow('PARSER_INVALID_RESULT');
    expect(firecrawlHtmlPath(f.payload, input.manifest)).toBe(`firecrawl-html/${f.payload.bridgeKey}/${input.manifest.htmlSha256}.html`);
  });
});

function hostFixture() {
  const f = fixture();
  const raw = Buffer.from(JSON.stringify(f.replay.payload));
  f.response = { ...f.response, sha256: extractionHash(raw), storage_bucket: 'catalogo-artifacts', storage_path: 'response/raw', byte_length: raw.length };
  f.record = { ...f.record, artifact: { sha256: f.response.sha256 }, http: { statusCode: 200 } };
  f.payload = firecrawlHtmlPayload({ responseArtifactId: id, responseSha256: f.response.sha256, extractorDescriptor: descriptor });
  const input = deriveFirecrawlHtml(f);
  const state = { record: f.record, response: f.response, derived: null, child: null, manifest: null };
  const objects = new Map([[f.response.storage_path, raw]]);
  let allowed = true;
  const repository = {
    withExtractionLock: async (_key, callback) => callback(),
    withAuthorizedHtml: vi.fn(async (_input, callback) => { if (!allowed) throw new Error('revoked'); return callback(state); }),
    recordDerived: vi.fn(async (manifest) => { state.manifest = manifest; state.derived = { id: derivedId }; return state.derived; }),
    recordExtraction: vi.fn(async ({ sha256, byteLength }) => { state.child = { id: id, kind: 'extraction', storage_bucket: 'catalogo-artifacts',
      storage_path: `extractions/${derivedId}/${f.payload.extractionKey}.json`, sha256, byte_length: byteLength }; return state.child; }),
  };
  const storage = {
    getIfExists: vi.fn(async ({ path, sha256 }) => { const bytes = objects.get(path) ?? null; if (bytes !== null && extractionHash(bytes) !== sha256) throw new Error('corrupt'); return bytes; }),
    putImmutable: vi.fn(async ({ path, bytes }) => { const old = objects.get(path); if (old && !old.equals(bytes)) throw new Error('conflict'); objects.set(path, bytes); }),
  };
  const runner = vi.fn(async ({ bytes }) => { expect(bytes.equals(input.bytes)).toBe(true); return result(input); });
  return { ...f, input, state, objects, repository, storage, runner, revoke: () => { allowed = false; },
    args: { lease: {}, payload: f.payload, approvedDescriptor: descriptor, repository, storage, inventory: f.inventory, runner } };
}

describe('Firecrawl HTML persistence and recovery', () => {
  it('creates exactly two objects, reuses a complete child without runner and still reads raw', async () => {
    const f = hostFixture();
    expect((await persistFirecrawlHtml(f.args)).reused).toBe(false);
    expect((await persistFirecrawlHtml(f.args)).reused).toBe(true);
    expect(f.runner).toHaveBeenCalledTimes(1);
    expect(f.objects.size).toBe(3);
    expect(f.storage.getIfExists.mock.calls.filter(([object]) => object.path === 'response/raw')).toHaveLength(3);
  });
  it('recreates missing child/derived objects from authorized raw with original IDs', async () => {
    const f = hostFixture(); const first = await persistFirecrawlHtml(f.args);
    f.objects.delete(f.state.child.storage_path); f.objects.delete(firecrawlHtmlPath(f.payload, f.input.manifest));
    const second = await persistFirecrawlHtml(f.args);
    expect(second.id).toBe(first.id); expect(f.runner).toHaveBeenCalledTimes(2);
    expect(f.state.derived.id).toBe(derivedId);
  });
  it.each(['missing', 'corrupt'])('rejects %s raw even when a complete child exists', async (kind) => {
    const f = hostFixture(); await persistFirecrawlHtml(f.args);
    if (kind === 'missing') f.objects.delete('response/raw'); else f.objects.set('response/raw', Buffer.from('bad'));
    await expect(persistFirecrawlHtml(f.args)).rejects.toThrow();
    expect(f.runner).toHaveBeenCalledTimes(1);
  });
  it('recovers after upload then SQL failure using immutable objects', async () => {
    const f = hostFixture(); f.repository.recordExtraction.mockRejectedValueOnce(new Error('SQL failure'));
    await expect(persistFirecrawlHtml(f.args)).rejects.toThrow('SQL failure');
    expect((await persistFirecrawlHtml(f.args)).reused).toBe(false);
    expect(f.objects.size).toBe(3); expect(f.runner).toHaveBeenCalledTimes(2);
  });
  it('blocks revocation during parsing before extraction upload', async () => {
    const f = hostFixture(); f.runner.mockImplementationOnce(async () => { f.revoke(); return result(f.input); });
    await expect(persistFirecrawlHtml(f.args)).rejects.toThrow('revoked');
    expect(f.repository.recordExtraction).not.toHaveBeenCalled(); expect(f.objects.size).toBe(2);
  });
  it('rejects corrupt child instead of silently overwriting', async () => {
    const f = hostFixture(); await persistFirecrawlHtml(f.args);
    f.objects.set(f.state.child.storage_path, Buffer.from('bad'));
    await expect(persistFirecrawlHtml(f.args)).rejects.toThrow('corrupt'); expect(f.runner).toHaveBeenCalledTimes(1);
  });
});
