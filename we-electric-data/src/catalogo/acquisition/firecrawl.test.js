import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFirecrawlTransport, FIRECRAWL_CONTRACT_VERSION, FIRECRAWL_ENDPOINT, scrapeFirecrawl } from './firecrawl.js';
import { MAX_DOCUMENT_BYTES } from './http.js';
import { firecrawlRequest } from './firecrawlContract.js';

// Synthetic fixtures only: no provider receipt, balance or authorization proof.
const credential = 'synthetic-test-credential';
const publicAddress = { address: '93.184.216.34', family: 4 };
const input = {
  url: 'https://manufacturer.example/technical/document.pdf',
  allowedHosts: ['manufacturer.example'], allowedPathPrefixes: ['/technical/'], credential,
};
const syntheticBytes = Buffer.from('{"success":true,"data":{"markdown":"synthetic"}}\n');

function setup(spec = {}, options = {}) {
  const requests = [];
  const request = vi.fn((settings, callback) => {
    const req = new EventEmitter();
    req.destroy = vi.fn();
    req.end = vi.fn((body) => {
      requests.push({ settings, body });
      queueMicrotask(() => {
        if (spec.networkError) { req.emit('error', new Error(`${credential} synthetic error`)); return; }
        if (spec.requestAbort) { req.emit('abort'); return; }
        if (spec.requestClose) { req.emit('close'); return; }
        const socket = new EventEmitter();
        socket.remoteAddress = spec.remoteAddress ?? publicAddress.address;
        socket.authorized = spec.authorized ?? true;
        if (!spec.noSocket) { req.emit('socket', socket); socket.emit('secureConnect'); }
        if (req.destroy.mock.calls.length || spec.hang) return;
        const res = new PassThrough();
        res.statusCode = spec.status ?? 200;
        res.headers = { 'content-type': 'application/json', ...spec.headers };
        res.complete = spec.complete ?? true;
        callback(res);
        if (res.destroyed) return;
        if (spec.abort) { res.emit('aborted'); return; }
        if (spec.streamError) { res.emit('error', new Error(`${credential} stream failure`)); return; }
        for (const chunk of spec.chunks ?? [syntheticBytes]) res.write(chunk);
        if (spec.close) { res.destroy(); return; }
        if (!spec.bodyHang) res.end();
      });
    });
    return req;
  });
  const lookup = vi.fn(async () => [publicAddress]);
  const invoke = createFirecrawlTransport({ request, lookup, ...options });
  return { request, lookup, requests, invoke };
}

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllEnvs(); });

describe('disabled isolated connector', () => {
  it('blocks the native transport regardless of caller flags or verified budget', async () => {
    const lookup = vi.fn();
    const options = { ...input, enabled: true, paidConnectorEnabled: true, budgetVerified: true, authorized: true };
    await expect(scrapeFirecrawl(options)).rejects.toMatchObject({ code: 'FIRECRAWL_DISABLED' });
    await expect(createFirecrawlTransport({ lookup })(options)).rejects.toMatchObject({ code: 'FIRECRAWL_DISABLED' });
    expect(lookup).not.toHaveBeenCalled();
  });

  it('imports without reading legacy configuration or starting network activity', async () => {
    vi.resetModules();
    vi.doMock('node:https', () => ({ request: vi.fn(() => { throw new Error('Network forbidden during import'); }) }));
    vi.doMock('node:dns/promises', () => ({ lookup: vi.fn(() => { throw new Error('DNS forbidden during import'); }) }));
    vi.doMock('../../config.js', () => { throw new Error('Legacy config forbidden'); });
    vi.doMock('../../logger.js', () => { throw new Error('Legacy logger forbidden'); });
    vi.doMock('../../firecrawl/client.js', () => { throw new Error('Legacy client forbidden'); });
    vi.stubEnv('FIRECRAWL_API_KEY', '');
    vi.stubEnv('DATABASE_URL', '');
    try {
      const module = await import('./firecrawl.js');
      const https = await import('node:https');
      const dns = await import('node:dns/promises');
      expect(module.FIRECRAWL_ENDPOINT).toBe(FIRECRAWL_ENDPOINT);
      expect(https.request).not.toHaveBeenCalled();
      expect(dns.lookup).not.toHaveBeenCalled();
    } finally {
      for (const name of ['node:https', 'node:dns/promises', '../../config.js', '../../logger.js', '../../firecrawl/client.js']) vi.doUnmock(name);
      vi.resetModules();
    }
  });

  it('never loads a credential from the environment', async () => {
    vi.stubEnv('FIRECRAWL_API_KEY', credential);
    const mock = setup();
    await expect(mock.invoke({ ...input, credential: undefined })).rejects.toMatchObject({ code: 'INVALID_CREDENTIAL' });
    expect(mock.lookup).not.toHaveBeenCalled();
    expect(mock.request).not.toHaveBeenCalled();
  });

  it.each([undefined, null, '', 'contains whitespace', 'line\nbreak', 'x'.repeat(4097)])('rejects invalid in-memory credentials %#', async (value) => {
    const mock = setup();
    await expect(mock.invoke({ ...input, credential: value })).rejects.toMatchObject({ code: 'INVALID_CREDENTIAL' });
    expect(mock.lookup).not.toHaveBeenCalled();
    expect(mock.request).not.toHaveBeenCalled();
  });
});

describe('fixed request and public pinned TLS socket', () => {
  it('sends precisely the fixed v2 request and tags the complete capture v2', async () => {
    const mock=setup({}, { contractVersion:2 });
    const capture=await mock.invoke({ ...input,formats:['markdown'],parsers:['pdf'],proxy:'auto',redactPII:true });
    expect(JSON.parse(mock.requests[0].body.toString())).toEqual(firecrawlRequest(2,input.url));
    expect(capture.contractVersion).toBe(2);expect(mock.request).toHaveBeenCalledTimes(1);
  });
  it('rejects a v2 URL that would differ from its persisted spelling before API DNS', async () => {
    const mock=setup({}, { contractVersion:2 });
    await expect(mock.invoke({ ...input,url:'https://MANUFACTURER.example/technical/document.pdf' })).rejects.toMatchObject({ code:'UNSAFE_URL' });
    expect(mock.lookup).not.toHaveBeenCalled();expect(mock.request).not.toHaveBeenCalled();
  });
  it('sends the exact contract to a fixed endpoint, ignoring payload overrides', async () => {
    const mock = setup();
    await mock.invoke({ ...input, endpoint: 'https://evil.example/', headers: { Authorization: 'evil' }, timeout: 1, formats: ['rawHtml'] });
    const { settings, body } = mock.requests[0];
    expect(body.toString()).toBe(JSON.stringify({ url: input.url, timeout: 60000, maxAge: 0, storeInCache: false, skipTlsVerification: false }));
    expect(settings).toMatchObject({ protocol: 'https:', hostname: 'api.firecrawl.dev', path: '/v2/scrape', port: 443, method: 'POST', servername: 'api.firecrawl.dev', rejectUnauthorized: true, agent: false, autoSelectFamily: false, family: 4 });
    expect(settings.headers).toEqual({ Authorization: `Bearer ${credential}`, Accept: 'application/json', 'Content-Type': 'application/json', 'Accept-Encoding': 'identity', 'Content-Length': String(body.length) });
    expect(mock.lookup).toHaveBeenCalledExactlyOnceWith('api.firecrawl.dev', { all: true, verbatim: true });
    const callback = vi.fn();
    settings.lookup('api.firecrawl.dev', { all: true }, callback);
    expect(callback).toHaveBeenCalledWith(null, [publicAddress]);
    expect(mock.lookup).toHaveBeenCalledTimes(1);
  });

  it.each([
    { url: 'http://manufacturer.example/technical/a' }, { url: 'https://evil.example/technical/a' },
    { url: 'https://manufacturer.example/other/a' }, { url: 'https://manufacturer.example/technical/%2f../a' },
    { url: 'https://user:pass@manufacturer.example/technical/a' }, { allowedPathPrefixes: undefined },
    { allowedPathPrefixes: [] }, { allowedHosts: undefined },
  ])('rejects unsafe target before API DNS %#', async (changes) => {
    const mock = setup();
    await expect(mock.invoke({ ...input, ...changes })).rejects.toMatchObject({ code: 'UNSAFE_URL' });
    expect(mock.lookup).not.toHaveBeenCalled();
    expect(mock.request).not.toHaveBeenCalled();
  });

  it.each([[], [{ address: '127.0.0.1', family: 4 }], [publicAddress, { address: '10.0.0.1', family: 4 }], [{ ...publicAddress, family: 6 }]])('rejects unsafe API DNS %#', async (addresses) => {
    const mock = setup();
    mock.lookup.mockResolvedValue(addresses);
    await expect(mock.invoke(input)).rejects.toMatchObject({ code: 'FIRECRAWL_DNS' });
    expect(mock.request).not.toHaveBeenCalled();
  });

  it('sanitizes DNS failures and synchronous transport exceptions', async () => {
    const dnsFailure = setup();
    dnsFailure.lookup.mockRejectedValue(new Error(`DNS failed: ${credential}`));
    const dnsError = await dnsFailure.invoke(input).catch((error) => error);
    expect(dnsError).toMatchObject({ code: 'FIRECRAWL_DNS' });
    expect(`${dnsError.stack}${JSON.stringify(dnsError)}`).not.toContain(credential);
    expect(dnsFailure.request).not.toHaveBeenCalled();
    const requestFailure = setup();
    requestFailure.request.mockImplementation(() => { throw new Error(`Request failed: ${credential}`); });
    const requestError = await requestFailure.invoke(input).catch((error) => error);
    expect(requestError).toMatchObject({ code: 'FIRECRAWL_NETWORK' });
    expect(`${requestError.stack}${JSON.stringify(requestError)}`).not.toContain(credential);
    expect(requestFailure.request).toHaveBeenCalledTimes(1);
  });

  it.each([{ remoteAddress: '127.0.0.1' }, { authorized: false }, { noSocket: true }])('rejects an unvalidated TLS connection %#', async (spec) => {
    const mock = setup(spec);
    await expect(mock.invoke(input)).rejects.toMatchObject({ code: 'UNSAFE_CONNECTION' });
    expect(mock.request).toHaveBeenCalledTimes(1);
  });

  it('accepts an IPv4-mapped representation of the pinned public address', async () => {
    const mock = setup({ remoteAddress: `::ffff:${publicAddress.address}` });
    await expect(mock.invoke(input)).resolves.toMatchObject({ statusCode: 200 });
  });
});

describe('complete opaque response bytes and metadata', () => {
  it.each([200, 400, 401, 429, 500, 503])('preserves complete HTTP %i bytes without parsing or retrying', async (status) => {
    const bytes = Buffer.from([0xff, 0, 0x7b, 0x20, 0x0d, 0x0a]);
    const mock = setup({ status, chunks: [bytes.subarray(0, 2), bytes.subarray(2)], headers: { 'content-length': String(bytes.length), 'retry-after': '120' } });
    const result = await mock.invoke(input);
    expect(result).toMatchObject({ bytes, byteLength: bytes.length, statusCode: status, endpoint: FIRECRAWL_ENDPOINT, contractVersion: FIRECRAWL_CONTRACT_VERSION, headers: { contentType: 'application/json', retryAfter: '120' } });
    expect(Number.isFinite(Date.parse(result.receivedAt))).toBe(true);
    expect(mock.request).toHaveBeenCalledTimes(1);
  });

  it('uses the injected clock and returns no request or credential metadata', async () => {
    const timestamp = Date.parse('2026-10-30T12:00:00Z');
    const mock = setup({ headers: { authorization: credential, 'set-cookie': credential, date: credential, 'retry-after': credential, 'content-type': credential } }, { clock: { now: () => timestamp, setTimeout, clearTimeout } });
    const result = await mock.invoke(input);
    expect(result.receivedAt).toBe('2026-10-30T12:00:00.000Z');
    expect(result.headers).toEqual({ contentType: null, date: null, retryAfter: null });
    expect(JSON.stringify(result)).not.toContain(credential);
  });

  it.each([301, 302, 303, 304, 307, 308])('rejects HTTP %i without contacting a redirect destination', async (status) => {
    const mock = setup({ status, headers: { location: `https://evil.example/${credential}` } });
    await expect(mock.invoke(input)).rejects.toMatchObject({ code: 'FIRECRAWL_REDIRECT' });
    expect(mock.request).toHaveBeenCalledTimes(1);
    expect(mock.lookup).toHaveBeenCalledTimes(1);
    expect(mock.requests[0].settings.hostname).toBe('api.firecrawl.dev');
  });

  it.each([
    [{ abort: true }, 'FIRECRAWL_STREAM'], [{ close: true }, 'FIRECRAWL_STREAM'],
    [{ complete: false }, 'FIRECRAWL_STREAM'], [{ headers: { 'content-length': '999' } }, 'FIRECRAWL_STREAM'],
    [{ streamError: true }, 'FIRECRAWL_STREAM'], [{ networkError: true }, 'FIRECRAWL_NETWORK'],
    [{ requestAbort: true }, 'FIRECRAWL_NETWORK'], [{ requestClose: true }, 'FIRECRAWL_STREAM'],
  ])('rejects partial responses and transport failures without exposing secrets %#', async (spec, code) => {
    const mock = setup(spec);
    const error = await mock.invoke(input).catch((failure) => failure);
    expect(error).toMatchObject({ code });
    expect(error.bytes).toBeUndefined();
    expect(error.cause).toBeUndefined();
    expect(`${error.stack}${JSON.stringify(error)}`).not.toContain(credential);
    expect(mock.request).toHaveBeenCalledTimes(1);
  });
});

describe('response limits and total deadline', () => {
  it.each(['gzip', 'br', 'deflate', 'identity, gzip', ['identity']])('rejects unexpected content encoding %#', async (encoding) => {
    const mock = setup({ headers: { 'content-encoding': encoding } });
    await expect(mock.invoke(input)).rejects.toMatchObject({ code: 'COMPRESSED_RESPONSE' });
  });

  it.each([String(MAX_DOCUMENT_BYTES + 1), '-1', '1.5', 'invalid', ['1']])('rejects invalid or excessive content length %#', async (length) => {
    const mock = setup({ headers: { 'content-length': length } });
    await expect(mock.invoke(input)).rejects.toMatchObject({ code: 'DOCUMENT_TOO_LARGE' });
  });

  it('accepts exactly 50 MiB of opaque bytes', async () => {
    const bytes = Buffer.alloc(MAX_DOCUMENT_BYTES, 0x61);
    const mock = setup({ chunks: [bytes], headers: { 'content-length': String(MAX_DOCUMENT_BYTES), 'content-encoding': 'identity' } });
    const result = await mock.invoke(input);
    expect(result.byteLength).toBe(MAX_DOCUMENT_BYTES);
    expect(result.bytes.equals(bytes)).toBe(true);
  });

  it('rejects a streamed body exceeding the cap without content length', async () => {
    const mock = setup({ chunks: [Buffer.alloc(4), Buffer.from([1])] }, { maxBytes: 4 });
    await expect(mock.invoke(input)).rejects.toMatchObject({ code: 'DOCUMENT_TOO_LARGE' });
  });

  it.each([{ maxBytes: MAX_DOCUMENT_BYTES + 1 }, { maxBytes: 0 }, { timeoutMs: 120001 }, { timeoutMs: -1 }])('rejects limits above policy or invalid %#', async (options) => {
    const mock = setup({}, options);
    await expect(mock.invoke(input)).rejects.toMatchObject({ code: 'INVALID_LIMIT' });
    expect(mock.lookup).not.toHaveBeenCalled();
    expect(mock.request).not.toHaveBeenCalled();
  });

  it.each([{ hang: true }, { bodyHang: true }])('times out waiting for headers or body without retry %#', async (spec) => {
    vi.useFakeTimers();
    const mock = setup(spec, { timeoutMs: 100 });
    const assertion = expect(mock.invoke(input)).rejects.toMatchObject({ code: 'FIRECRAWL_TIMEOUT' });
    await vi.advanceTimersByTimeAsync(101);
    await assertion;
    expect(mock.request).toHaveBeenCalledTimes(1);
  });

  it('includes DNS in the deadline and forbids a late POST', async () => {
    vi.useFakeTimers();
    const mock = setup({}, { timeoutMs: 100 });
    let completeDns;
    mock.lookup.mockReturnValue(new Promise((resolve) => { completeDns = resolve; }));
    const assertion = expect(mock.invoke(input)).rejects.toMatchObject({ code: 'FIRECRAWL_TIMEOUT' });
    await vi.advanceTimersByTimeAsync(101);
    await assertion;
    completeDns([publicAddress]);
    await Promise.resolve();
    expect(mock.request).not.toHaveBeenCalled();
  });

  it('does not reset the deadline after DNS', async () => {
    vi.useFakeTimers();
    const mock = setup({ bodyHang: true }, { timeoutMs: 100 });
    mock.lookup.mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve([publicAddress]), 80)));
    const assertion = expect(mock.invoke(input)).rejects.toMatchObject({ code: 'FIRECRAWL_TIMEOUT' });
    await vi.advanceTimersByTimeAsync(101);
    await assertion;
    expect(mock.request).toHaveBeenCalledTimes(1);
  });
});
