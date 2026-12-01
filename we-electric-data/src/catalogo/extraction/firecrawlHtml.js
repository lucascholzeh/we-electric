import { readFile } from 'node:fs/promises';
import { canonicalJson, extractionHash, extractionError, UUID } from './persist.js';
import { HTML_PARSER_MANIFEST, extractHtmlIsolated, validateHtmlManifest } from './isolatedRunner.js';
import { HTML_LIMITS, validateHtmlResult } from './htmlSchema.js';
import { decodeFirecrawlResponse } from '../acquisition/responseCodec.js';
import { replayFirecrawlResponse } from '../acquisition/response.js';
import { validateSourceUrl } from '../acquisition/http.js';

export const FIRECRAWL_HTML_IMAGE = 'sha256:4a6d56589a6ee2ea2b135f5cc5c6b942fa77f63dfb393cbef2c169a43f088a78';
export const FIRECRAWL_HTML_BUILD = '59556aef6f0cf4f643dc9c6f3ad98fbe08afb961be81be1576696720ad54d157';
const SHA = /^[a-f0-9]{64}$/;
const fail = (code = 'FIRECRAWL_HTML_INVALID') => { throw extractionError(code); };
const equal = (a, b) => canonicalJson(a) === canonicalJson(b);

export function htmlDescriptorFromManifest(manifest) {
  validateHtmlManifest(manifest);
  if (manifest.imageId !== FIRECRAWL_HTML_IMAGE || manifest.buildInputsSha256 !== FIRECRAWL_HTML_BUILD) fail('EXTRACTOR_NOT_APPROVED');
  const { buildInputs: _inputs, schemaVersion: _schema, ...descriptor } = manifest;
  return descriptor;
}

export async function loadApprovedHtmlExtractor() {
  let manifest;
  try { manifest = JSON.parse(await readFile(HTML_PARSER_MANIFEST, 'utf8')); } catch { fail('EXTRACTOR_NOT_APPROVED'); }
  return htmlDescriptorFromManifest(manifest);
}

export function firecrawlHtmlPayload({ responseArtifactId, responseSha256, extractorDescriptor }) {
  if (!UUID.test(responseArtifactId) || !SHA.test(responseSha256)) fail();
  const bridgeKey = extractionHash(canonicalJson({ version: 1, responseArtifactId, responseSha256, field: '$.data.rawHtml' }));
  const options = {};
  const extractionKey = extractionHash(canonicalJson({ bridgeKey, extractorDescriptor, options }));
  return { format: 'firecrawl_html', contractVersion: 1, responseArtifactId, responseSha256, bridgeKey, extractorDescriptor, options, extractionKey };
}

export function validateFirecrawlHtmlPayload(payload, descriptor) {
  if (!payload || !equal(payload.extractorDescriptor, descriptor) || !equal(payload, firecrawlHtmlPayload({ ...payload, extractorDescriptor: descriptor }))) fail('INVALID_EXTRACTION_TASK');
  return payload;
}

function normalizedUrl(value, target, boundary) {
  if (typeof value !== 'string') fail();
  let parsed;
  try { parsed = new URL(value); validateSourceUrl(parsed.href, boundary.allowedHosts, boundary.allowedPathPrefixes); } catch { fail(); }
  if (parsed.href !== target) fail();
}

export function deriveFirecrawlHtml({ replay, record, response, payload, inventory }) {
  const context = record?.context;
  const target = inventory?.sources?.find((source) => source.id === context?.target?.sourceKey);
  if (!target || !context || context.contractVersion !== 2 || replay?.contractVersion !== 2 || replay.artifactId !== payload.responseArtifactId
    || replay.statusCode !== 200 || response?.kind !== 'response' || response.id !== payload.responseArtifactId
    || response.sha256 !== payload.responseSha256 || record.artifact.sha256 !== response.sha256) fail();
  const envelope = replay.payload;
  const data = envelope?.data;
  const metadata = data?.metadata;
  if (envelope?.success !== true || !data || typeof data !== 'object' || Array.isArray(data)
    || !metadata || typeof metadata !== 'object' || Array.isArray(metadata)
    || !Number.isInteger(metadata.statusCode) || !(metadata.statusCode >= 200 && metadata.statusCode < 300 || metadata.statusCode === 304)
    || typeof metadata.contentType !== 'string' || metadata.contentType.split(';')[0].trim().toLowerCase() !== 'text/html') fail();
  normalizedUrl(context.target.url, context.target.url, target);
  const urls = ['sourceURL', 'url'].filter((key) => Object.hasOwn(metadata, key));
  if (!urls.length) fail();
  for (const key of urls) normalizedUrl(metadata[key], context.target.url, target);
  const html = data.rawHtml;
  if (typeof html !== 'string' || !html.trim() || /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(html)) fail();
  const bytes = Buffer.from(html, 'utf8');
  if (bytes.length > HTML_LIMITS.inputBytes) fail('PARSER_INPUT_LIMIT');
  const sha256 = extractionHash(bytes);
  const manifest = { recipeVersion: 1, field: '$.data.rawHtml', responseArtifactId: response.id, responseSha256: response.sha256,
    target: context.target, provider: context.provider, authorizationId: context.authorizationId,
    endpoint: context.provider.url, htmlSha256: sha256, byteLength: bytes.length, textLength: html.length };
  return { bytes, manifest };
}

export function firecrawlHtmlPath(payload, manifest) { return `firecrawl-html/${payload.bridgeKey}/${manifest.htmlSha256}.html`; }
export function firecrawlHtmlExtractionPath(derived, payload) { return `extractions/${derived.id}/${payload.extractionKey}.json`; }

export function firecrawlHtmlEnvelope(payload, derived, manifest, result) {
  validateHtmlResult(result, { sha256: manifest.htmlSha256, byteLength: manifest.byteLength, textLength: manifest.textLength });
  const envelope = { contractVersion: 1, format: 'firecrawl_html', extractionKey: payload.extractionKey, bridgeKey: payload.bridgeKey,
    responseArtifactId: payload.responseArtifactId, responseSha256: payload.responseSha256, derivedArtifactId: derived.id,
    extractorDescriptor: payload.extractorDescriptor, result };
  const bytes = Buffer.from(canonicalJson(envelope), 'utf8');
  if (bytes.length > HTML_LIMITS.outputBytes) fail('EXTRACTION_OUTPUT_LIMIT');
  return { bytes, sha256: extractionHash(bytes), envelope };
}

function verifyObject(bytes, artifact) {
  if (!Buffer.isBuffer(bytes) || bytes.length !== Number(artifact.byte_length) || extractionHash(bytes) !== artifact.sha256) fail('EXTRACTION_CONFLICT');
}

async function approvedRunner({ bytes, descriptor }) {
  if (!equal(await loadApprovedHtmlExtractor(), descriptor)) fail('EXTRACTOR_NOT_APPROVED');
  const result = await extractHtmlIsolated({ bytes });
  if (!equal(await loadApprovedHtmlExtractor(), descriptor)) fail('EXTRACTOR_NOT_APPROVED');
  return result;
}

// Replay B is used at enqueue; every execution also reads the raw response under
// the SQL authorization chain, including reuse and missing-object recovery.
export async function prepareFirecrawlHtml({ responseArtifactId, descriptor, repository, responseRepository, storage, inventory }) {
  const { record, response } = await repository.getResponse(responseArtifactId);
  const replay = await replayFirecrawlResponse({ idempotencyKey: record.idempotencyKey, repository: responseRepository, storage });
  const payload = firecrawlHtmlPayload({ responseArtifactId, responseSha256: response.sha256, extractorDescriptor: descriptor });
  deriveFirecrawlHtml({ replay, record, response, payload, inventory });
  return payload;
}

export async function persistFirecrawlHtml({ lease, payload, approvedDescriptor, repository, storage, inventory, runner = approvedRunner }) {
  validateFirecrawlHtmlPayload(payload, approvedDescriptor);
  return repository.withExtractionLock(payload.extractionKey, async () => {
    async function authorized(callback) {
      return repository.withAuthorizedHtml({ lease, payload }, async (state) => {
        const { response, record } = state;
        const raw = await storage.getIfExists({ bucket: response.storage_bucket, path: response.storage_path, sha256: response.sha256 });
        if (raw === null) fail('RESPONSE_BYTES_MISSING');
        verifyObject(raw, response);
        const replay = { artifactId: response.id, contractVersion: record.context.contractVersion, statusCode: record.http.statusCode,
          payload: decodeFirecrawlResponse({ bytes: raw, sha256: response.sha256, byteLength: Number(response.byte_length), contractVersion: record.context.contractVersion }) };
        const input = deriveFirecrawlHtml({ replay, record, response, payload, inventory });
        return callback(state, input);
      });
    }
    const prepared = await authorized(async (state, input) => {
      let { derived, child } = state;
      if (state.manifest && !equal(state.manifest, input.manifest)) fail('EXTRACTION_CONFLICT');
      const path = firecrawlHtmlPath(payload, input.manifest);
      const existing = await storage.getIfExists({ bucket: 'catalogo-artifacts', path, sha256: input.manifest.htmlSha256 });
      if (existing !== null && !existing.equals(input.bytes)) fail('EXTRACTION_CONFLICT');
      if (!derived || existing === null) {
        await storage.putImmutable({ bucket: 'catalogo-artifacts', path, bytes: input.bytes, sha256: input.manifest.htmlSha256, mediaType: 'text/html' });
        derived = await repository.recordDerived(input.manifest);
      }
      if (child) {
        const bytes = await storage.getIfExists({ bucket: child.storage_bucket, path: child.storage_path, sha256: child.sha256 });
        if (bytes !== null) {
          verifyObject(bytes, child);
          let envelope;
          try { envelope = JSON.parse(new TextDecoder('utf8', { fatal: true }).decode(bytes)); } catch { fail('EXTRACTION_CONFLICT'); }
          const verified = firecrawlHtmlEnvelope(payload, derived, input.manifest, envelope.result);
          if (!verified.bytes.equals(bytes)) fail('EXTRACTION_CONFLICT');
          return { child };
        }
      }
      return { derived, input };
    });
    if (prepared.child) return { ...prepared.child, reused: true };
    const result = await runner({ bytes: prepared.input.bytes, descriptor: approvedDescriptor });
    const encoded = firecrawlHtmlEnvelope(payload, prepared.derived, prepared.input.manifest, result);
    return authorized(async (state, input) => {
      if (state.derived?.id !== prepared.derived.id || !equal(input.manifest, prepared.input.manifest)) fail('EXTRACTION_CONFLICT');
      await storage.putImmutable({ bucket: 'catalogo-artifacts', path: firecrawlHtmlExtractionPath(state.derived, payload),
        bytes: encoded.bytes, sha256: encoded.sha256, mediaType: 'application/json' });
      const child = await repository.recordExtraction({ sha256: encoded.sha256, byteLength: encoded.bytes.length });
      return { ...child, reused: false };
    });
  });
}
