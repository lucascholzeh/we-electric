import { lookup as dnsLookup } from 'node:dns/promises';
import { request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';

export const MAX_DOCUMENT_BYTES = 50 * 1024 * 1024;
export const MAX_DOWNLOAD_MS = 120_000;
export const DEFAULT_MEDIA_TYPES = Object.freeze([
  'application/pdf', 'text/html', 'application/xhtml+xml', 'text/plain', 'text/csv',
  'application/json', 'application/xml', 'text/xml', 'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.oasis.opendocument.spreadsheet',
]);

export function acquisitionError(code, message) {
  return Object.assign(new Error(message), { code });
}

// Fail closed outside ordinary globally routable unicast. In particular, IPv4
// embedded in IPv6, transition networks and documentation ranges are rejected.
export function isPublicAddress(address) {
  const family = isIP(address);
  if (family === 4) {
    const [a, b, c] = address.split('.').map(Number);
    return !(a === 0 || a === 10 || a === 127 || a >= 224
      || (a === 100 && b >= 64 && b <= 127)
      || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && (b === 0 || b === 168 || (b === 88 && c === 99)))
      || (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100)))
      || (a === 203 && b === 0 && c === 113));
  }
  if (family !== 6 || address.includes('%') || address.includes('.')) return false;
  const normalized = new URL(`https://[${address}]/`).hostname.slice(1, -1);
  const groups = normalized.split(':');
  const first = parseInt(groups[0], 16);
  const second = parseInt(groups[1] || '0', 16);
  return first >= 0x2000 && first <= 0x3fff
    && !(first === 0x2001 && (second <= 0x1ff || second === 0xdb8))
    && first !== 0x2002 && !(first === 0x3fff && second <= 0x0fff);
}

export function validateSourceUrl(value, allowedHosts, allowedPathPrefixes) {
  let url;
  try { url = new URL(value); } catch { throw acquisitionError('UNSAFE_URL', 'Invalid document URL'); }
  if (typeof value !== 'string' || /[\\\s]/u.test(value)
    || [...value].some((character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127)
    || url.protocol !== 'https:' || url.port || url.username || url.password || url.hash
    || isIP(url.hostname.replace(/^\[|\]$/g, ''))
    || !Array.isArray(allowedHosts) || !allowedHosts.includes(url.hostname)
    || !/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/u.test(url.hostname)
    || url.hostname.endsWith('.')) {
    throw acquisitionError('UNSAFE_URL', 'Document URL must use an explicitly allowed HTTPS host on port 443 without credentials');
  }
  if (allowedPathPrefixes !== undefined && (!Array.isArray(allowedPathPrefixes) || !allowedPathPrefixes.length
    || allowedPathPrefixes.some((prefix) => typeof prefix !== 'string' || !/^\/[a-zA-Z0-9_/-]*\/$/.test(prefix) || prefix.includes('//'))
    || /%2f|%5c|%25/i.test(url.pathname)
    || !allowedPathPrefixes.some((prefix) => url.pathname.startsWith(prefix)))) {
    throw acquisitionError('UNSAFE_URL', 'Document URL is outside the allowed source paths');
  }
  return url;
}

function bounded(value, limit, name) {
  if (!Number.isSafeInteger(value) || value <= 0 || value > limit) {
    throw acquisitionError('INVALID_LIMIT', `Invalid ${name} limit`);
  }
  return value;
}

export function createPinnedLookup(address) {
  if (!address || !isPublicAddress(address.address) || isIP(address.address) !== address.family) {
    throw acquisitionError('UNSAFE_ADDRESS', 'A validated public address is required');
  }
  return (_host, options, callback) => {
    if (typeof options === 'function') { callback = options; options = {}; }
    if (options?.all) callback(null, [{ address: address.address, family: address.family }]);
    else callback(null, address.address, address.family);
  };
}

export async function resolvePublicAddresses(value, allowedHosts, { lookup = dnsLookup, allowedPathPrefixes } = {}) {
  const url = validateSourceUrl(value, allowedHosts, allowedPathPrefixes);
  const addresses = await lookup(url.hostname, { all: true, verbatim: true });
  if (!Array.isArray(addresses) || !addresses.length || addresses.some((item) => !isPublicAddress(item.address)
    || isIP(item.address) !== item.family)) {
    throw acquisitionError('UNSAFE_ADDRESS', 'Document host resolved to a forbidden address');
  }
  return addresses;
}

function requestDocument(url, addresses, { request, timeoutMs, maxBytes, mediaTypes }) {
  return new Promise((resolve, reject) => {
    let req;
    let response;
    let settled = false;
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) { response?.destroy(); req?.destroy(); reject(error); }
      else resolve(value);
    };
    const timer = setTimeout(() => finish(acquisitionError('DOWNLOAD_TIMEOUT', 'Document acquisition timed out')), timeoutMs);
    const address = addresses[0];
    // The resolver passed to the socket never consults DNS a second time. A new
    // TLS socket (agent:false) also prevents reuse of an unvalidated connection.
    const lookup = createPinnedLookup(address);
    try {
      req = request({
        protocol: 'https:', hostname: url.hostname, port: 443,
        path: `${url.pathname}${url.search}`, method: 'GET',
        servername: url.hostname, rejectUnauthorized: true, agent: false,
        autoSelectFamily: false, family: address.family, lookup,
        headers: { Accept: [...mediaTypes].join(', '), 'Accept-Encoding': 'identity' },
      }, (res) => {
        response = res;
        res.on('error', () => finish(acquisitionError('DOWNLOAD_STREAM', 'Document response failed')));
        res.on('aborted', () => finish(acquisitionError('DOWNLOAD_STREAM', 'Document response was interrupted')));
        if (settled) { res.destroy(); return; }
        const status = res.statusCode;
        if ([301, 302, 303, 307, 308].includes(status)) {
          const location = res.headers.location;
          finish(null, { location, statusCode: status });
          res.destroy();
          return;
        }
        if (status !== 200) { finish(acquisitionError('DOWNLOAD_STATUS', `Document HTTP status rejected: ${status}`)); return; }
        const encoding = res.headers['content-encoding'];
        if (encoding && encoding.toLowerCase() !== 'identity') {
          finish(acquisitionError('COMPRESSED_RESPONSE', 'Compressed document responses are not accepted')); return;
        }
        const mediaType = (res.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
        if (!mediaTypes.has(mediaType)) { finish(acquisitionError('UNSUPPORTED_MEDIA_TYPE', 'Document media type is not allowed')); return; }
        const declared = res.headers['content-length'];
        if (declared !== undefined && (!/^\d+$/u.test(declared) || Number(declared) > maxBytes)) {
          finish(acquisitionError('DOCUMENT_TOO_LARGE', 'Document exceeds the byte limit')); return;
        }
        const chunks = [];
        let length = 0;
        res.on('data', (chunk) => {
          if (settled) return;
          const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          length += bytes.length;
          if (length > maxBytes) { finish(acquisitionError('DOCUMENT_TOO_LARGE', 'Document exceeds the byte limit')); return; }
          chunks.push(bytes);
        });
        res.on('end', () => {
          if (declared !== undefined && Number(declared) !== length) {
            finish(acquisitionError('DOWNLOAD_STREAM', 'Document length does not match its response')); return;
          }
          finish(null, {
            bytes: Buffer.concat(chunks, length), byteLength: length, mediaType, statusCode: status,
            headers: { etag: res.headers.etag ?? null, lastModified: res.headers['last-modified'] ?? null },
          });
        });
      });
      req.on('socket', (socket) => {
        socket.prependOnceListener('secureConnect', () => {
          const remote = socket.remoteAddress;
          const equivalent = remote === address.address || remote === `::ffff:${address.address}`;
          if (!equivalent) finish(acquisitionError('UNSAFE_CONNECTION', 'Connected address differs from the validated address'));
        });
      });
      req.on('error', () => finish(acquisitionError('DOWNLOAD_NETWORK', 'Document network request failed')));
      req.end();
    } catch {
      finish(acquisitionError('DOWNLOAD_NETWORK', 'Document network request failed'));
    }
  });
}

export async function downloadArtifact(value, options = {}) {
  const { allowedHosts, allowedPathPrefixes, lookup = dnsLookup, request = httpsRequest } = options;
  const maxBytes = bounded(options.maxBytes ?? MAX_DOCUMENT_BYTES, MAX_DOCUMENT_BYTES, 'document bytes');
  const timeoutMs = bounded(options.timeoutMs ?? MAX_DOWNLOAD_MS, MAX_DOWNLOAD_MS, 'download timeout');
  const maxRedirects = options.maxRedirects ?? 5;
  if (!Number.isSafeInteger(maxRedirects) || maxRedirects < 0 || maxRedirects > 5) throw acquisitionError('INVALID_LIMIT', 'Invalid redirect limit');
  const mediaTypes = new Set(options.allowedMediaTypes ?? DEFAULT_MEDIA_TYPES);
  if (!mediaTypes.size) throw acquisitionError('INVALID_LIMIT', 'At least one document media type is required');
  const source = validateSourceUrl(value, allowedHosts, allowedPathPrefixes);
  let current = source;
  const redirects = [];
  const deadline = Date.now() + timeoutMs;
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(acquisitionError('DOWNLOAD_TIMEOUT', 'Document acquisition timed out')), timeoutMs);
  });
  const download = async () => {
    for (;;) {
      const addresses = await resolvePublicAddresses(current.href, allowedHosts, { lookup, allowedPathPrefixes });
      if (Date.now() >= deadline) throw acquisitionError('DOWNLOAD_TIMEOUT', 'Document acquisition timed out');
      const result = await requestDocument(current, addresses, { request, maxBytes, mediaTypes, timeoutMs: Math.max(1, deadline - Date.now()) });
      if (!Object.hasOwn(result, 'location')) return { ...result, sourceUrl: source.href, finalUrl: current.href, redirects, acquiredAt: new Date().toISOString() };
      if (redirects.length >= maxRedirects) throw acquisitionError('TOO_MANY_REDIRECTS', 'Document redirect limit exceeded');
      if (typeof result.location !== 'string' || !result.location) throw acquisitionError('UNSAFE_REDIRECT', 'Document redirect has no valid location');
      let next;
      try { next = new URL(result.location, current).href; } catch { throw acquisitionError('UNSAFE_REDIRECT', 'Document redirect is invalid'); }
      const validated = validateSourceUrl(next, allowedHosts, allowedPathPrefixes);
      redirects.push({ url: current.href, statusCode: result.statusCode });
      current = validated;
    }
  };
  try { return await Promise.race([download(), timeout]); }
  finally { clearTimeout(timer); }
}
