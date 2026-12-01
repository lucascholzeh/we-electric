import { createHash } from 'node:crypto';
import { assertLocalUrl } from '../../localSafety.js';

export const MAX_ASSET_BYTES = 50 * 1024 * 1024;
export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
export function fail(code) { throw Object.assign(new Error(code), { code }); }

export function assertTransferSource({ connectionString, url }) {
  assertLocalUrl(connectionString, 'DATABASE_URL'); assertLocalUrl(url, 'SUPABASE_URL');
  const db = new URL(connectionString);
  if (db.hostname !== '127.0.0.1' || db.port !== '15422' || db.pathname !== '/postgres'
    || url !== 'http://127.0.0.1:15421') fail('TRANSFER_SOURCE_REFUSED');
}

// UUID lease identifiers are operational history, never bearer credentials.
// No payload is logged, redacted or silently omitted: a finding aborts export.
export function documentReview(asset, patternClass) {
  const diagnostic = { artifactId: asset.id, mediaType: asset.media_type, patternClass };
  throw Object.assign(new Error('TRANSFER_DOCUMENT_REVIEW_REQUIRED'), { code: 'TRANSFER_DOCUMENT_REVIEW_REQUIRED', diagnostic });
}

export function inspectText(value, knownSecrets = [], { asset, allowedContacts = [] } = {}) {
  const text = String(value);
  const patterns = [
    /-----BEGIN (?:[A-Z ]*PRIVATE KEY|OPENSSH PRIVATE KEY)-----/iu,
    /\b(?:eyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}|sk-(?:proj-)?[A-Za-z0-9_-]{20,}|sb_secret_[A-Za-z0-9_-]{12,}|fc-[a-f0-9]{20,})\b/u,
    /["'](?:authorization|apikey|api_key|access_token|refresh_token|service_role_key|password|client_secret|private_key|secret_key)["']\s*:/iu,
    /\bBearer\s+[A-Za-z0-9._~+/-]{12,}/iu,
    /(?:postgres(?:ql)?:\/\/|https?:\/\/)[^\s/"']+:[^\s/@"']+@/iu,
    /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/u,
    /["'](?:cpf|cnpj_cliente|customer_email|customer_phone|customer_name|nome_cliente|telefone_cliente)["']\s*:/iu,
  ];
  const pending = [text];
  for (let depth = 0; depth < 5 && pending.length; depth++) {
    const current = pending.splice(0);
    for (const item of current) {
      if (patterns.some(pattern => pattern.test(item)) || knownSecrets.some(secret => secret.length > 0 && item.includes(secret))) fail('TRANSFER_SENSITIVE_CONTENT');
      for (const [contact] of item.matchAll(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/gu)) {
        if (!allowedContacts.includes(contact.toLowerCase())) {
          if (asset) documentReview(asset, 'email_contact');
          fail('TRANSFER_SENSITIVE_CONTENT');
        }
      }
      // Inspect decoded JSON string tokens, including JSON embedded in a JSONB
      // string, without ever parsing row numbers or re-encoding exported rows.
      for (const match of item.matchAll(/"(?:\\.|[^"\\])*"/gu)) {
        if (!match[0].includes('\\')) continue;
        // PDF/ZIP bytes and HTML scripts may contain quoted sequences which
        // are not JSON strings. Their parse failure is not evidence of a secret.
        // Actual JSON assets are separately validated before archive completion.
        try { pending.push(JSON.parse(match[0])); } catch { /* scan raw text only */ }
      }
    }
  }
  if (pending.length) fail('TRANSFER_DOCUMENT_REVIEW_REQUIRED');
}

export function collectKnownSecrets(environment, connectionString) {
  return [...new Set([
    ...Object.entries(environment).filter(([key]) => /(?:SECRET|TOKEN|PASSWORD|API_KEY|SERVICE_ROLE_KEY)/u.test(key)).map(([, value]) => value),
    connectionString,
    // The fixed, public local default "postgres" is also a provenance actor.
    // Treat nondefault DB passwords as known secrets, including short values.
    ...(decodeURIComponent(new URL(connectionString).password) === 'postgres' ? [] : [decodeURIComponent(new URL(connectionString).password)]),
  ].filter(value => typeof value === 'string' && value.length > 0))];
}

export async function inspectAsset(bytes, mediaType, knownSecrets, context = {}) {
  if (!Buffer.isBuffer(bytes) || bytes.length > MAX_ASSET_BYTES) fail('TRANSFER_ASSET_SIZE');
  inspectText(bytes.toString('utf8'), knownSecrets, context);
  if (/^(?:application\/json|text\/(?:plain|html|csv)|application\/x-ndjson)(?:;|$)/u.test(mediaType)) {
    const text = bytes.toString('utf8');
    if (!Buffer.from(text).equals(bytes) || bytes.includes(0) || bytes.subarray(0, 4).toString() === '%PDF'
      || bytes.subarray(0, 2).toString() === 'PK') fail('TRANSFER_DOCUMENT_REVIEW_REQUIRED');
    if (mediaType.startsWith('application/json')) {
      try { JSON.parse(text); } catch { fail('TRANSFER_DOCUMENT_REVIEW_REQUIRED'); }
    }
    return;
  }
  // Original PDF/XLSX bytes are NEVER interpreted in this privileged process.
  // The transfer lineage layer requires already preserved, isolated extraction
  // JSON linked by parent/source/input digest and approved parser descriptor.
  if (context.preservedExtractionValidated && ['application/pdf',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-excel'].includes(mediaType)) return;
  if (context.asset) documentReview(context.asset, 'isolated_extraction_missing');
  fail('TRANSFER_DOCUMENT_REVIEW_REQUIRED');
}
