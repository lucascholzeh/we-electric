import { scrape } from '../firecrawl/client.js';
import { logger } from '../logger.js';

const HOMEPAGE = 'https://www.byd.com/br';
const MODEL_PATH_REGEX = /https?:\/\/(?:www\.)?byd\.com\/br\/car\/[a-z0-9-]+/gi;

/**
 * Acessa a página inicial da BYD Brasil e descobre URLs de páginas de modelo
 * (ex.: https://www.byd.com/br/car/dolphin-mini).
 *
 * Tanto "Veículos Elétricos" quanto "Veículos Híbridos" usam o mesmo padrão
 * de URL `/br/car/<slug>`, então uma única varredura cobre os dois grupos.
 */
export async function listModelUrls() {
  logger.info({ url: HOMEPAGE }, 'BYD catalog: scrape da home');
  const res = await scrape(HOMEPAGE);
  const markdown = res?.markdown ?? '';

  const matches = markdown.match(MODEL_PATH_REGEX) ?? [];
  const unique = [...new Set(matches.map((u) => u.toLowerCase()))];

  logger.info({ count: unique.length, urls: unique }, 'BYD catalog: modelos descobertos');
  return unique;
}
