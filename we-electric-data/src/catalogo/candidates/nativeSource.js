import { readFileSync } from 'node:fs';
import { canonicalJson, extractionHash, extractionPayload, extractionEnvelope, validateExtractionOriginal,
  validateExtractionChild } from '../extraction/persist.js';
import { validateVwContract } from '../extraction/vwPdf.js';
import { validateSourceUrl } from '../acquisition/http.js';
import { candidateError } from './contract.js';

const inventory = JSON.parse(readFileSync(new URL('../sources.json', import.meta.url), 'utf8'));
const same = (a, b) => canonicalJson(a) === canonicalJson(b);
const fail = () => { throw candidateError('DOCUMENTARY_SOURCE_CHAIN_INVALID'); };
const iso = (value) => Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null;
const sameTimestamp = (a, b) => a === null && b === null || iso(a) !== null && iso(a) === iso(b);

export async function verifyNativeSource({ lineage, storage, contract, extractorDescriptor }) {
  validateVwContract(contract);
  const { original, extraction, source, intent, acquisition, acquisitionTask, extractionTask, runs } = lineage;
  const s = contract.source, record = intent?.record;
  if (!original || !extraction || !source || !record || !acquisition || !acquisitionTask || !extractionTask || !Array.isArray(runs)) fail();
  const boundary = inventory.sources.find((entry) => entry.id === s.sourceKey);
  const seed = boundary?.seeds.find((entry) => entry.url === s.url && entry.documentType === 'technical_sheet_pdf');
  if (!seed || source.kind !== 'manufacturer' || source.id !== s.sourceId || source.source_key !== s.sourceKey
    || source.retention_allowed !== true || !source.terms?.trim() || source.terms !== original.usage_terms
    || original.kind !== 'original' || original.parent_id !== null || original.id !== s.originalArtifactId
    || original.sha256 !== s.originalSha256 || Number(original.byte_length) !== s.originalByteLength
    || original.source_id !== source.id || original.source_url !== s.url || original.provenance_status !== 'documented'
    || original.edition !== seed.documentEditionLabel || !same(extractorDescriptor, s.extractorDescriptor)
    || extractionHash(canonicalJson(extractorDescriptor)) !== s.extractorDescriptorSha256
    || extraction.id !== s.extractionArtifactId || extraction.sha256 !== s.extractionSha256
    || Number(extraction.byte_length) !== s.extractionByteLength) fail();
  const context = { inventorySchemaVersion: inventory.schemaVersion, sourceKey: s.sourceKey, seedUrl: s.url,
    documentType: 'technical_sheet_pdf', documentEditionLabel: seed.documentEditionLabel };
  if (!same(record.context, context) || !same(acquisition.context, context) || !same(acquisition.http, record.http)
    || record.http.statusCode !== 200 || !Array.isArray(record.http.redirects)) fail();
  if (record.http.redirects.some((redirect) => !redirect || ![301, 302, 303, 307, 308].includes(redirect.statusCode))) fail();
  for (const url of [s.url, ...record.http.redirects.map((redirect) => redirect.url), record.http.finalUrl]) {
    try { validateSourceUrl(url, boundary.allowedHosts, boundary.allowedPathPrefixes); } catch { fail(); }
  }
  const key = extractionHash(canonicalJson({ runId: record.runId, taskId: record.taskId, sourceId: source.id, url: s.url, context }));
  if (intent.status !== 'completed' || intent.artifact_id !== original.id || intent.source_id !== source.id
    || intent.task_id !== record.taskId || intent.run_id !== record.runId || original.run_id !== record.runId
    || intent.idempotency_key !== key || record.idempotencyKey !== key
    || acquisition.artifact_id !== original.id || acquisition.idempotency_key !== key
    || acquisition.task_id !== record.taskId || acquisition.run_id !== record.runId
    || ['response_attempt_id', 'response_reservation_id', 'response_authorization_id', 'response_target_source_id'].some((field) => intent[field] != null)
    || acquisitionTask.id !== record.taskId || acquisitionTask.run_id !== record.runId || acquisitionTask.operation !== 'acquire'
    || acquisitionTask.status !== 'succeeded' || !same(acquisitionTask.payload, { sourceKey: s.sourceKey, sourceId: source.id, url: s.url, context })) fail();
  const a = record.artifact;
  if (!a || a.sourceId !== source.id || a.runId !== original.run_id || a.kind !== 'original' || a.sha256 !== original.sha256
    || a.storageBucket !== original.storage_bucket || a.storagePath !== original.storage_path
    || original.storage_path !== `acquisitions/${key}/${original.sha256}` || a.sourceUrl !== original.source_url
    || a.mediaType !== original.media_type || Number(a.byteLength) !== Number(original.byte_length)
    || a.edition !== original.edition || a.documentDate !== original.document_date || !sameTimestamp(a.publishedAt, original.published_at)
    || !iso(a.acquiredAt) || iso(a.acquiredAt) !== iso(original.acquired_at) || a.usageTerms !== original.usage_terms
    || a.provenanceStatus !== original.provenance_status) fail();
  const payload = extractionPayload({ originalArtifactId: original.id, inputSha256: original.sha256, extractorDescriptor });
  validateExtractionOriginal(original, payload);
  validateExtractionChild(extraction, original, payload);
  if (extractionTask.run_id !== extraction.run_id || extractionTask.operation !== 'extract' || extractionTask.status !== 'succeeded'
    || extractionTask.idempotency_key !== payload.extractionKey || !same(extractionTask.payload, payload)) fail();
  const byRun = new Map(runs.map((run) => [run.id, run]));
  for (const [artifact, operation] of [[original, 'acquire'], [extraction, 'extract']]) {
    const run = byRun.get(artifact.run_id);
    if (!run || run.operation !== operation || run.status === 'cancelled') fail();
  }
  const bytes = await Promise.all([original, extraction].map(async (artifact) => {
    const stored = await storage.get({ bucket: artifact.storage_bucket, path: artifact.storage_path, sha256: artifact.sha256 });
    if (!Buffer.isBuffer(stored) || stored.length !== Number(artifact.byte_length) || extractionHash(stored) !== artifact.sha256) fail();
    return stored;
  }));
  let envelope;
  try { envelope = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes[1])); } catch { fail(); }
  const encoded = extractionEnvelope(payload, original, envelope.result);
  if (!bytes[1].equals(encoded.bytes) || extractionHash(canonicalJson(envelope.result)) !== s.canonicalResultSha256) fail();
  return envelope.result;
}
