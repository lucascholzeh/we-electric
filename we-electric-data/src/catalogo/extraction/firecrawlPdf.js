import { canonicalJson, extractionHash, extractionError, UUID, loadApprovedExtractor } from './persist.js';
import { extractPdfIsolated } from './isolatedRunner.js';
import { PDF_LIMITS, validatePdfResult } from './pdfSchema.js';
import { decodeFirecrawlResponse } from '../acquisition/responseCodec.js';
import { replayFirecrawlResponse } from '../acquisition/response.js';
import { firecrawlRequest } from '../acquisition/firecrawlContract.js';
import { validateSourceUrl } from '../acquisition/http.js';

const SHA = /^[a-f0-9]{64}$/;
const ENDPOINT = 'https://api.firecrawl.dev/v2/scrape';
const fail = (code = 'FIRECRAWL_PDF_INVALID') => { throw extractionError(code); };
const equal = (a, b) => canonicalJson(a) === canonicalJson(b);

export function firecrawlPdfPayload({ responseArtifactId, responseSha256, extractorDescriptor }) {
  if (!UUID.test(responseArtifactId) || !SHA.test(responseSha256)) fail();
  const bridgeKey = extractionHash(canonicalJson({ version: 1, format: 'firecrawl_pdf', responseArtifactId, responseSha256,
    field: '$.data.rawHtml', encoding: 'base64' }));
  const options = {};
  const extractionKey = extractionHash(canonicalJson({ bridgeKey, extractorDescriptor, options }));
  return { format: 'firecrawl_pdf', contractVersion: 1, responseArtifactId, responseSha256, bridgeKey, extractorDescriptor, options, extractionKey };
}

export function validateFirecrawlPdfPayload(payload, descriptor) {
  if (!payload || !equal(payload.extractorDescriptor, descriptor) || !equal(payload, firecrawlPdfPayload({ ...payload, extractorDescriptor: descriptor }))) fail('INVALID_EXTRACTION_TASK');
  return payload;
}

// Inspect linearly before allocating the decoded binary. Buffer's permissive
// base64 decoder alone accepts whitespace, URL-safe characters and padding bits.
export function decodeCanonicalPdfBase64(field) {
  if (typeof field !== 'string' || !field.length || field.length % 4) fail();
  if (field.length > PDF_LIMITS.inputBytes) fail('PARSER_INPUT_LIMIT');
  const padding = field.endsWith('==') ? 2 : field.endsWith('=') ? 1 : 0;
  const end = field.length - padding;
  const sextet = (code) => code >= 65 && code <= 90 ? code - 65 : code >= 97 && code <= 122 ? code - 71
    : code >= 48 && code <= 57 ? code + 4 : code === 43 ? 62 : code === 47 ? 63 : -1;
  for (let index = 0; index < end; index++) if (sextet(field.charCodeAt(index)) < 0) fail();
  if (padding && (sextet(field.charCodeAt(end - 1)) & (padding === 2 ? 15 : 3))) fail();
  const byteLength = 3 * (field.length / 4) - padding;
  if (!Number.isSafeInteger(byteLength) || byteLength < 1 || byteLength > PDF_LIMITS.inputBytes) fail('PARSER_INPUT_LIMIT');
  const bytes = Buffer.from(field, 'base64');
  if (bytes.length !== byteLength || bytes.toString('base64') !== field) fail();
  if (!bytes.subarray(0, 5).equals(Buffer.from('%PDF-', 'ascii'))) fail('PDF_FORMAT');
  return bytes;
}

function normalizedUrl(value, target, boundary) {
  if (typeof value !== 'string') fail();
  try {
    const parsed = new URL(value);
    validateSourceUrl(parsed.href, boundary.allowedHosts, boundary.allowedPathPrefixes);
    if (parsed.href !== target) fail();
  } catch { fail(); }
}

export function deriveFirecrawlPdf({ replay, record, response, payload, inventory }) {
  const context = record?.context;
  const target = inventory?.sources?.find((source) => source.id === context?.target?.sourceKey);
  if (!target || !context || context.contractVersion !== 2 || replay?.contractVersion !== 2 || replay.artifactId !== payload.responseArtifactId
    || replay.statusCode !== 200 || response?.kind !== 'response' || response.id !== payload.responseArtifactId
    || response.sha256 !== payload.responseSha256 || record.artifact?.sha256 !== response.sha256
    || response.storage_bucket !== 'catalogo-artifacts' || response.storage_path !== `acquisitions/${record.idempotencyKey}/${response.sha256}`
    || response.media_type !== 'application/json' || !Number.isSafeInteger(Number(response.byte_length))
    || Number(response.byte_length) < 1 || Number(response.byte_length) > PDF_LIMITS.inputBytes
    || context.provider?.sourceKey !== 'firecrawl' || context.provider.url !== ENDPOINT
    || record.http?.finalUrl !== ENDPOINT || !equal(record.http.redirects, [])
    || !equal(context.request, firecrawlRequest(2, context.target.url))) fail();
  const envelope = replay.payload;
  const data = envelope?.data;
  const metadata = data?.metadata;
  if (envelope?.success !== true || !data || typeof data !== 'object' || Array.isArray(data)
    || !metadata || typeof metadata !== 'object' || Array.isArray(metadata) || metadata.statusCode !== 200
    || typeof metadata.contentType !== 'string' || metadata.contentType.split(';')[0].trim().toLowerCase() !== 'application/pdf') fail();
  normalizedUrl(context.target.url, context.target.url, target);
  normalizedUrl(metadata.sourceURL, context.target.url, target);
  normalizedUrl(metadata.url, context.target.url, target);
  if (!target.seeds?.some((seed) => seed.documentType === 'technical_sheet_pdf' && seed.url === context.target.url)) fail();
  const field = data.rawHtml;
  const bytes = decodeCanonicalPdfBase64(field);
  const manifest = { recipeVersion: 1, format: 'firecrawl_pdf', field: '$.data.rawHtml', encoding: 'base64', bridgeKey: payload.bridgeKey,
    responseArtifactId: response.id, responseSha256: response.sha256, fieldLength: field.length, fieldSha256: extractionHash(field),
    pdfSha256: extractionHash(bytes), byteLength: bytes.length, target: context.target, provider: context.provider,
    authorizationId: context.authorizationId, endpoint: ENDPOINT };
  return { bytes, manifest };
}

export function firecrawlPdfPath(payload, manifest) { return `firecrawl-pdf/${payload.bridgeKey}/${manifest.pdfSha256}.pdf`; }
export function firecrawlPdfExtractionPath(derived, payload) { return `extractions/${derived.id}/${payload.extractionKey}.json`; }

export function firecrawlPdfEnvelope(payload, derived, manifest, result) {
  validatePdfResult(result, { sha256: manifest.pdfSha256, byteLength: manifest.byteLength });
  const envelope = { contractVersion: 1, format: 'firecrawl_pdf', extractionKey: payload.extractionKey, bridgeKey: payload.bridgeKey,
    responseArtifactId: payload.responseArtifactId, responseSha256: payload.responseSha256, derivedArtifactId: derived.id,
    extractorDescriptor: payload.extractorDescriptor, result };
  const bytes = Buffer.from(canonicalJson(envelope), 'utf8');
  if (bytes.length > PDF_LIMITS.outputBytes) fail('EXTRACTION_OUTPUT_LIMIT');
  return { bytes, sha256: extractionHash(bytes), envelope };
}

function verifyObject(bytes, artifact) {
  if (!Buffer.isBuffer(bytes) || bytes.length !== Number(artifact.byte_length) || extractionHash(bytes) !== artifact.sha256) fail('EXTRACTION_CONFLICT');
}

function verifyEncodedChild(encoded, child) {
  if (child && (child.sha256 !== encoded.sha256 || Number(child.byte_length) !== encoded.bytes.length)) fail('EXTRACTION_CONFLICT');
}

async function approvedRunner({ bytes, descriptor }) {
  if (!equal(await loadApprovedExtractor(), descriptor)) fail('EXTRACTOR_NOT_APPROVED');
  const result = await extractPdfIsolated({ bytes });
  if (!equal(await loadApprovedExtractor(), descriptor)) fail('EXTRACTOR_NOT_APPROVED');
  return result;
}

export async function prepareFirecrawlPdf({ responseArtifactId, descriptor, repository, responseRepository, storage, inventory }) {
  const { record, response } = await repository.getResponse(responseArtifactId);
  const replay = await replayFirecrawlResponse({ idempotencyKey: record.idempotencyKey, repository: responseRepository, storage });
  const payload = firecrawlPdfPayload({ responseArtifactId, responseSha256: response.sha256, extractorDescriptor: descriptor });
  deriveFirecrawlPdf({ replay, record, response, payload, inventory });
  return payload;
}

export async function persistFirecrawlPdf({ lease, payload, approvedDescriptor, repository, storage, inventory, runner = approvedRunner }) {
  validateFirecrawlPdfPayload(payload, approvedDescriptor);
  return repository.withExtractionLock(payload.extractionKey, async () => {
    async function authorized(callback) {
      return repository.withAuthorizedPdf({ lease, payload }, async (state) => {
        const { response, record } = state;
        if (Number(response.byte_length) > PDF_LIMITS.inputBytes) fail('PARSER_INPUT_LIMIT');
        const raw = await storage.getIfExists({ bucket: response.storage_bucket, path: response.storage_path, sha256: response.sha256 });
        if (raw === null) fail('RESPONSE_BYTES_MISSING');
        if (raw.length > PDF_LIMITS.inputBytes) fail('PARSER_INPUT_LIMIT');
        verifyObject(raw, response);
        const replay = { artifactId: response.id, contractVersion: record.context.contractVersion, statusCode: record.http.statusCode,
          payload: decodeFirecrawlResponse({ bytes: raw, sha256: response.sha256, byteLength: Number(response.byte_length), contractVersion: record.context.contractVersion }) };
        const input = deriveFirecrawlPdf({ replay, record, response, payload, inventory });
        if (state.manifest && !equal(state.manifest, input.manifest)) fail('EXTRACTION_CONFLICT');
        return callback(state, input);
      });
    }
    const prepared = await authorized(async (state, input) => {
      const path = firecrawlPdfPath(payload, input.manifest);
      const existing = await storage.getIfExists({ bucket: 'catalogo-artifacts', path, sha256: input.manifest.pdfSha256 });
      if (existing !== null && !existing.equals(input.bytes)) fail('EXTRACTION_CONFLICT');
      if (state.child) {
        const bytes = await storage.getIfExists({ bucket: state.child.storage_bucket, path: state.child.storage_path, sha256: state.child.sha256 });
        if (bytes !== null) {
          verifyObject(bytes, state.child);
          let envelope;
          try { envelope = JSON.parse(new TextDecoder('utf8', { fatal: true }).decode(bytes)); } catch { fail('EXTRACTION_CONFLICT'); }
          const verified = firecrawlPdfEnvelope(payload, state.derived, input.manifest, envelope.result);
          if (!verified.bytes.equals(bytes)) fail('EXTRACTION_CONFLICT');
          if (existing !== null) return { child: state.child };
        }
      }
      return { input, derived: state.derived, expectedChild: state.child };
    });
    if (prepared.child) return { ...prepared.child, reused: true };
    // No transaction or unvalidated derived record exists while the parser runs.
    const result = await runner({ bytes: prepared.input.bytes, descriptor: approvedDescriptor });
    const preview = firecrawlPdfEnvelope(payload, prepared.derived ?? { id: payload.responseArtifactId }, prepared.input.manifest, result);
    verifyEncodedChild(preview, prepared.expectedChild);
    const derived = await authorized(async (state, input) => {
      if ((state.derived?.id ?? null) !== (prepared.derived?.id ?? null) || !equal(input.manifest, prepared.input.manifest)) fail('EXTRACTION_CONFLICT');
      verifyEncodedChild(preview, state.child);
      await storage.putImmutable({ bucket: 'catalogo-artifacts', path: firecrawlPdfPath(payload, input.manifest),
        bytes: input.bytes, sha256: input.manifest.pdfSha256, mediaType: 'application/pdf' });
      return repository.recordDerived(input.manifest);
    });
    const encoded = firecrawlPdfEnvelope(payload, derived, prepared.input.manifest, result);
    return authorized(async (state, input) => {
      if (state.derived?.id !== derived.id || !equal(input.manifest, prepared.input.manifest)) fail('EXTRACTION_CONFLICT');
      verifyEncodedChild(encoded, state.child);
      const path = firecrawlPdfPath(payload, input.manifest);
      const current = await storage.getIfExists({ bucket: 'catalogo-artifacts', path, sha256: input.manifest.pdfSha256 });
      if (current !== null && !current.equals(input.bytes)) fail('EXTRACTION_CONFLICT');
      if (current === null) await storage.putImmutable({ bucket: 'catalogo-artifacts', path, bytes: input.bytes,
        sha256: input.manifest.pdfSha256, mediaType: 'application/pdf' });
      await storage.putImmutable({ bucket: 'catalogo-artifacts', path: firecrawlPdfExtractionPath(derived, payload),
        bytes: encoded.bytes, sha256: encoded.sha256, mediaType: 'application/json' });
      const child = await repository.recordExtraction({ sha256: encoded.sha256, byteLength: encoded.bytes.length });
      return { ...child, reused: false };
    });
  });
}
