import { readFileSync } from 'node:fs';
import { canonicalJson, extractionHash } from '../extraction/persist.js';
import { firecrawlPdfPayload, deriveFirecrawlPdf, firecrawlPdfPath, firecrawlPdfExtractionPath, firecrawlPdfEnvelope } from '../extraction/firecrawlPdf.js';
import { decodeFirecrawlResponse } from '../acquisition/responseCodec.js';

const inventory = JSON.parse(readFileSync(new URL('../sources.json', import.meta.url), 'utf8'));
const same = (a, b) => canonicalJson(a) === canonicalJson(b);
const date = (value) => Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null;

// This branch is limited to the approved Toyota bridge; derived artifacts never
// enter validateExtractionOriginal or the ordinary manufacturer adapter path.
export async function verifyToyotaSource(input) {
  return verifyManufacturerPdfSource({ ...input, sourceKey: 'toyota', errorCode: 'TOYOTA_SOURCE_CHAIN_INVALID' });
}

// Shared response -> derived PDF -> extraction checks; wrappers select closed, approved maps.
export async function verifyManufacturerPdfSource({ lineage, storage, contract, extractorDescriptor, sourceKey, errorCode }) {
  const fail = () => { throw Object.assign(new Error(errorCode), { code: errorCode }); };
  const { extraction, original: derived, source, response, provider, derivation, intent, acquisition,
    reservation, paidRequest, grant, responseTask, responseAttempt, runs } = lineage;
  const s = contract.source, record = intent?.record, c = record?.context;
  if (!extraction || !derived || !source || !response || !provider || !derivation || !intent || !acquisition
    || !reservation || !paidRequest || !grant || !responseTask || !responseAttempt || !Array.isArray(runs) || !c) fail();
  if (source.id !== s.targetSourceId || source.source_key !== sourceKey || source.kind !== 'manufacturer'
    || provider.id !== s.providerId || provider.source_key !== 'firecrawl'
    || source.retention_allowed !== true || provider.retention_allowed !== true || !source.terms?.trim() || !provider.terms?.trim()
    || !same(extractorDescriptor, s.extractorDescriptor) || grant.id !== s.grantId || grant.revoked_at !== null
    || grant.target_source_id !== source.id || grant.provider_source_id !== provider.id
    || grant.target_terms !== source.terms || grant.provider_terms !== provider.terms
    || !grant.processing_reference?.trim() || !grant.provider_retention_reference?.trim()
    || c.contractVersion !== 2 || c.authorizationId !== grant.id
    || !same(c.target, { sourceId: source.id, sourceKey, url: s.targetUrl, usageTerms: source.terms })
    || !same(c.provider, { sourceId: provider.id, sourceKey: 'firecrawl', url: s.endpoint, usageTerms: provider.terms })) fail();
  if (intent.status !== 'completed' || intent.artifact_id !== response.id || intent.source_id !== provider.id
    || record.taskId !== intent.task_id || record.runId !== intent.run_id || intent.response_attempt_id !== c.attemptId
    || intent.response_reservation_id !== c.reservationId || intent.response_authorization_id !== grant.id
    || intent.response_target_source_id !== source.id || responseTask.id !== intent.task_id || responseTask.run_id !== intent.run_id
    || responseTask.status === 'cancelled' || responseTask.operation !== 'acquire_firecrawl'
    || !same(responseTask.payload, { targetSourceId: source.id, providerSourceId: provider.id, authorizationId: grant.id, url: s.targetUrl })
    || responseAttempt.id !== c.attemptId || responseAttempt.task_id !== responseTask.id || responseAttempt.status === 'cancelled'
    || reservation.id !== c.reservationId || reservation.attempt_id !== responseAttempt.id || reservation.provider !== 'firecrawl'
    || reservation.budget_provider !== 'firecrawl' || !['reserved', 'uncertain', 'reconciled'].includes(reservation.status)
    || reservation.unit_kind !== 'request' || reservation.request_contract_version !== 2
    || paidRequest.reservation_id !== reservation.id || !same(paidRequest.context, c)
    || acquisition.artifact_id !== response.id || acquisition.idempotency_key !== intent.idempotency_key
    || acquisition.task_id !== intent.task_id || acquisition.run_id !== intent.run_id
    || !same(acquisition.context, c) || !same(acquisition.http, record.http)
    || record.idempotencyKey !== intent.idempotency_key
    || intent.idempotency_key !== extractionHash(canonicalJson({ kind: 'response', reservationId: c.reservationId }))) fail();
  const byRun = new Map(runs.map((run) => [run.id, run]));
  if ([response, derived, extraction].some((artifact) => !byRun.has(artifact.run_id) || byRun.get(artifact.run_id).status === 'cancelled')
    || byRun.get(response.run_id)?.operation !== 'acquire_firecrawl'
    || [derived, extraction].some((artifact) => byRun.get(artifact.run_id)?.operation !== 'extract')) fail();
  for (const [artifact, id, sha256, size, kind, parent, owner, media, url, terms] of [
    [response, s.responseArtifactId, s.responseSha256, s.responseBytes, 'response', null, provider.id, 'application/json', s.endpoint, provider.terms],
    [derived, s.derivedArtifactId, s.derivedSha256, s.derivedBytes, 'derived', response.id, source.id, 'application/pdf', s.targetUrl, source.terms],
    [extraction, s.extractionArtifactId, s.extractionSha256, s.extractionBytes, 'extraction', derived.id, source.id, 'application/json', s.targetUrl, source.terms],
  ]) {
    if (artifact.id !== id || artifact.sha256 !== sha256 || Number(artifact.byte_length) !== size || artifact.kind !== kind
      || artifact.parent_id !== parent || artifact.source_id !== owner || artifact.media_type !== media || artifact.source_url !== url
      || artifact.usage_terms !== terms || artifact.storage_bucket !== 'catalogo-artifacts' || artifact.provenance_status !== 'incomplete'
      || [artifact.edition, artifact.document_date, artifact.published_at].some((value) => value !== null)
      || !date(artifact.acquired_at) || date(artifact.acquired_at) !== date(response.acquired_at)) fail();
  }
  const a = record.artifact;
  if (!a || a.sourceId !== response.source_id || a.runId !== response.run_id || response.run_id !== intent.run_id
    || a.kind !== response.kind || a.sha256 !== response.sha256 || a.storageBucket !== response.storage_bucket
    || a.storagePath !== response.storage_path || a.sourceUrl !== response.source_url || a.mediaType !== response.media_type
    || Number(a.byteLength) !== Number(response.byte_length) || a.usageTerms !== response.usage_terms
    || a.provenanceStatus !== 'incomplete' || a.edition !== null || a.documentDate !== null || a.publishedAt !== null
    || date(a.acquiredAt) !== date(response.acquired_at)) fail();
  const payload = firecrawlPdfPayload({ responseArtifactId: response.id, responseSha256: response.sha256, extractorDescriptor });
  if (payload.bridgeKey !== s.bridgeKey || payload.extractionKey !== s.extractionKey
    || derivation.bridge_key !== payload.bridgeKey || derivation.response_artifact_id !== response.id
    || derivation.derived_artifact_id !== derived.id || derivation.creation_run_id !== derived.run_id
    || derived.storage_path !== firecrawlPdfPath(payload, derivation.manifest)
    || extraction.storage_path !== firecrawlPdfExtractionPath(derived, payload)) fail();
  const objects = await Promise.all([response, derived, extraction].map(async (artifact) => {
    const bytes = await storage.get({ bucket: artifact.storage_bucket, path: artifact.storage_path, sha256: artifact.sha256 });
    if (!Buffer.isBuffer(bytes) || bytes.length !== Number(artifact.byte_length) || extractionHash(bytes) !== artifact.sha256) fail();
    return bytes;
  }));
  const replay = { artifactId: response.id, contractVersion: 2, statusCode: record.http?.statusCode,
    payload: decodeFirecrawlResponse({ bytes: objects[0], sha256: response.sha256, byteLength: Number(response.byte_length), contractVersion: 2 }) };
  const input = deriveFirecrawlPdf({ replay, record, response, payload, inventory });
  if (!same(input.manifest, derivation.manifest) || !input.bytes.equals(objects[1])
    || input.manifest.fieldSha256 !== s.fieldSha256 || input.manifest.fieldLength !== s.fieldLength) fail();
  let envelope;
  try { envelope = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(objects[2])); } catch { fail(); }
  const encoded = firecrawlPdfEnvelope(payload, derived, input.manifest, envelope.result);
  if (!encoded.bytes.equals(objects[2])) fail();
  return envelope.result;
}
