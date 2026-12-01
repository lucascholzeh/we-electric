import { describe, it, expect, vi } from 'vitest';
import { decodeCanonicalPdfBase64, deriveFirecrawlPdf, firecrawlPdfPayload, validateFirecrawlPdfPayload,
  firecrawlPdfEnvelope, firecrawlPdfPath, persistFirecrawlPdf } from './firecrawlPdf.js';
import { canonicalJson, extractionHash } from './persist.js';
import { firecrawlHtmlPayload } from './firecrawlHtml.js';
import { firecrawlRequest } from '../acquisition/firecrawlContract.js';
import { PDF_LIMITS } from './pdfSchema.js';
import { createCatalogRuntime } from '../runtime.js';

const id = '00000000-0000-4000-8000-000000000001';
const derivedId = '00000000-0000-4000-8000-000000000002';
const descriptor = { id: 'host-selected-test-pdf', version: '6.5.438' };
const endpoint = 'https://api.firecrawl.dev/v2/scrape';
function fixture(pdf = Buffer.from('%PDF-1.7\nfixture bytes')) {
  const key = 'c'.repeat(64);
  const context = { contractVersion: 2, target: { sourceId: id, sourceKey: 'toyota', url: 'https://target.example/doc/sheet.pdf', usageTerms: 'Target terms' },
    provider: { sourceId: derivedId, sourceKey: 'firecrawl', url: endpoint, usageTerms: 'Provider terms' }, authorizationId: id };
  context.request = firecrawlRequest(2, context.target.url);
  const envelope = { success: true, data: { rawHtml: pdf.toString('base64'), markdown: 'Unused', metadata: {
    statusCode: 200, contentType: 'application/pdf', sourceURL: context.target.url, url: context.target.url } } };
  const raw = Buffer.from(JSON.stringify(envelope));
  const response = { id, kind: 'response', sha256: extractionHash(raw), byte_length: raw.length, media_type: 'application/json',
    storage_bucket: 'catalogo-artifacts', storage_path: `acquisitions/${key}/${extractionHash(raw)}` };
  const payload = firecrawlPdfPayload({ responseArtifactId: id, responseSha256: response.sha256, extractorDescriptor: descriptor });
  const record = { context, idempotencyKey: key, artifact: { sha256: response.sha256 }, http: { statusCode: 200, finalUrl: endpoint, redirects: [] } };
  const replay = { artifactId: id, contractVersion: 2, statusCode: 200, payload: envelope };
  const inventory = { sources: [{ id: 'toyota', allowedHosts: ['target.example'], allowedPathPrefixes: ['/doc/'],
    seeds: [{ url: context.target.url, documentType: 'technical_sheet_pdf' }] }] };
  return { response, record, replay, payload, inventory, raw, pdf };
}
function result(input) {
  return { schemaVersion: 1, parser: { name: 'pdfjs', version: '6.5.438' }, input: { sha256: input.manifest.pdfSha256, byteLength: input.bytes.length },
    pages: [{ pageNumber: 1, view: [0, 0, 100, 100], rotate: 0, userUnit: 1,
      viewport: { width: 100, height: 100, transform: [1, 0, 0, -1, 0, 100], scale: 1, rotation: 0 },
      items: [{ itemIndex: 0, str: 'Toyota', dir: 'ltr', transform: [1, 0, 0, 1, 10, 20], width: 10, height: 10, fontName: 'F1', hasEOL: false }] }] };
}

describe('Firecrawl PDF closed input recipe', () => {
  it('recovers exactly the canonical field and binds target/provider and separate bridge identity', () => {
    const f = fixture(); const input = deriveFirecrawlPdf(f);
    expect(input.bytes.equals(f.pdf)).toBe(true);
    expect(input.manifest).toMatchObject({ field: '$.data.rawHtml', encoding: 'base64', format: 'firecrawl_pdf',
      bridgeKey: f.payload.bridgeKey, fieldLength: f.replay.payload.data.rawHtml.length,
      fieldSha256: extractionHash(f.replay.payload.data.rawHtml), pdfSha256: extractionHash(f.pdf), byteLength: f.pdf.length,
      target: f.record.context.target, provider: f.record.context.provider });
    expect(f.payload.bridgeKey).toBe(extractionHash(canonicalJson({ version: 1, format: 'firecrawl_pdf', responseArtifactId: id,
      responseSha256: f.response.sha256, field: '$.data.rawHtml', encoding: 'base64' })));
    expect(f.payload.bridgeKey).not.toBe(firecrawlHtmlPayload({ responseArtifactId: id, responseSha256: f.response.sha256, extractorDescriptor: descriptor }).bridgeKey);
    expect(firecrawlPdfPath(f.payload, input.manifest)).toBe(`firecrawl-pdf/${f.payload.bridgeKey}/${extractionHash(f.pdf)}.pdf`);
    expect(validateFirecrawlPdfPayload(f.payload, descriptor)).toEqual(f.payload);
  });
  it.each([{ format: 'firecrawl_html' }, { encoding: 'base64' }, { options: { repair: true } }, { field: '$.data.markdown' },
    { contractVersion: 2 }, { bridgeKey: 'a'.repeat(64) }, { extractionKey: 'b'.repeat(64) }, { runId: id }])('rejects changed task %j', (mutation) => {
    expect(() => validateFirecrawlPdfPayload({ ...fixture().payload, ...mutation }, descriptor)).toThrow('INVALID_EXTRACTION_TASK');
  });
  it.each([null, undefined, 0, {}, [], '', ' ', 'JVBERi0', 'JVBERi0===', 'JVBERi0=\n', ' JVBERi0=', 'JVBERi0= ',
    'data:application/pdf;base64,JVBERi0=', '<p>JVBERi0=</p>', 'JVBE-i0=', 'JVBE_i0=', '=VBERi0=', 'JVBERi1=', 'JVBERi1hYh==', 'JVBERi0=\r\n'])('rejects noncanonical field %j', (field) => {
    expect(() => decodeCanonicalPdfBase64(field)).toThrow('FIRECRAWL_PDF_INVALID');
  });
  it.each(['%PDF-', '%PDF-a', '%PDF-ab'])('accepts canonical padding for %s', (value) => {
    expect(decodeCanonicalPdfBase64(Buffer.from(value).toString('base64')).toString()).toBe(value);
  });
  it.each([Buffer.from(' <html>PDF</html>'), Buffer.from('\n%PDF-'), Buffer.from('%PD'), Buffer.from([37, 208, 68, 70, 45]), Buffer.from([37, 80, 196, 70, 45])])('rejects HTML, shifted, short or high-bit signature %j', (bytes) => {
    expect(() => decodeCanonicalPdfBase64(bytes.toString('base64'))).toThrow('PDF_FORMAT');
  });
  it.each([199, 201, 204, 299, 304, 400, '200', null])('requires target status exactly 200, rejecting %j', (status) => {
    const f = fixture(); f.replay.payload.data.metadata.statusCode = status;
    expect(() => deriveFirecrawlPdf(f)).toThrow('FIRECRAWL_PDF_INVALID');
  });
  it.each(['text/html', 'application/json', 'text/plain', '', null])('rejects MIME %j even with PDF bytes', (mime) => {
    const f = fixture(); f.replay.payload.data.metadata.contentType = mime;
    expect(() => deriveFirecrawlPdf(f)).toThrow();
  });
  it.each(['https://evil.example/doc/sheet.pdf', 'https://target.example/other.pdf', 'http://target.example/doc/sheet.pdf',
    '/doc/sheet.pdf', 'https://target.example/doc/sheet.pdf?q=x', 'https://u:p@target.example/doc/sheet.pdf'])('rejects changed URL %s without DNS', (url) => {
    for (const key of ['url', 'sourceURL']) { const f = fixture(); f.replay.payload.data.metadata[key] = url; expect(() => deriveFirecrawlPdf(f)).toThrow(); }
  });
  it('requires both metadata URLs and the local technical-sheet inventory', () => {
    for (const key of ['url', 'sourceURL']) { const f = fixture(); delete f.replay.payload.data.metadata[key]; expect(() => deriveFirecrawlPdf(f)).toThrow(); }
    const f = fixture(); f.inventory.sources[0].seeds[0].documentType = 'owner_manual_pdf'; expect(() => deriveFirecrawlPdf(f)).toThrow();
  });
  it('validates C v2 closed request, response identity, JSON and exact endpoint before decoding', () => {
    const mutations = [(f) => { f.record.context.contractVersion = 1; }, (f) => { f.replay.contractVersion = 1; },
      (f) => { f.replay.statusCode = 201; }, (f) => { f.replay.artifactId = derivedId; }, (f) => { f.response.kind = 'original'; },
      (f) => { f.record.context.request.parsers = ['pdf']; }, (f) => { f.record.context.provider.url += '/'; },
      (f) => { f.record.http.finalUrl += '/'; }, (f) => { f.record.http.redirects = ['https://target.example/']; },
      (f) => { f.response.sha256 = 'b'.repeat(64); }, (f) => { f.response.storage_path = 'other'; },
      (f) => { f.response.storage_bucket = 'public'; }, (f) => { f.response.media_type = 'text/html'; },
      (f) => { f.replay.payload.success = false; }, (f) => { f.replay.payload.data = []; },
      (f) => { f.replay.payload.data.metadata = []; }, (f) => { delete f.replay.payload.data.rawHtml; }];
    for (const mutate of mutations) { const f = fixture(); mutate(f); expect(() => deriveFirecrawlPdf(f)).toThrow(); }
  });
  it('rejects the whole-body and base64 expansion limits before binary allocation', () => {
    const f = fixture(); f.response.byte_length = PDF_LIMITS.inputBytes + 1;
    expect(() => deriveFirecrawlPdf(f)).toThrow();
    const spy = vi.spyOn(Buffer, 'from');
    try {
      expect(() => decodeCanonicalPdfBase64('A'.repeat(PDF_LIMITS.inputBytes + 4))).toThrow('PARSER_INPUT_LIMIT');
      expect(spy).not.toHaveBeenCalled();
    } finally { spy.mockRestore(); }
  });
  it('validates PDF result and limits the complete canonical extraction envelope', () => {
    const f = fixture(); const input = deriveFirecrawlPdf(f); const output = result(input);
    const encoded = firecrawlPdfEnvelope(f.payload, { id: derivedId }, input.manifest, output);
    expect(encoded.bytes.toString()).toBe(canonicalJson(encoded.envelope));
    expect(encoded.envelope).toMatchObject({ format: 'firecrawl_pdf', derivedArtifactId: derivedId, responseArtifactId: id });
    output.input.sha256 = 'a'.repeat(64); expect(() => firecrawlPdfEnvelope(f.payload, { id: derivedId }, input.manifest, output)).toThrow('PARSER_INVALID_RESULT');
    const largeDescriptor = { value: 'x'.repeat(PDF_LIMITS.outputBytes) };
    expect(() => firecrawlPdfEnvelope({ ...f.payload, extractorDescriptor: largeDescriptor }, { id: derivedId }, input.manifest, result(input))).toThrow('EXTRACTION_OUTPUT_LIMIT');
  });
});

function hostFixture() {
  const f = fixture(); const input = deriveFirecrawlPdf(f);
  const state = { record: f.record, response: f.response, derived: null, child: null, manifest: null };
  const objects = new Map([[f.response.storage_path, f.raw]]);
  let allowed = true; let inTransaction = false;
  const repository = {
    withExtractionLock: async (_key, callback) => callback(),
    withAuthorizedPdf: vi.fn(async (_input, callback) => {
      if (!allowed) throw new Error('revoked');
      inTransaction = true;
      try { const answer = await callback(state); if (!allowed) throw new Error('revoked'); return answer; }
      finally { inTransaction = false; }
    }),
    recordDerived: vi.fn(async (manifest) => { state.manifest = manifest; state.derived ??= { id: derivedId }; return state.derived; }),
    recordExtraction: vi.fn(async ({ sha256, byteLength }) => { state.child ??= { id, kind: 'extraction', storage_bucket: 'catalogo-artifacts',
      storage_path: `extractions/${derivedId}/${f.payload.extractionKey}.json`, sha256, byte_length: byteLength }; return state.child; }),
  };
  const storage = {
    getIfExists: vi.fn(async ({ path, sha256 }) => { const bytes = objects.get(path) ?? null; if (bytes !== null && extractionHash(bytes) !== sha256) throw new Error('corrupt'); return bytes; }),
    putImmutable: vi.fn(async ({ path, bytes }) => { expect(inTransaction).toBe(true); const old = objects.get(path); if (old && !old.equals(bytes)) throw new Error('conflict'); objects.set(path, bytes); }),
  };
  const runner = vi.fn(async ({ bytes }) => {
    expect(inTransaction).toBe(false); expect(bytes.equals(input.bytes)).toBe(true);
    expect(repository.recordDerived).not.toHaveBeenCalled(); return result(input);
  });
  return { ...f, input, state, objects, repository, storage, runner, revoke: () => { allowed = false; },
    args: { lease: {}, payload: f.payload, approvedDescriptor: descriptor, repository, storage, inventory: f.inventory, runner } };
}

describe('Firecrawl PDF authorized persistence', () => {
  it('parses outside transactions before first derive and reuses both intact objects without parsing', async () => {
    const f = hostFixture();
    expect((await persistFirecrawlPdf(f.args)).reused).toBe(false);
    expect((await persistFirecrawlPdf(f.args)).reused).toBe(true);
    expect(f.runner).toHaveBeenCalledTimes(1); expect(f.objects.size).toBe(3);
    expect(f.storage.getIfExists.mock.calls.filter(([object]) => object.path === f.response.storage_path)).toHaveLength(4);
  });
  it.each(['PDF_INVALID', 'PDF_ENCRYPTED', 'PDF_PAGE_LIMIT', 'PDF_ITEM_LIMIT', 'PARSER_TIMEOUT', 'PARSER_INVALID_RESULT', 'EXTRACTOR_NOT_APPROVED'])('parser %s leaves no derived objects or records', async (code) => {
    const f = hostFixture(); f.runner.mockRejectedValue(Object.assign(new Error(code), { code }));
    await expect(persistFirecrawlPdf(f.args)).rejects.toMatchObject({ code });
    expect(f.repository.recordDerived).not.toHaveBeenCalled(); expect(f.storage.putImmutable).not.toHaveBeenCalled(); expect(f.objects.size).toBe(1);
  });
  it('rejects a malformed runner result before first derive', async () => {
    const f = hostFixture(); f.runner.mockResolvedValue({});
    await expect(persistFirecrawlPdf(f.args)).rejects.toThrow('PARSER_INVALID_RESULT'); expect(f.repository.recordDerived).not.toHaveBeenCalled();
  });
  it.each(['missing', 'corrupt'])('blocks %s response before reuse', async (kind) => {
    const f = hostFixture(); await persistFirecrawlPdf(f.args);
    if (kind === 'missing') f.objects.delete(f.response.storage_path); else f.objects.set(f.response.storage_path, Buffer.from('bad'));
    await expect(persistFirecrawlPdf(f.args)).rejects.toThrow(); expect(f.runner).toHaveBeenCalledTimes(1);
  });
  it('blocks revocation during parsing before all uploads and registrations', async () => {
    const f = hostFixture(); f.runner.mockImplementationOnce(async () => { f.revoke(); return result(f.input); });
    await expect(persistFirecrawlPdf(f.args)).rejects.toThrow('revoked');
    expect(f.repository.recordDerived).not.toHaveBeenCalled(); expect(f.storage.putImmutable).not.toHaveBeenCalled();
  });
  it('reconstructs missing objects from authorized response, preserving the existing IDs', async () => {
    const f = hostFixture(); const first = await persistFirecrawlPdf(f.args);
    f.objects.delete(f.state.child.storage_path); f.objects.delete(firecrawlPdfPath(f.payload, f.input.manifest));
    f.runner.mockImplementationOnce(async () => result(f.input));
    const next = await persistFirecrawlPdf(f.args);
    expect(next.id).toBe(first.id); expect(f.state.derived.id).toBe(derivedId); expect(f.runner).toHaveBeenCalledTimes(2);
  });
  it.each(['derived', 'child'])('refuses corrupt %s without replacement or additional parser', async (kind) => {
    const f = hostFixture(); await persistFirecrawlPdf(f.args);
    const path = kind === 'derived' ? firecrawlPdfPath(f.payload, f.input.manifest) : f.state.child.storage_path;
    f.objects.set(path, Buffer.from('bad')); await expect(persistFirecrawlPdf(f.args)).rejects.toThrow(); expect(f.runner).toHaveBeenCalledTimes(1);
  });
  it('recovers an orphan upload after failed registration with the same immutable bytes', async () => {
    const f = hostFixture(); f.repository.recordDerived.mockRejectedValueOnce(new Error('SQL failed'));
    await expect(persistFirecrawlPdf(f.args)).rejects.toThrow('SQL failed');
    f.runner.mockImplementationOnce(async () => result(f.input));
    expect((await persistFirecrawlPdf(f.args)).reused).toBe(false); expect(f.objects.size).toBe(3);
  });
  it('preserves the committed derived ID and extraction upload after a failed child registration', async () => {
    const f = hostFixture(); f.repository.recordExtraction.mockRejectedValueOnce(new Error('SQL child failed'));
    await expect(persistFirecrawlPdf(f.args)).rejects.toThrow('SQL child failed');
    const existingId = f.state.derived.id;
    const uploaded = new Map(f.objects);
    f.runner.mockImplementationOnce(async () => result(f.input));
    const child = await persistFirecrawlPdf(f.args);
    expect(f.state.derived.id).toBe(existingId); expect(child.storage_path).toContain(existingId);
    expect(f.objects.size).toBe(uploaded.size);
    for (const [path, bytes] of uploaded) expect(f.objects.get(path).equals(bytes)).toBe(true);
  });
  it('rejects a different schema-valid rerun before any recovery upload to a missing child path', async () => {
    const f = hostFixture(); await persistFirecrawlPdf(f.args);
    f.objects.delete(f.state.child.storage_path); f.objects.delete(firecrawlPdfPath(f.payload, f.input.manifest));
    const writes = f.storage.putImmutable.mock.calls.length;
    const different = result(f.input); different.pages[0].items[0].str = 'Changed valid text';
    f.runner.mockResolvedValueOnce(different);
    await expect(persistFirecrawlPdf(f.args)).rejects.toThrow('EXTRACTION_CONFLICT');
    expect(f.storage.putImmutable.mock.calls.length).toBe(writes);
    expect(f.objects.size).toBe(1);
  });
  it.each(['PDF_INVALID', 'PDF_ENCRYPTED', 'PDF_PAGE_LIMIT', 'PDF_ITEM_LIMIT', 'EXTRACTOR_NOT_APPROVED'])('preserves %s through PDF dispatch and extract completion', async (code) => {
    const f = hostFixture(); f.runner.mockRejectedValue(Object.assign(new Error(code), { code }));
    const runId = '00000000-0000-4000-8000-000000000003';
    const pool = { options: { connectionString: 'postgresql://catalogo_ingest_local:example@127.0.0.1:15422/postgres', options: '-c role=catalogo_ingest' },
      query: vi.fn(async () => ({ rows: [{ operation: 'extract', status: 'pending' }] })) };
    const lease = { task: { id, run_id: runId, operation: 'extract', payload: f.payload }, attempt: { id: derivedId }, token: id };
    const queue = { claimTask: vi.fn(async () => lease), finishTask: vi.fn(async () => ({ status: 'pending' })) };
    const runtime = createCatalogRuntime({ pool, inventory: f.inventory, storage: f.storage, firecrawlPdfRepository: f.repository,
      extractorDescriptor: descriptor, extractionRunner: f.runner, queue });
    expect(await runtime.extractNext({ runId })).toMatchObject({ errorCode: code, status: 'pending' });
    expect(queue.finishTask).toHaveBeenCalledWith(pool, { taskId: id, attemptId: derivedId, token: id, requiredRunOperation: 'extract', errorCode: code, retryDelayMs: 60000 });
  });
});
