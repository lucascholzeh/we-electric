import { createHash } from 'node:crypto';
import { assertLocalUrl } from '../localSafety.js';

const BUCKET = 'catalogo-artifacts';
const MAX_BYTES = 50 * 1024 * 1024;
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');

export class PrivateLocalStorage {
  #url; #key; #fetch;
  constructor({ url, key, fetchImpl = globalThis.fetch }) {
    this.#url = assertLocalUrl(url, 'SUPABASE_URL').replace(/\/$/, '');
    if (!key || typeof key !== 'string') throw new Error('Local Storage credential required');
    this.#key = key;
    this.#fetch = fetchImpl;
  }

  async #request(path, options = {}) {
    return this.#fetch(`${this.#url}/storage/v1/${path}`, { ...options, redirect: 'error', signal: AbortSignal.timeout(30_000),
      headers: { ...options.headers, authorization: `Bearer ${this.#key}`, apikey: this.#key } });
  }

  async assertPrivateLocal() {
    const response = await this.#request(`bucket/${BUCKET}`);
    if (!response.ok) throw new Error('Private local bucket is unavailable');
    const bytes = await boundedBytes(response, 16_384);
    let bucket;
    try { bucket = JSON.parse(bytes.toString('utf8')); } catch { throw new Error('Invalid local bucket response'); }
    if (bucket.id !== BUCKET || bucket.public !== false) throw new Error('Catalogue bucket must be private');
  }

  #path(bucket, path) {
    if (bucket !== BUCKET || typeof path !== 'string' || !/^[a-zA-Z0-9/_.,-]+$/.test(path)
      || path.startsWith('/') || path.split('/').some((part) => !part || part === '.' || part === '..')) throw new Error('Invalid private object path');
    return path.split('/').map(encodeURIComponent).join('/');
  }

  async putImmutable({ bucket, path, bytes, mediaType, sha256 }) {
    const encoded = this.#path(bucket, path);
    if (!Buffer.isBuffer(bytes) || bytes.length > MAX_BYTES || digest(bytes) !== sha256) throw new Error('Object hash or size mismatch');
    await this.assertPrivateLocal();
    const response = await this.#request(`object/${BUCKET}/${encoded}`, { method: 'POST', headers: { 'content-type': mediaType, 'x-upsert': 'false' }, body: bytes });
    if (response.ok) return { reused: false };
    // A crash after upload can leave an immutable object before its SQL row.
    // Reuse only after a protected read verifies the actual original bytes.
    if (![400,409].includes(response.status)) throw new Error(`Local Storage upload failed (${response.status})`);
    const existing = await this.get({ bucket, path, sha256 });
    if (!existing.equals(bytes)) throw new Error('Immutable object already has different bytes');
    return { reused: true };
  }

  async get({ bucket, path, sha256 }) {
    const bytes = await this.getIfExists({ bucket, path, sha256 });
    if (bytes === null) throw new Error('Private original is unavailable (404)');
    return bytes;
  }

  async getIfExists({ bucket, path, sha256 }) {
    const encoded = this.#path(bucket, path);
    await this.assertPrivateLocal();
    const response = await this.#request(`object/authenticated/${BUCKET}/${encoded}`);
    // Storage may encode NoSuchKey as HTTP 400. Only that explicit response
    // means absence; permission failures and outages must never trigger HTTP again.
    if (response.status === 404 || response.status === 400) {
      const detail = await boundedBytes(response, 16_384);
      let error;
      try { error = JSON.parse(detail.toString('utf8')); } catch { /* Not a recognized missing-object response. */ }
      if (error?.code === 'NoSuchKey' || error?.error === 'not_found'
        || error?.error === 'Not Found' && String(error?.statusCode) === '404') return null;
      throw new Error(`Private original is unavailable (${response.status})`);
    }
    if (!response.ok) throw new Error(`Private original is unavailable (${response.status})`);
    const bytes = await boundedBytes(response, MAX_BYTES);
    if (digest(bytes) !== sha256) throw new Error('Private original hash mismatch');
    return bytes;
  }
}

async function boundedBytes(response, limit) {
  const length = response.headers.get('content-length');
  if (length && (!/^\d+$/.test(length) || Number(length) > limit)) throw new Error('Local Storage response exceeds limit');
  const chunks = []; let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > limit) throw new Error('Local Storage response exceeds limit');
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}
