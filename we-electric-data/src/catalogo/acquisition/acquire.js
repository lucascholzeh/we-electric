import { createHash } from 'node:crypto';
import { acquisitionError, downloadArtifact, MAX_DOCUMENT_BYTES } from './http.js';
import { ARTIFACT_BUCKET, acquisitionHash, canonical, persistCapturedBytes } from './persist.js';
export { ARTIFACT_BUCKET, acquisitionHash } from './persist.js';

function required(value, field) {
  if (typeof value !== 'string' || !value.trim() || value.length > 4096) {
    throw acquisitionError('INVALID_ACQUISITION', `${field} is required`);
  }
  return value;
}

// Preparation commits metadata before upload. Finalization holds authorization
// locks through Storage and SQL. A prepared intent survives rollback and recovers
// uploaded originals without contacting their source. A new capture needs a new
// task/context, including when the URL now serves different bytes.
// No parser, environment loader, credentials, or production client is imported.
export async function acquireArtifact({ source, task, url, context = {}, repository, storage, http = downloadArtifact, httpOptions = {} }) {
  source = { ...source };
  task = { ...task };
  required(source?.id, 'source.id');
  required(task?.id, 'task.id');
  required(task?.runId, 'task.runId');
  required(url, 'url');
  required(source?.usageTerms, 'source.usageTerms');
  if (source.retentionAllowed !== true) throw acquisitionError('RETENTION_FORBIDDEN', 'Source retention permission is required');
  if (!repository?.withAuthorizedAcquisition || !repository.withArtifactLock || !repository.findAcquisition || !repository.recordAcquisition
    || !repository.findIntent || !repository.prepareAcquisition || !storage?.assertPrivateLocal || !storage.putImmutable || !storage.getIfExists) {
    throw acquisitionError('INVALID_ACQUISITION', 'A transactional repository and private local immutable storage are required');
  }
  if (!context || Object.getPrototypeOf(context) !== Object.prototype) throw acquisitionError('INVALID_CONTEXT', 'Acquisition context must be a JSON object');
  const contextJson = canonical(context);
  if (Buffer.byteLength(contextJson) > 64 * 1024) throw acquisitionError('INVALID_CONTEXT', 'Acquisition context is too large');
  const preservedContext = JSON.parse(contextJson);
  const identity = canonical({ runId: task.runId, taskId: task.id, sourceId: source.id, url, context: preservedContext });
  const idempotencyKey = createHash('sha256').update(identity).digest('hex');
  const download = async () => {
    const result = await http(url, httpOptions);
    if (!Buffer.isBuffer(result?.bytes) || result.bytes.length > MAX_DOCUMENT_BYTES
      || result.byteLength !== result.bytes.length || typeof result.mediaType !== 'string' || !result.mediaType
      || typeof result.acquiredAt !== 'string' || !Number.isFinite(Date.parse(result.acquiredAt))) {
      throw acquisitionError('INVALID_DOWNLOAD', 'Acquisition transport returned an invalid original document');
    }
    return { ...result, bytes: Buffer.from(result.bytes) };
  };
  return repository.withArtifactLock(idempotencyKey, async () => {
    let bytes;
    const loaded = await repository.withAuthorizedAcquisition({ source, task }, async () => {
      const previous = await repository.findAcquisition(idempotencyKey);
      if (previous) return { previous };
      const intent = await repository.findIntent(idempotencyKey);
      return { record: intent };
    });
    if (loaded.previous) return { ...loaded.previous, reused: true };
    let record = loaded.record;
    if (!record) {
      await storage.assertPrivateLocal(ARTIFACT_BUCKET);
      const result = await download();
      bytes = result.bytes;
      const sha256 = acquisitionHash(bytes);
      record = {
      idempotencyKey, taskId: task.id, runId: task.runId, context: preservedContext,
      artifact: {
        sourceId: source.id, runId: task.runId, kind: 'original', sha256,
        storageBucket: ARTIFACT_BUCKET, storagePath: `acquisitions/${idempotencyKey}/${sha256}`, sourceUrl: url,
        mediaType: result.mediaType, byteLength: bytes.length,
        edition: source.edition ?? null, documentDate: source.documentDate ?? null,
        publishedAt: source.publishedAt ?? null, acquiredAt: result.acquiredAt,
        usageTerms: source.usageTerms, provenanceStatus: source.provenanceStatus === 'documented' ? 'documented' : 'incomplete',
      },
      http: {
        finalUrl: result.finalUrl, statusCode: result.statusCode,
        redirects: result.redirects, headers: result.headers,
      },
      };
      // Reject lossy metadata before the durable JSONB write.
      canonical(record);
    }
    const finalize = () => persistCapturedBytes({ record, bytes, authorization: { source, task }, repository, storage });
    const saved = await finalize();
    if (!saved.missingBytes) return saved;
    // Only free direct originals may download again after a missing object.
    bytes = (await download()).bytes;
    return finalize();
  });
}
