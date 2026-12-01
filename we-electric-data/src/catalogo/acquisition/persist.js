import { createHash } from 'node:crypto';
import { acquisitionError, MAX_DOCUMENT_BYTES } from './http.js';

export const ARTIFACT_BUCKET = 'catalogo-artifacts';

export function canonical(value) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number' && Number.isFinite(value)) return JSON.stringify(value);
  if (Array.isArray(value)) return `[${Array.from(value, canonical).join(',')}]`;
  if (value && Object.getPrototypeOf(value) === Object.prototype) {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
  }
  throw acquisitionError('INVALID_CONTEXT', 'Acquisition context must contain only JSON values');
}

export function acquisitionHash(bytes) {
  if (!Buffer.isBuffer(bytes)) throw new TypeError('Artifact bytes must be a Buffer');
  return createHash('sha256').update(bytes).digest('hex');
}

export function assertCapturedBytes(bytes, artifact, code = 'INVALID_ORIGINAL') {
  if (!Buffer.isBuffer(bytes) || bytes.length > MAX_DOCUMENT_BYTES || bytes.length !== artifact.byteLength
    || acquisitionHash(bytes) !== artifact.sha256) {
    throw acquisitionError(code, 'Stored bytes do not match durable acquisition intent');
  }
}

// Caller holds the identity lock. Metadata commits before Storage, then the
// authorization locks remain held through upload and SQL finalization.
export async function persistCapturedBytes({ record, bytes, authorization, repository, storage }) {
  const response = record.artifact.kind === 'response';
  if (bytes !== undefined) assertCapturedBytes(bytes, record.artifact, response ? 'INVALID_RESPONSE' : 'ORIGINAL_CHANGED');
  const loaded = await repository.withAuthorizedAcquisition(authorization, async () => {
    const intent = await repository.findIntent(record.idempotencyKey);
    if (intent && canonical(intent) !== canonical(record)) {
      throw acquisitionError('ACQUISITION_CONFLICT', 'Capture differs from durable acquisition intent');
    }
    if (!intent) await repository.prepareAcquisition(record);
    return intent ?? record;
  });
  return repository.withAuthorizedAcquisition(authorization, async () => {
    const current = await repository.findIntent(record.idempotencyKey);
    if (!current || canonical(current) !== canonical(loaded)) {
      throw acquisitionError('ACQUISITION_CONFLICT', 'Durable acquisition intent differs');
    }
    const a = current.artifact;
    await storage.assertPrivateLocal(a.storageBucket);
    const object = { bucket: a.storageBucket, path: a.storagePath, sha256: a.sha256 };
    const existing = await storage.getIfExists(object);
    if (existing === null) {
      if (bytes === undefined) return { missingBytes: true };
      await storage.putImmutable({ ...object, bytes, mediaType: a.mediaType });
    } else assertCapturedBytes(existing, a, response ? 'INVALID_RESPONSE' : 'INVALID_ORIGINAL');
    const previous = await repository.findAcquisition(record.idempotencyKey);
    if (previous) return { ...previous, reused: true };
    const saved = await repository.recordAcquisition(current);
    return { ...saved, reused: false };
  });
}
