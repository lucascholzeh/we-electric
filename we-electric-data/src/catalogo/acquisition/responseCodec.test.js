import { describe, expect, it } from 'vitest';
import { decodeFirecrawlResponse } from './responseCodec.js';
import { acquisitionHash } from './persist.js';

function input(body) { const bytes = Buffer.isBuffer(body) ? body : Buffer.from(body); return { bytes, sha256: acquisitionHash(bytes), byteLength: bytes.length, contractVersion: 1 }; }

describe('response codec integrity before interpretation', () => {
  it('preserves error envelopes, unknown fields, URLs and base64 without fetching or interpreting them', () => {
    const value = { success: false, error: 'Rate limited', extra: { url: 'https://outside.example/', base64: 'AQID' }, credits: 7 };
    expect(decodeFirecrawlResponse(input(JSON.stringify(value)))).toEqual(value);
  });
  it.each(['','no JSON','null','true','42','"string"','[]',Buffer.from([0xff,0xfe])])('rejects invalid JSON/object/UTF-8 %j with constant diagnostics', (body) => {
    expect(() => decodeFirecrawlResponse(input(body))).toThrow(expect.objectContaining({ code: 'RESPONSE_JSON', message: 'Response is not a valid UTF-8 JSON object' }));
  });
  it.each(['hash','length','version','buffer','oversized'])('checks %s before decoding', (mutation) => {
    const value = input('not JSON');
    if (mutation === 'hash') value.sha256 = '0'.repeat(64);
    if (mutation === 'length') value.byteLength++;
    if (mutation === 'version') value.contractVersion = 3;
    if (mutation === 'buffer') value.bytes = 'not buffer';
    if (mutation === 'oversized') value.bytes = Buffer.alloc(52428801);
    expect(() => decodeFirecrawlResponse(value)).toThrow(expect.objectContaining({ code: mutation === 'version' ? 'RESPONSE_VERSION' : 'INVALID_RESPONSE' }));
  });
});
