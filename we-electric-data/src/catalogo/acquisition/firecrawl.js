import { lookup as dnsLookup } from 'node:dns/promises';
import { request as httpsRequest } from 'node:https';
import { acquisitionError, createPinnedLookup, MAX_DOCUMENT_BYTES, MAX_DOWNLOAD_MS, resolvePublicAddresses, validateSourceUrl } from './http.js';
import { firecrawlRequest } from './firecrawlContract.js';

export const FIRECRAWL_ENDPOINT = 'https://api.firecrawl.dev/v2/scrape';
export const FIRECRAWL_CONTRACT_VERSION = 1;

const apiHost = 'api.firecrawl.dev';
const disabled = () => acquisitionError('FIRECRAWL_DISABLED', 'Remote acquisition remains disabled pending verified controls');

function bounded(value, maximum) {
  if (!Number.isSafeInteger(value) || value <= 0 || value > maximum) {
    throw acquisitionError('INVALID_LIMIT', 'Invalid remote response limit');
  }
  return value;
}

// This public entry point has no activation option. Neither task data nor a
// budget approval can supply the missing remote-navigation authorization.
export async function scrapeFirecrawl() {
  throw disabled();
}

// The native HTTPS implementation is prepared but gated. An explicitly injected
// request is a test seam, not evidence of authorization to contact the provider.
// Dependency injection grants code capabilities; it is not a security boundary.
// This module is deliberately absent from runtime and CLI acquisition paths.
export function createFirecrawlTransport({
  request = httpsRequest, lookup = dnsLookup,
  clock = { now: () => Date.now(), setTimeout, clearTimeout },
  maxBytes = MAX_DOCUMENT_BYTES, timeoutMs = MAX_DOWNLOAD_MS,
  contractVersion = 1,
} = {}) {
  return async ({ url, allowedHosts, allowedPathPrefixes, credential } = {}) => {
    if (request === httpsRequest) throw disabled();
    bounded(maxBytes, MAX_DOCUMENT_BYTES);
    bounded(timeoutMs, MAX_DOWNLOAD_MS);
    if (typeof request !== 'function' || typeof lookup !== 'function'
      || typeof clock?.now !== 'function' || typeof clock?.setTimeout !== 'function' || typeof clock?.clearTimeout !== 'function') {
      throw acquisitionError('INVALID_TRANSPORT', 'Remote transport dependencies are invalid');
    }
    if (typeof credential !== 'string' || !/^[\x21-\x7e]{1,4096}$/u.test(credential)) {
      throw acquisitionError('INVALID_CREDENTIAL', 'An in-memory remote credential is required');
    }
    // Local URL validation does not claim control of the provider's navigation.
    if (contractVersion === 1 && (!Array.isArray(allowedPathPrefixes) || !allowedPathPrefixes.length)) {
      throw acquisitionError('UNSAFE_URL', 'Explicit source paths are required');
    }
    const target = validateSourceUrl(url, allowedHosts, allowedPathPrefixes);
    if (contractVersion===2 && target.href!==url) throw acquisitionError('UNSAFE_URL','Paid target URL must be canonical');
    const body = Buffer.from(JSON.stringify(firecrawlRequest(contractVersion,target.href)));

    return new Promise((resolve, reject) => {
      let req;
      let response;
      let settled = false;
      let ended = false;
      let secure = false;
      const deadline = clock.now() + timeoutMs;
      const finish = (error, result) => {
        if (settled) return;
        settled = true;
        clock.clearTimeout(timer);
        if (error) {
          response?.destroy();
          req?.destroy();
          reject(error);
        } else resolve(result);
      };
      const timeout = () => finish(acquisitionError('FIRECRAWL_TIMEOUT', 'Remote response deadline exceeded'));
      const expired = () => {
        if (clock.now() < deadline) return false;
        timeout();
        return true;
      };
      const timer = clock.setTimeout(timeout, timeoutMs);
      const fail = (code, message) => finish(acquisitionError(code, message));
      const safeHeader = (value) => typeof value === 'string' && !value.includes(credential) ? value : null;
      const send = async () => {
        let addresses;
        try {
          addresses = await resolvePublicAddresses(FIRECRAWL_ENDPOINT, [apiHost], { lookup });
        } catch {
          fail('FIRECRAWL_DNS', 'Remote API did not resolve to validated public addresses');
          return;
        }
        if (settled || expired()) return;
        const address = addresses[0];
        try {
          req = request({
            protocol: 'https:', hostname: apiHost, port: 443, path: '/v2/scrape', method: 'POST',
            servername: apiHost, rejectUnauthorized: true, agent: false,
            autoSelectFamily: false, family: address.family, lookup: createPinnedLookup(address),
            headers: {
              Authorization: `Bearer ${credential}`, Accept: 'application/json',
              'Content-Type': 'application/json', 'Accept-Encoding': 'identity',
              'Content-Length': String(body.length),
            },
          }, (res) => {
            response = res;
            res.on('error', () => fail('FIRECRAWL_STREAM', 'Remote response stream failed'));
            res.on('aborted', () => fail('FIRECRAWL_STREAM', 'Remote response was interrupted'));
            res.on('close', () => {
              if (!ended) fail('FIRECRAWL_STREAM', 'Remote response closed before completion');
            });
            if (settled) { res.destroy(); return; }
            if (expired()) return;
            if (!secure) { fail('UNSAFE_CONNECTION', 'Remote API response arrived without a validated TLS socket'); return; }
            const statusCode = res.statusCode;
            if (!Number.isInteger(statusCode) || statusCode < 200 || statusCode > 599) {
              fail('FIRECRAWL_STATUS', 'Remote API returned an invalid HTTP status'); return;
            }
            if (statusCode >= 300 && statusCode < 400) {
              fail('FIRECRAWL_REDIRECT', 'Remote API redirects are forbidden'); return;
            }
            const encoding = res.headers['content-encoding'];
            if (encoding !== undefined && (typeof encoding !== 'string' || encoding.toLowerCase() !== 'identity')) {
              fail('COMPRESSED_RESPONSE', 'Compressed remote responses are forbidden'); return;
            }
            const declared = res.headers['content-length'];
            if (declared !== undefined && (typeof declared !== 'string' || !/^\d+$/u.test(declared) || Number(declared) > maxBytes)) {
              fail('DOCUMENT_TOO_LARGE', 'Remote response exceeds the byte limit'); return;
            }
            const chunks = [];
            let length = 0;
            res.on('data', (chunk) => {
              if (settled || expired()) return;
              if (!Buffer.isBuffer(chunk)) { fail('FIRECRAWL_STREAM', 'Remote response did not provide raw bytes'); return; }
              length += chunk.length;
              if (length > maxBytes) { fail('DOCUMENT_TOO_LARGE', 'Remote response exceeds the byte limit'); return; }
              chunks.push(Buffer.from(chunk));
            });
            res.on('end', () => {
              ended = true;
              if (settled || expired()) return;
              if (res.complete === false || (declared !== undefined && Number(declared) !== length)) {
                fail('FIRECRAWL_STREAM', 'Remote response is incomplete'); return;
              }
              finish(null, {
                bytes: Buffer.concat(chunks, length), byteLength: length, statusCode,
                receivedAt: new Date(clock.now()).toISOString(), endpoint: FIRECRAWL_ENDPOINT,
                contractVersion,
                headers: {
                  contentType: safeHeader(res.headers['content-type']),
                  date: safeHeader(res.headers.date), retryAfter: safeHeader(res.headers['retry-after']),
                },
              });
            });
          });
          req.on('socket', (socket) => {
            socket.prependOnceListener('secureConnect', () => {
              const remote = socket.remoteAddress;
              if (socket.authorized !== true || (remote !== address.address && remote !== `::ffff:${address.address}`)) {
                fail('UNSAFE_CONNECTION', 'Remote API socket failed TLS or address validation');
              } else secure = true;
            });
          });
          req.on('error', () => fail('FIRECRAWL_NETWORK', 'Remote API network request failed'));
          req.on('abort', () => fail('FIRECRAWL_NETWORK', 'Remote API request was aborted'));
          req.on('close', () => {
            if (!ended) fail('FIRECRAWL_STREAM', 'Remote API connection closed before completion');
          });
          req.end(body);
        } catch {
          fail('FIRECRAWL_NETWORK', 'Remote API network request failed');
        }
      };
      void send();
    });
  };
}
