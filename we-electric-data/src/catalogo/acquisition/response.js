import { acquisitionError, DEFAULT_MEDIA_TYPES, MAX_DOCUMENT_BYTES, validateSourceUrl } from './http.js';
import { ARTIFACT_BUCKET, acquisitionHash, assertCapturedBytes, canonical, persistCapturedBytes } from './persist.js';
import { decodeFirecrawlResponse } from './responseCodec.js';
import { firecrawlRequest } from './firecrawlContract.js';

const ENDPOINT = 'https://api.firecrawl.dev/v2/scrape';
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const invalid = () => acquisitionError('INVALID_RESPONSE', 'Response capture or metadata is invalid');
const secret = () => acquisitionError('RESPONSE_SECRET_DETECTED', 'RESPONSE_SECRET_DETECTED');

function containsSecret(value, credential) {
  if (typeof value === 'string') return value.includes(credential);
  if (Array.isArray(value)) return value.some((item) => containsSecret(item, credential));
  return value && typeof value === 'object'
    && Object.entries(value).some(([key, item]) => key.includes(credential) || containsSecret(item, credential));
}

function id(value) { if (typeof value !== 'string' || !UUID.test(value)) throw invalid(); return value; }
function text(value) { if (typeof value !== 'string' || !value.trim() || value.length > 4096) throw invalid(); return value; }
function plain(value, keys) {
  if (!value || Object.getPrototypeOf(value) !== Object.prototype
    || canonical(Object.keys(value).sort()) !== canonical([...keys].sort())) throw invalid();
}

function dependencies(repository, storage) {
  if (['withArtifactLock','withAuthorizedAcquisition','readResponseIntent','findIntent','prepareAcquisition','findAcquisition','recordAcquisition']
    .some((name) => typeof repository?.[name] !== 'function')
    || ['assertPrivateLocal','putImmutable','getIfExists'].some((name) => typeof storage?.[name] !== 'function')) throw invalid();
}

function responseAuthorization(record) {
  return {
    source: { id: record.context.provider.sourceId, sourceKey: 'firecrawl', usageTerms: record.context.provider.usageTerms, retentionAllowed: true },
    task: { id: record.taskId, runId: record.runId }, response: record.context,
  };
}

// Also called for recovery: metadata loaded outside a transaction confers no
// access until it has been compared again inside the locked authorization.
function assertResponseRecord(record, key) {
  const c = record?.context;
  if (!c || ![1,2].includes(c.contractVersion) || record.idempotencyKey !== key || record.artifact?.kind !== 'response'
    || key !== acquisitionHash(Buffer.from(canonical({ kind: 'response', reservationId: c.reservationId })))) throw invalid();
  for (const value of [record.taskId,record.runId,c.attemptId,c.reservationId,c.authorizationId,c.target?.sourceId,c.provider?.sourceId]) id(value);
  if (c.provider.sourceKey !== 'firecrawl' || c.provider.url !== ENDPOINT || c.target.sourceId === c.provider.sourceId
    || canonical(c.request) !== canonical(firecrawlRequest(c.contractVersion,c.target.url))
    || record.artifact.sourceId !== c.provider.sourceId || record.artifact.runId !== record.runId
    || record.artifact.usageTerms !== c.provider.usageTerms || record.artifact.sourceUrl !== ENDPOINT
    || record.artifact.storageBucket !== ARTIFACT_BUCKET
    || record.artifact.storagePath !== `acquisitions/${key}/${record.artifact.sha256}`
    || record.http?.finalUrl !== ENDPOINT || canonical(record.http.redirects) !== '[]'
    || record.artifact.provenanceStatus !== 'incomplete' || record.artifact.edition !== null
    || record.artifact.documentDate !== null || record.artifact.publishedAt !== null) throw invalid();
  if (Buffer.byteLength(canonical(c)) > 65536) throw invalid();
}

export async function persistFirecrawlResponse({ capture, credential, targetSource, providerSource, targetUrl,
  task, attemptId, reservationId, authorizationId, repository, storage }) {
  if (typeof credential !== 'string' || !/^[\x21-\x7e]{1,4096}$/u.test(credential)) {
    throw acquisitionError('INVALID_CREDENTIAL', 'An in-memory remote credential is required');
  }
  // Search raw metadata before validation errors or persistence can expose it.
  let metadata;
  try {
    metadata = { capture: capture && Object.fromEntries(Object.entries(capture).filter(([key]) => key !== 'bytes')),
      targetSource, providerSource, targetUrl, task, attemptId, reservationId, authorizationId };
    canonical(metadata);
  }
  catch { throw invalid(); }
  if ((Buffer.isBuffer(capture?.bytes) && capture.bytes.includes(Buffer.from(credential))) || containsSecret(metadata, credential)) throw secret();
  plain(capture, ['bytes','byteLength','statusCode','receivedAt','endpoint','contractVersion','headers']);
  plain(capture.headers, ['contentType','date','retryAfter']);
  if (!Buffer.isBuffer(capture.bytes) || capture.bytes.length > MAX_DOCUMENT_BYTES || capture.byteLength !== capture.bytes.length
    || capture.endpoint !== ENDPOINT || ![1,2].includes(capture.contractVersion)
    || !Number.isInteger(capture.statusCode) || capture.statusCode < 200 || capture.statusCode > 599
    || (capture.statusCode >= 300 && capture.statusCode < 400)
    || typeof capture.receivedAt !== 'string' || !Number.isFinite(Date.parse(capture.receivedAt))
    || Object.values(capture.headers).some((value) => value !== null && (typeof value !== 'string' || value.length > 4096 || /[\r\n]/u.test(value)))) throw invalid();
  const bytes = Buffer.from(capture.bytes);
  const headers = { ...capture.headers };
  task = { id: id(task?.id), runId: id(task?.runId) };
  const target = { sourceId: id(targetSource?.id), sourceKey: text(targetSource?.sourceKey), url: text(targetUrl), usageTerms: text(targetSource?.usageTerms) };
  const provider = { sourceId: id(providerSource?.id), sourceKey: text(providerSource?.sourceKey), url: ENDPOINT, usageTerms: text(providerSource?.usageTerms) };
  if (targetSource.retentionAllowed !== true || providerSource.retentionAllowed !== true || provider.sourceKey !== 'firecrawl' || target.sourceId === provider.sourceId) throw invalid();
  let parsed;
  try { parsed = new URL(target.url); validateSourceUrl(target.url, [parsed.hostname]); } catch { throw invalid(); }
  if (capture.contractVersion===2 && parsed.href!==target.url) throw invalid();
  const context = { contractVersion: capture.contractVersion, attemptId: id(attemptId), reservationId: id(reservationId), authorizationId: id(authorizationId),
    target, provider, request: firecrawlRequest(capture.contractVersion,target.url) };
  const idempotencyKey = acquisitionHash(Buffer.from(canonical({ kind: 'response', reservationId })));
  const sha256 = acquisitionHash(bytes);
  const contentType = headers.contentType?.split(';')[0].trim().toLowerCase();
  const record = { idempotencyKey, taskId: task.id, runId: task.runId, context,
    artifact: { sourceId: provider.sourceId, runId: task.runId, kind: 'response', sha256,
      storageBucket: ARTIFACT_BUCKET, storagePath: `acquisitions/${idempotencyKey}/${sha256}`, sourceUrl: ENDPOINT,
      mediaType: DEFAULT_MEDIA_TYPES.includes(contentType) ? contentType : 'application/octet-stream', byteLength: bytes.length,
      edition: null, documentDate: null, publishedAt: null, acquiredAt: capture.receivedAt,
      usageTerms: provider.usageTerms, provenanceStatus: 'incomplete' },
    http: { finalUrl: ENDPOINT, statusCode: capture.statusCode, redirects: [], headers } };
  if (containsSecret(record, credential)) throw secret();
  assertResponseRecord(record, idempotencyKey);
  dependencies(repository, storage);
  return repository.withArtifactLock(idempotencyKey, () => persistCapturedBytes({ record, bytes,
    authorization: responseAuthorization(record), repository, storage }));
}

async function lockedResponse({ idempotencyKey, repository, storage }, callback) {
  dependencies(repository, storage);
  if (!/^[a-f0-9]{64}$/.test(idempotencyKey ?? '')) throw invalid();
  return repository.withArtifactLock(idempotencyKey, async () => {
    const preliminary = await repository.readResponseIntent(idempotencyKey);
    if (!preliminary) throw acquisitionError('RESPONSE_INTENT_MISSING', 'Response intent is unavailable');
    assertResponseRecord(preliminary.record, idempotencyKey);
    return callback(preliminary, responseAuthorization(preliminary.record));
  });
}

export async function recoverFirecrawlResponse(input) {
  return lockedResponse(input, async ({ record }, authorization) => {
    const saved = await persistCapturedBytes({ record, authorization, repository: input.repository, storage: input.storage });
    if (saved.missingBytes) throw acquisitionError('RESPONSE_BYTES_MISSING', 'Response bytes are unavailable');
    return saved;
  });
}

export async function replayFirecrawlResponse(input) {
  return lockedResponse(input, async (preliminary, authorization) => input.repository.withAuthorizedAcquisition(authorization, async () => {
    const current = await input.repository.readResponseIntent(input.idempotencyKey);
    if (!current || canonical(current) !== canonical(preliminary) || current.status !== 'completed') {
      throw acquisitionError('RESPONSE_NOT_COMPLETED', 'Replay requires a completed response intent');
    }
    const record = await input.repository.findIntent(input.idempotencyKey);
    if (!record || canonical(record) !== canonical(current.record)) throw invalid();
    const saved = await input.repository.findAcquisition(input.idempotencyKey);
    if (!saved || (saved.artifact_id ?? saved.id) !== current.artifact_id) throw invalid();
    const a = record.artifact;
    await input.storage.assertPrivateLocal(a.storageBucket);
    const bytes = await input.storage.getIfExists({ bucket: a.storageBucket, path: a.storagePath, sha256: a.sha256 });
    if (bytes === null) throw acquisitionError('RESPONSE_BYTES_MISSING', 'Response bytes are unavailable');
    assertCapturedBytes(bytes, a, 'INVALID_RESPONSE');
    return { artifactId: current.artifact_id, contractVersion: record.context.contractVersion, statusCode: record.http.statusCode,
      payload: decodeFirecrawlResponse({ bytes, sha256: a.sha256, byteLength: a.byteLength, contractVersion: record.context.contractVersion }) };
  }));
}
