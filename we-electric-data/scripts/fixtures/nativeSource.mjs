import { randomUUID } from 'node:crypto';
import { vwFixture } from './vw.mjs';
import { canonicalJson, extractionHash, extractionPayload, extractionEnvelope, extractionPath } from '../../src/catalogo/extraction/persist.js';

// Synthetic current DB metadata; original PDF bytes remain private and are not invented here.
export async function nativeSourceFixture() {
  const f = await vwFixture(), s = f.contract.source, acquireRun = randomUUID(), extractRun = randomUUID(), taskId = randomUUID();
  const source = { id: s.sourceId, source_key: s.sourceKey, kind: 'manufacturer', retention_allowed: true, terms: 'Private test documentary authority' };
  const context = { inventorySchemaVersion: 1, sourceKey: s.sourceKey, seedUrl: s.url, documentType: 'technical_sheet_pdf', documentEditionLabel: 'dados fev2013' };
  const key = extractionHash(canonicalJson({ runId: acquireRun, taskId, sourceId: source.id, url: s.url, context }));
  const original = { id: s.originalArtifactId, sha256: s.originalSha256, byte_length: s.originalByteLength, kind: 'original', parent_id: null,
    source_id: source.id, run_id: acquireRun, source_url: s.url, storage_bucket: 'catalogo-artifacts', storage_path: `acquisitions/${key}/${s.originalSha256}`,
    media_type: 'application/pdf', edition: context.documentEditionLabel, document_date: null, published_at: null,
    acquired_at: '2026-11-23T00:00:00.000Z', usage_terms: source.terms, provenance_status: 'documented' };
  const payload = extractionPayload({ originalArtifactId: original.id, inputSha256: original.sha256, extractorDescriptor: s.extractorDescriptor });
  const extraction = { ...original, id: s.extractionArtifactId, parent_id: original.id, kind: 'extraction', run_id: extractRun,
    sha256: s.extractionSha256, byte_length: s.extractionByteLength, storage_path: extractionPath(payload), media_type: 'application/json' };
  const record = { idempotencyKey: key, taskId, runId: acquireRun, context, artifact: { sourceId: source.id, runId: acquireRun, kind: 'original',
    sha256: original.sha256, byteLength: original.byte_length, storageBucket: original.storage_bucket, storagePath: original.storage_path,
    sourceUrl: original.source_url, mediaType: original.media_type, edition: original.edition, documentDate: null, publishedAt: null,
    acquiredAt: original.acquired_at, usageTerms: source.terms, provenanceStatus: 'documented' }, http: { statusCode: 200, finalUrl: s.url, redirects: [], headers: {} } };
  const lineage = { original, extraction, source,
    intent: { status: 'completed', artifact_id: original.id, source_id: source.id, task_id: taskId, run_id: acquireRun, idempotency_key: key, record },
    acquisition: { artifact_id: original.id, idempotency_key: key, task_id: taskId, run_id: acquireRun, context, http: record.http },
    acquisitionTask: { id: taskId, run_id: acquireRun, status: 'succeeded', operation: 'acquire', payload: { sourceKey: s.sourceKey, sourceId: source.id, url: s.url, context } },
    extractionTask: { id: randomUUID(), run_id: extractRun, status: 'succeeded', operation: 'extract', idempotency_key: payload.extractionKey, payload },
    runs: [{ id: acquireRun, operation: 'acquire', status: 'succeeded' }, { id: extractRun, operation: 'extract', status: 'succeeded' }] };
  const extractionBytes = extractionEnvelope(payload, original, f.result).bytes;
  return { ...f, lineage, extractorDescriptor: s.extractorDescriptor, extractionBytes };
}

