import { acquisitionError } from './http.js';

export const FIRECRAWL_ENDPOINT = 'https://api.firecrawl.dev/v2/scrape';
export const FIRECRAWL_SEND_VERSION = 2;

export function firecrawlRequest(contractVersion, url) {
  if (![1,2].includes(contractVersion) || typeof url !== 'string') {
    throw acquisitionError('RESPONSE_VERSION', 'Unsupported response contract version');
  }
  if (contractVersion === 1) return { url,timeout:60000,maxAge:0,storeInCache:false,skipTlsVerification:false };
  return { url,formats:['rawHtml'],parsers:[],proxy:'basic',timeout:60000,maxAge:0,
    storeInCache:false,skipTlsVerification:false,redactPII:false };
}
