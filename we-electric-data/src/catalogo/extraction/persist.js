import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { extractPdfIsolated, PARSER_MANIFEST, PARSER_LIMITS } from './isolatedRunner.js';
import { PDF_VERSION, PDF_LIMITS, PDF_OPTIONS, PDF_TEXT_OPTIONS, validatePdfResult } from './pdfSchema.js';

export const EXTRACTION_CONTRACT_VERSION = 1;
export const APPROVED_IMAGE = 'sha256:bca467484d4fc6154c22cbc5940579f4d965303e50b64f830b33757c112a78db';
export const APPROVED_BUILD = 'a16e838a2e76ff0ecd8be5f2b69ead63079d05576c0c927c95e8cafa614dbb67';
export const EXTRACTION_MAX_BYTES = Math.min(50 * 1024 * 1024, PARSER_LIMITS.outputBytes);
export const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const SHA = /^[a-f0-9]{64}$/;
export const extractionError = (code) => Object.assign(new Error(code), { code });
export const extractionHash = (bytes) => createHash('sha256').update(bytes).digest('hex');

// No toJSON, undefined coercion, sparse arrays, symbols or non-finite numbers.
export function canonicalJson(value) {
  const ancestors = new Set();
  function visit(item) {
    if (item === null || typeof item === 'string' || typeof item === 'boolean') return JSON.stringify(item);
    if (typeof item === 'number' && Number.isFinite(item)) return JSON.stringify(item);
    if (!item || typeof item !== 'object' || ancestors.has(item) || Object.getOwnPropertySymbols(item).length) throw extractionError('INVALID_EXTRACTION_JSON');
    ancestors.add(item);
    let result;
    if (Array.isArray(item)) {
      if (Object.keys(item).length !== item.length) throw extractionError('INVALID_EXTRACTION_JSON');
      result = `[${Array.from(item, visit).join(',')}]`;
    } else {
      if (Object.getPrototypeOf(item) !== Object.prototype && Object.getPrototypeOf(item) !== null) throw extractionError('INVALID_EXTRACTION_JSON');
      result = `{${Object.keys(item).sort().map((key) => `${JSON.stringify(key)}:${visit(item[key])}`).join(',')}}`;
    }
    ancestors.delete(item);
    return result;
  }
  return visit(value);
}

export function descriptorFromManifest(manifest) {
  if (manifest?.schemaVersion !== 1 || manifest.imageId !== APPROVED_IMAGE || manifest.buildInputsSha256 !== APPROVED_BUILD
    || manifest.pdfParserVersion !== PDF_VERSION || manifest.pdfOutputSchemaVersion !== 1 || manifest.parserVersion !== '0.20.3'
    || !/^node@sha256:[a-f0-9]{64}$/.test(manifest.baseDigest) || !Array.isArray(manifest.buildInputs)
    || extractionHash(JSON.stringify(manifest.buildInputs)) !== APPROVED_BUILD
    || canonicalJson(manifest.pdfLimits) !== canonicalJson(PDF_LIMITS)
    || canonicalJson(manifest.pdfOptions) !== canonicalJson(PDF_OPTIONS)
    || canonicalJson(manifest.pdfTextOptions) !== canonicalJson(PDF_TEXT_OPTIONS)) throw extractionError('EXTRACTOR_NOT_APPROVED');
  return { id: 'catalogo-pdfjs-text', version: PDF_VERSION, outputContractVersion: 1, validatorVersion: 1,
    imageId: manifest.imageId, baseDigest: manifest.baseDigest, buildInputsSha256: manifest.buildInputsSha256,
    workbookParserVersion: manifest.parserVersion, limits: { ...PDF_LIMITS, timeoutMs: PARSER_LIMITS.timeoutMs },
    pdfOptions: { ...PDF_OPTIONS }, textOptions: { ...PDF_TEXT_OPTIONS } };
}

export async function loadApprovedExtractor() {
  let manifest;
  try { manifest = JSON.parse(await readFile(PARSER_MANIFEST, 'utf8')); }
  catch { throw extractionError('EXTRACTOR_NOT_APPROVED'); }
  return descriptorFromManifest(manifest);
}

export function extractionIdentity({ originalArtifactId, inputSha256, extractorDescriptor, options = {} }) {
  if (!UUID.test(originalArtifactId) || !SHA.test(inputSha256)) throw extractionError('INVALID_ORIGINAL');
  return { contractVersion: EXTRACTION_CONTRACT_VERSION, originalArtifactId, inputSha256, extractorDescriptor, options };
}

export function extractionPayload(input) {
  const identity = extractionIdentity(input);
  return { ...identity, extractionKey: extractionHash(canonicalJson(identity)) };
}

export function validateExtractionPayload(payload, approvedDescriptor) {
  if (!payload || Object.keys(payload).sort().join(',') !== 'contractVersion,extractionKey,extractorDescriptor,inputSha256,options,originalArtifactId'
    || payload.contractVersion !== EXTRACTION_CONTRACT_VERSION || canonicalJson(payload.extractorDescriptor) !== canonicalJson(approvedDescriptor)
    || canonicalJson(payload.options) !== '{}') throw extractionError('EXTRACTOR_NOT_APPROVED');
  if (canonicalJson(payload) !== canonicalJson(extractionPayload(payload))) throw extractionError('INVALID_EXTRACTION_TASK');
  return payload;
}

export function validateExtractionOriginal(original, payload) {
  if (!original || original.kind !== 'original' || original.id !== payload.originalArtifactId || original.sha256 !== payload.inputSha256
    || original.storage_bucket !== 'catalogo-artifacts' || original.media_type !== 'application/pdf'
    || !UUID.test(original.source_id) || !Number.isSafeInteger(Number(original.byte_length)) || Number(original.byte_length) < 1
    || Number(original.byte_length) > PDF_LIMITS.inputBytes || typeof original.usage_terms !== 'string' || !original.usage_terms.trim()) throw extractionError('INVALID_ORIGINAL');
}

export function extractionPath(payload) { return `extractions/${payload.originalArtifactId}/${payload.extractionKey}.json`; }

export function extractionEnvelope(payload, original, result) {
  validatePdfResult(result, { sha256: original.sha256, byteLength: Number(original.byte_length) });
  const envelope = { ...extractionIdentity(payload), result };
  const bytes = Buffer.from(canonicalJson(envelope), 'utf8');
  if (bytes.length > EXTRACTION_MAX_BYTES) throw extractionError('EXTRACTION_OUTPUT_LIMIT');
  return { bytes, sha256: extractionHash(bytes), envelope };
}

function documentMetadata(value) { return value instanceof Date ? value.toISOString() : value ?? null; }
export function validateExtractionChild(child, original, payload, expected = {}) {
  if (!child || child.kind !== 'extraction' || child.parent_id !== original.id || child.source_id !== original.source_id
    || child.storage_bucket !== 'catalogo-artifacts' || child.storage_path !== extractionPath(payload) || child.media_type !== 'application/json'
    || !SHA.test(child.sha256) || Number(child.byte_length) < 1 || Number(child.byte_length) > EXTRACTION_MAX_BYTES
    || child.usage_terms !== original.usage_terms || child.provenance_status !== original.provenance_status
    || ['source_url', 'edition', 'document_date', 'published_at'].some((key) => documentMetadata(child[key]) !== documentMetadata(original[key]))
    || expected.sha256 !== undefined && child.sha256 !== expected.sha256
    || expected.byteLength !== undefined && Number(child.byte_length) !== expected.byteLength) throw extractionError('EXTRACTION_CONFLICT');
  return child;
}

async function approvedRunner({ bytes, descriptor }) {
  if (canonicalJson(await loadApprovedExtractor()) !== canonicalJson(descriptor)) throw extractionError('EXTRACTOR_NOT_APPROVED');
  const result = await extractPdfIsolated({ bytes });
  if (canonicalJson(await loadApprovedExtractor()) !== canonicalJson(descriptor)) throw extractionError('EXTRACTOR_NOT_APPROVED');
  return result;
}

// The runner is injected only by the trusted host; neither payload nor CLI can select it.
export async function persistExtraction({ lease, payload, approvedDescriptor, repository, storage, runner = approvedRunner }) {
  validateExtractionPayload(payload, approvedDescriptor);
  return repository.withExtractionLock(payload.extractionKey, async () => {
    const prepared = await repository.withAuthorizedExtraction({ lease, payload }, async (original) => {
      const child = await repository.findExtraction(extractionPath(payload));
      if (child) {
        validateExtractionChild(child, original, payload);
        const bytes = await storage.get({ bucket: child.storage_bucket, path: child.storage_path, sha256: child.sha256 });
        if (bytes.length !== Number(child.byte_length)) throw extractionError('EXTRACTION_CONFLICT');
        let envelope;
        try { envelope = JSON.parse(bytes.toString('utf8')); } catch { throw extractionError('INVALID_EXTRACTION_JSON'); }
        const verified = extractionEnvelope(payload, original, envelope.result);
        if (!bytes.equals(verified.bytes) || child.sha256 !== verified.sha256) throw extractionError('EXTRACTION_CONFLICT');
        return { child };
      }
      const bytes = await storage.get({ bucket: original.storage_bucket, path: original.storage_path, sha256: original.sha256 });
      if (bytes.length !== Number(original.byte_length) || extractionHash(bytes) !== original.sha256) throw extractionError('INPUT_HASH_MISMATCH');
      return { original, bytes };
    });
    if (prepared.child) return { ...prepared.child, reused: true };
    const result = await runner({ bytes: prepared.bytes, descriptor: approvedDescriptor });
    const encoded = extractionEnvelope(payload, prepared.original, result);
    return repository.withAuthorizedExtraction({ lease, payload }, async (original) => {
      await storage.putImmutable({ bucket: 'catalogo-artifacts', path: extractionPath(payload), bytes: encoded.bytes,
        sha256: encoded.sha256, mediaType: 'application/json' });
      await repository.assertLiveLease();
      const child = await repository.recordExtraction({ original, payload, sha256: encoded.sha256, byteLength: encoded.bytes.length });
      validateExtractionChild(child, original, payload, { sha256: encoded.sha256, byteLength: encoded.bytes.length });
      return { ...child, reused: false };
    });
  });
}
