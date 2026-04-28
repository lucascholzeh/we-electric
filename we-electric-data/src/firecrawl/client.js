import FirecrawlApp from '@mendable/firecrawl-js';
import { config } from '../config.js';
import { logger } from '../logger.js';

const app = new FirecrawlApp({ apiKey: config.FIRECRAWL_API_KEY });

const DEFAULT_FORMATS = ['markdown'];
const DEFAULT_TIMEOUT_MS = 60_000;

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function scrape(url, options = {}) {
  const { formats = DEFAULT_FORMATS, timeout = DEFAULT_TIMEOUT_MS, retries = 2 } = options;

  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      logger.debug({ url, attempt }, 'Firecrawl scrape iniciando');
      const res = await app.scrapeUrl(url, { formats, timeout });
      if (!res?.success) {
        throw new Error(res?.error || 'Firecrawl retornou success=false');
      }
      return res;
    } catch (err) {
      lastErr = err;
      logger.warn({ url, attempt, err: err.message }, 'Firecrawl scrape falhou');
      if (attempt < retries) {
        const backoff = 1500 * Math.pow(2, attempt);
        await sleep(backoff);
      }
    }
  }
  throw lastErr;
}
