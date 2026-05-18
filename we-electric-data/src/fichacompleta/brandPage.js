import { scrape } from '../firecrawl/client.js';
import { logger } from '../logger.js';

export async function listModelUrls(brandUrl) {
  logger.info({ brandUrl }, 'fichacompleta: scrape da página da marca');
  const res = await scrape(brandUrl, { formats: ['markdown', 'links'] });

  // Deriva o prefixo esperado a partir da brandUrl para filtrar apenas links de modelo
  // Ex.: "https://www.fichacompleta.com.br/carros/renault/" → prefixo "/carros/renault/"
  const urlObj = new URL(brandUrl);
  const brandPrefix = urlObj.pathname.replace(/\/$/, ''); // "/carros/renault"

  // Usa o campo `links` como fonte primária — o markdown trunca listas grandes
  const rawLinks = Array.isArray(res?.links) ? res.links : [];
  const modelUrls = rawLinks.filter((l) => {
    try {
      const p = new URL(l).pathname.replace(/\/$/, '');
      // Deve ser exatamente um nível abaixo da marca: /carros/renault/kwid
      return p.startsWith(brandPrefix + '/') && p.split('/').length === brandPrefix.split('/').length + 1;
    } catch {
      return false;
    }
  });

  // Deriva o nome do modelo a partir do slug da URL
  const seen = new Set();
  const models = [];
  for (const url of modelUrls) {
    const normalizedUrl = url.endsWith('/') ? url : url + '/';
    if (seen.has(normalizedUrl)) continue;
    seen.add(normalizedUrl);
    const slug = new URL(url).pathname.replace(/\/$/, '').split('/').at(-1) ?? '';
    const name = slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    models.push({ name, url: normalizedUrl });
  }

  logger.info({ count: models.length }, 'fichacompleta: modelos descobertos');
  return models;
}
