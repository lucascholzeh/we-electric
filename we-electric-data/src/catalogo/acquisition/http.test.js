import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPinnedLookup, downloadArtifact, isPublicAddress, MAX_DOCUMENT_BYTES, resolvePublicAddresses, validateSourceUrl } from './http.js';

const URL = 'https://manufacturer.example/document.pdf';
const allowedHosts = ['manufacturer.example', 'cdn.example'];
const publicIp = { address: '93.184.216.34', family: 4 };

function transport(responses) {
  const requests = [];
  const sockets = [];
  const request = vi.fn((options, callback) => {
    requests.push(options);
    const req = new EventEmitter();
    req.destroy = vi.fn();
    req.end = () => queueMicrotask(() => {
      const spec = responses.shift();
      if (spec?.networkError) { req.emit('error', new Error('synthetic network failure')); return; }
      const socket = new EventEmitter();
      sockets.push(socket);
      socket.remoteAddress = spec?.remoteAddress ?? publicIp.address;
      req.emit('socket', socket);
      socket.emit('secureConnect');
      if (req.destroy.mock.calls.length) return;
      if (spec?.hang) return;
      const res = new PassThrough();
      res.statusCode = spec?.status ?? 200;
      res.headers = { 'content-type': 'application/pdf', ...spec?.headers };
      callback(res);
      if (spec?.abort) { res.emit('aborted'); return; }
      for (const chunk of spec?.chunks ?? [Buffer.from([0, 255, 80, 68, 70])]) res.write(chunk);
      res.end();
    });
    return req;
  });
  return { request, requests, sockets };
}

function setup(responses = [{}], options = {}) {
  const mock = transport(responses);
  const lookup = vi.fn(async () => [publicIp]);
  return { ...mock, lookup, options: { allowedHosts, lookup, request: mock.request, ...options } };
}

afterEach(() => vi.useRealTimers());

describe('public HTTPS destination validation', () => {
  it.each(['/other/file.pdf', '/inmetro-other/file.pdf', '/inmetro/%2e%2e/other.pdf', '/inmetro/%2f../other.pdf', '/inmetro/%252f../other.pdf'])('rejects source path escape before DNS: %s', async (path) => {
    const mock = setup([{}], { allowedPathPrefixes: ['/inmetro/'] });
    await expect(downloadArtifact(`https://manufacturer.example${path}`, mock.options)).rejects.toMatchObject({ code: 'UNSAFE_URL' });
    expect(mock.lookup).not.toHaveBeenCalled();
    expect(mock.request).not.toHaveBeenCalled();
  });

  it('enforces source paths on redirects before resolving the next hop', async () => {
    const mock = setup([{ status: 302, headers: { location: '/other/file.pdf' } }], { allowedPathPrefixes: ['/inmetro/'] });
    await expect(downloadArtifact('https://manufacturer.example/inmetro/index', mock.options)).rejects.toMatchObject({ code: 'UNSAFE_URL' });
    expect(mock.lookup).toHaveBeenCalledTimes(1);
    expect(mock.request).toHaveBeenCalledTimes(1);
  });

  it('accepts a document under the configured source path', async () => {
    const mock = setup([{}], { allowedPathPrefixes: ['/inmetro/'] });
    await expect(downloadArtifact('https://manufacturer.example/inmetro/document.pdf', mock.options)).resolves.toMatchObject({ statusCode: 200 });
  });
  it.each([
    '0.1.2.3', '10.0.0.1', '100.64.0.1', '100.127.255.255', '127.0.0.1',
    '169.254.169.254', '172.16.0.1', '172.31.255.255', '192.0.0.8', '192.0.2.1',
    '192.88.99.1', '192.168.0.1', '198.18.0.1', '198.19.255.255', '198.51.100.1',
    '203.0.113.1', '224.0.0.1', '255.255.255.255', '::', '::1', '::ffff:127.0.0.1',
    '::ffff:5db8:d822', '64:ff9b::5db8:d822', 'fe80::1', 'fc00::1', 'ff02::1',
    '2001::1', '2001:20::1', '2001:db8::1', '2002:5db8:d822::1', '3fff::1', 'invalid',
  ])('rejects nonpublic address %s', (address) => expect(isPublicAddress(address)).toBe(false));

  it.each(['1.1.1.1', '8.8.8.8', '93.184.216.34', '100.128.0.1', '172.32.0.1', '2606:4700:4700::1111', '2001:4860:4860::8888'])('accepts public address %s', (address) => expect(isPublicAddress(address)).toBe(true));

  it.each([
    'http://manufacturer.example/a', 'https://manufacturer.example:444/a',
    'https://user:pass@manufacturer.example/a', 'https://manufacturer.example/a#fragment',
    'https://manufacturer.example.evil/a', 'https://sub.manufacturer.example/a',
    'https://manufacturer.example./a', 'https://127.1/a', 'https://[::1]/a',
    'https://manufacturer.example\\@evil.example/a', 'https://manufacturer.example/a\n',
  ])('rejects unsafe URL %s', (value) => expect(() => validateSourceUrl(value, allowedHosts)).toThrow());

  it('requires explicit allowlist and accepts canonical HTTPS port', () => {
    expect(() => validateSourceUrl(URL)).toThrow();
    expect(validateSourceUrl('https://manufacturer.example:443/a', allowedHosts).port).toBe('');
  });

  it('rejects mixed public/private DNS and invalid families before request', async () => {
    for (const addresses of [[publicIp, { address: '127.0.0.1', family: 4 }], [{ ...publicIp, family: 6 }], []]) {
      const mock = setup();
      mock.lookup.mockResolvedValue(addresses);
      await expect(downloadArtifact(URL, mock.options)).rejects.toMatchObject({ code: 'UNSAFE_ADDRESS' });
      expect(mock.request).not.toHaveBeenCalled();
    }
  });

  it('pins the socket resolver without reconsulting DNS', async () => {
    const mock = setup();
    const result = await downloadArtifact(URL, mock.options);
    expect(result.bytes).toEqual(Buffer.from([0, 255, 80, 68, 70]));
    const options = mock.requests[0];
    expect(options).toMatchObject({ hostname: 'manufacturer.example', port: 443, servername: 'manufacturer.example', rejectUnauthorized: true, agent: false, autoSelectFamily: false, family: 4 });
    expect(options.headers['Accept-Encoding']).toBe('identity');
    expect(options.headers.Authorization).toBeUndefined();
    const callback = vi.fn();
    options.lookup('manufacturer.example', {}, callback);
    expect(callback).toHaveBeenCalledWith(null, publicIp.address, 4);
    options.lookup('manufacturer.example', { all: true }, callback);
    expect(callback).toHaveBeenLastCalledWith(null, [publicIp]);
    expect(mock.lookup).toHaveBeenCalledTimes(1);
  });

  it('rejects a connected address different from validated DNS', async () => {
    const mock = setup([{ remoteAddress: '127.0.0.1' }]);
    await expect(downloadArtifact(URL, mock.options)).rejects.toMatchObject({ code: 'UNSAFE_CONNECTION' });
  });

  it('exports validated DNS and pinned lookup for fixed API connectors', async () => {
    const lookup = vi.fn(async () => [publicIp]);
    expect(await resolvePublicAddresses(URL, allowedHosts, { lookup })).toEqual([publicIp]);
    const callback = vi.fn();
    createPinnedLookup(publicIp)('manufacturer.example', callback);
    expect(callback).toHaveBeenCalledWith(null, publicIp.address, 4);
    expect(() => createPinnedLookup({ address: '127.0.0.1', family: 4 })).toThrow();
  });
});

describe('bounded document streaming and redirects', () => {
  it('revalidates CDN redirects and preserves the redirect history', async () => {
    const mock = setup([{ status: 302, headers: { location: 'https://cdn.example/original.pdf' } }, {}]);
    const result = await downloadArtifact(URL, mock.options);
    expect(result.finalUrl).toBe('https://cdn.example/original.pdf');
    expect(result.redirects).toEqual([{ url: URL, statusCode: 302 }]);
    expect(mock.lookup.mock.calls.map(([host]) => host)).toEqual(['manufacturer.example', 'cdn.example']);
  });

  it('rejects rebinding on a relative redirect before making another request', async () => {
    const mock = setup([{ status: 302, headers: { location: '/next.pdf' } }]);
    mock.lookup.mockResolvedValueOnce([publicIp]).mockResolvedValueOnce([{ address: '169.254.169.254', family: 4 }]);
    await expect(downloadArtifact(URL, mock.options)).rejects.toMatchObject({ code: 'UNSAFE_ADDRESS' });
    expect(mock.request).toHaveBeenCalledTimes(1);
  });

  it.each(['https://127.0.0.1/a', 'https://unlisted.example/a', 'http://cdn.example/a', 'https://u:p@cdn.example/a'])('blocks redirected destination %s', async (location) => {
    const mock = setup([{ status: 302, headers: { location } }]);
    await expect(downloadArtifact(URL, mock.options)).rejects.toMatchObject({ code: 'UNSAFE_URL' });
    expect(mock.request).toHaveBeenCalledTimes(1);
  });

  it('allows at most five redirects', async () => {
    const mock = setup(Array.from({ length: 6 }, () => ({ status: 302, headers: { location: '/again' } })));
    await expect(downloadArtifact(URL, mock.options)).rejects.toMatchObject({ code: 'TOO_MANY_REDIRECTS' });
    expect(mock.request).toHaveBeenCalledTimes(6);
  });

  it.each([
    [{ status: 403 }, 'DOWNLOAD_STATUS'], [{ status: 206 }, 'DOWNLOAD_STATUS'],
    [{ headers: { 'content-type': 'application/zip' } }, 'UNSUPPORTED_MEDIA_TYPE'],
    [{ headers: { 'content-encoding': 'gzip' } }, 'COMPRESSED_RESPONSE'],
    [{ headers: { 'content-length': String(MAX_DOCUMENT_BYTES + 1) } }, 'DOCUMENT_TOO_LARGE'],
    [{ headers: { 'content-length': 'invalid' } }, 'DOCUMENT_TOO_LARGE'],
    [{ headers: { 'content-length': '6' } }, 'DOWNLOAD_STREAM'],
    [{ abort: true }, 'DOWNLOAD_STREAM'], [{ networkError: true }, 'DOWNLOAD_NETWORK'],
    [{ status: 302 }, 'UNSAFE_REDIRECT'],
  ])('rejects invalid response %#', async (response, code) => {
    const mock = setup([response]);
    await expect(downloadArtifact(URL, mock.options)).rejects.toMatchObject({ code });
  });

  it('enforces the byte limit even without a content-length header', async () => {
    const mock = setup([{ chunks: [Buffer.alloc(MAX_DOCUMENT_BYTES), Buffer.from([1])] }]);
    await expect(downloadArtifact(URL, mock.options)).rejects.toMatchObject({ code: 'DOCUMENT_TOO_LARGE' });
  });

  it('accepts exactly 50 MiB', async () => {
    const mock = setup([{ chunks: [Buffer.alloc(MAX_DOCUMENT_BYTES)], headers: { 'content-length': String(MAX_DOCUMENT_BYTES) } }]);
    expect((await downloadArtifact(URL, mock.options)).byteLength).toBe(MAX_DOCUMENT_BYTES);
  });

  it('times out while streaming and never retries', async () => {
    vi.useFakeTimers();
    const mock = setup([{ hang: true }], { timeoutMs: 100 });
    const assertion = expect(downloadArtifact(URL, mock.options)).rejects.toMatchObject({ code: 'DOWNLOAD_TIMEOUT' });
    await vi.advanceTimersByTimeAsync(101);
    await assertion;
    expect(mock.request).toHaveBeenCalledTimes(1);
  });

  it('bounds DNS resolution too, without a late network request', async () => {
    vi.useFakeTimers();
    const mock = setup([], { timeoutMs: 100 });
    let complete;
    mock.lookup.mockReturnValue(new Promise((resolve) => { complete = resolve; }));
    const assertion = expect(downloadArtifact(URL, mock.options)).rejects.toMatchObject({ code: 'DOWNLOAD_TIMEOUT' });
    await vi.advanceTimersByTimeAsync(101);
    await assertion;
    complete([publicIp]);
    await Promise.resolve();
    expect(mock.request).not.toHaveBeenCalled();
  });

  it.each([{ maxBytes: MAX_DOCUMENT_BYTES + 1 }, { timeoutMs: 120001 }, { maxRedirects: 6 }, { maxBytes: 0 }])('rejects limits exceeding the policy', async (limits) => {
    const mock = setup([], limits);
    await expect(downloadArtifact(URL, mock.options)).rejects.toMatchObject({ code: 'INVALID_LIMIT' });
    expect(mock.lookup).not.toHaveBeenCalled();
  });
});
