import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { loadApprovedToyotaAdapter, candidateIdentity, candidateHash, canonicalJson } from '../../src/catalogo/candidates/contract.js';
import { adaptToyotaPdf } from '../../src/catalogo/extraction/toyotaPdf.js';

// Offline preserved document bytes with explicitly mocked current DB state.
export async function toyotaFixture(ordinal = 0) {
  const root = new URL('../../../.catalogo-local/', import.meta.url);
  const [inspection, state, replay, extractionBytes, originalBytes, descriptor] = await Promise.all([
    readFile(new URL('firecrawl-pdf-operation/inspection.json', root), 'utf8').then(JSON.parse),
    readFile(new URL('toyota-firecrawl-canary/response-state.json', root), 'utf8').then(JSON.parse),
    readFile(new URL('toyota-firecrawl-canary/replay.json', root), 'utf8').then(JSON.parse),
    readFile(new URL('firecrawl-pdf-operation/result-envelope.json', root)),
    readFile(new URL('firecrawl-pdf-operation/derived.pdf', root)), loadApprovedToyotaAdapter(),
  ]);
  const envelope = JSON.parse(extractionBytes), result = envelope.result, layout = descriptor.contract;
  const original = inspection.mapping.derived, extraction = inspection.child, record = state.record, c = record.context, a = record.artifact;
  const responseBytes = Buffer.from(JSON.stringify(replay.payload));
  if (candidateHash(responseBytes) !== layout.source.responseSha256) throw new Error('TOYOTA_RESPONSE_FIXTURE_INTEGRITY');
  const response = { id: replay.artifactId, source_id: a.sourceId, run_id: a.runId, kind: a.kind, parent_id: null,
    sha256: a.sha256, storage_bucket: a.storageBucket, storage_path: a.storagePath, source_url: a.sourceUrl,
    media_type: a.mediaType, byte_length: a.byteLength, edition: a.edition, document_date: a.documentDate,
    published_at: a.publishedAt, acquired_at: a.acquiredAt, usage_terms: a.usageTerms, provenance_status: a.provenanceStatus };
  const source = { id: original.source_id, kind: 'manufacturer', source_key: 'toyota', retention_allowed: true, terms: original.usage_terms };
  const provider = { id: response.source_id, source_key: 'firecrawl', retention_allowed: true, terms: response.usage_terms };
  const derivation = { ...inspection.mapping }; delete derivation.derived;
  const lineage = { original, extraction, source, provider, response, derivation,
    intent: { status: 'completed', artifact_id: response.id, source_id: provider.id, task_id: record.taskId, run_id: record.runId,
      idempotency_key: record.idempotencyKey, response_attempt_id: c.attemptId, response_reservation_id: c.reservationId,
      response_authorization_id: c.authorizationId, response_target_source_id: source.id, record },
    acquisition: { idempotency_key: record.idempotencyKey, artifact_id: response.id, task_id: record.taskId, run_id: record.runId, context: c, http: record.http },
    reservation: { id: c.reservationId, attempt_id: c.attemptId, provider: 'firecrawl', budget_provider: 'firecrawl', status: 'reconciled', unit_kind: 'request', request_contract_version: 2 },
    paidRequest: { reservation_id: c.reservationId, context: c },
    grant: { id: c.authorizationId, revoked_at: null, target_source_id: source.id, provider_source_id: provider.id,
      target_terms: source.terms, provider_terms: provider.terms, processing_reference: 'mock current authorization', provider_retention_reference: 'mock retention evidence' },
    responseTask: { id: record.taskId, run_id: record.runId, operation: 'acquire_firecrawl', payload: state.payload, status: 'succeeded' },
    responseAttempt: { id: c.attemptId, task_id: record.taskId, status: 'succeeded' },
    runs: [{ id: record.runId, operation: 'acquire_firecrawl', status: 'succeeded' }, { id: original.run_id, operation: 'extract', status: 'succeeded' }] };
  const output = adaptToyotaPdf({ result, contract: layout,
    provenance: { sourceSha256: original.sha256, originalArtifactId: original.id, byteLength: Number(original.byte_length) } });
  const identity = candidateIdentity({ extraction, result, descriptor, layout });
  const batch = { id: randomUUID(), run_id: randomUUID(), extraction_artifact_id: extraction.id, identity,
    batch_key: candidateHash(canonicalJson(identity)), output_sha256: candidateHash(canonicalJson(output)),
    canonical_result_sha256: identity.canonicalResultSha256, staging_contract_version: 1, adapter_descriptor: identity.adapterDescriptor,
    layout_descriptor_sha256: identity.layoutDescriptorSha256, candidate_count: output.candidates.length,
    report: Object.fromEntries(Object.entries(output).filter(([key]) => key !== 'candidates')) };
  const candidate = { id: randomUUID(), batch_id: batch.id, ordinal, payload: output.candidates[ordinal],
    locator: output.candidates[ordinal].locator, source_candidate_key: output.candidates[ordinal].id,
    candidate_sha256: candidateHash(canonicalJson(output.candidates[ordinal])) };
  return { ...lineage, sourceChain: lineage, descriptor, extractorDescriptor: envelope.extractorDescriptor,
    output, result, layout, identity, batchKey: batch.batch_key, batch, candidate,
    objects: new Map([[response.storage_path, responseBytes], [original.storage_path, originalBytes], [extraction.storage_path, extractionBytes]]) };
}
