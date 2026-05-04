import { scrape } from '../firecrawl/client.js';
import { logger } from '../logger.js';

export async function listModelUrls(brandUrl) {
  logger.info({ brandUrl }, 'fichacompleta: scrape da página da marca');
  const res = await scrape(brandUrl);
  const markdown = (res?.markdown ?? '').normalize('NFC').replace(/\r/g, '');

  if (!markdown.trim()) {
    logger.error({ brandUrl }, 'Página da marca vazia');
    return [];
  }

  // Localiza seção ## Modelos e extrai links [Nome](URL)
  const modelsSection = markdown.match(/##\s*Modelos([\s\S]*?)(?=^##\s|\Z)/m)?.[1] ?? markdown;

  const linkRegex = /\[([^\]]+)\]\((https?:\/\/[^)]+\/carros\/[^/]+\/[^/]+\/)\)/g;
  const models = [];
  const seen = new Set();

  for (const match of modelsSection.matchAll(linkRegex)) {
    const [, name, url] = match;
    if (!seen.has(url)) {
      seen.add(url);
      models.push({ name: name.trim(), url });
    }
  }

  logger.info({ count: models.length }, 'fichacompleta: modelos descobertos');
  return models;
}
