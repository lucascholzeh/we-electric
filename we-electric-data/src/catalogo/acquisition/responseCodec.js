import { acquisitionError } from './http.js';
import { assertCapturedBytes } from './persist.js';

export function decodeFirecrawlResponse({ bytes, sha256, byteLength, contractVersion }) {
  if (![1,2].includes(contractVersion)) throw acquisitionError('RESPONSE_VERSION', 'Unsupported response contract version');
  assertCapturedBytes(bytes, { sha256, byteLength }, 'INVALID_RESPONSE');
  let payload;
  try { payload = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
  catch { throw acquisitionError('RESPONSE_JSON', 'Response is not a valid UTF-8 JSON object'); }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw acquisitionError('RESPONSE_JSON', 'Response is not a valid UTF-8 JSON object');
  }
  return payload;
}
