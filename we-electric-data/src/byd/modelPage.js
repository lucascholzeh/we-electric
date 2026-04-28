import { scrape } from '../firecrawl/client.js';
import { logger } from '../logger.js';

// Captura links para PDFs de ficha técnica hospedados em byd.com/material/...
const PDF_LINK_REGEX = /\(([^)]*\.pdf[^)]*)\)/gi;
const FICHA_KEYWORD = /ficha\s*t[éeê]cnica/i;

/**
 * Extrai os PDFs de ficha técnica de uma página de modelo BYD.
 *
 * Cada modelo (ex.: Dolphin Mini) pode ter múltiplas variantes (GL, GS) —
 * cada uma com seu próprio link. A função procura no markdown ocorrências
 * próximas a "FICHA TÉCNICA" e devolve `[{ variantLabel, pdfUrl }, ...]`.
 */
export async function extractFichaTecnicaLinks(modelUrl) {
  logger.info({ modelUrl }, 'BYD model: scrape da página');
  const res = await scrape(modelUrl);
  const markdown = res?.markdown ?? '';

  const links = [];
  // Estratégia: para cada link de PDF no markdown, olha as ~150 chars antes;
  // se contiverem "FICHA TÉCNICA", trata como link de variante.
  const lines = markdown.split('\n');
  const linkLineRegex = /\[([^\]]+)\]\(([^)]+\.pdf[^)]*)\)/gi;

  for (const line of lines) {
    let m;
    linkLineRegex.lastIndex = 0;
    while ((m = linkLineRegex.exec(line)) !== null) {
      const label = m[1];
      const url = m[2].split(' ')[0];
      if (FICHA_KEYWORD.test(label) || FICHA_KEYWORD.test(line)) {
        links.push({ variantLabel: label.trim(), pdfUrl: url.trim() });
      }
    }
  }

  // Fallback: se nenhum link rotulado foi encontrado mas há PDFs,
  // pega todos como variantes (acontece quando o markdown vem mais simples).
  if (links.length === 0) {
    const allPdfs = [...markdown.matchAll(PDF_LINK_REGEX)].map((m) => m[1].split(' ')[0]);
    if (allPdfs.length > 0 && FICHA_KEYWORD.test(markdown)) {
      for (const url of allPdfs) {
        links.push({ variantLabel: '(sem rótulo)', pdfUrl: url.trim() });
      }
    }
  }

  // Deduplica por URL preservando o primeiro rótulo
  const seen = new Map();
  for (const link of links) {
    if (!seen.has(link.pdfUrl)) seen.set(link.pdfUrl, link);
  }

  const unique = [...seen.values()];
  logger.info({ modelUrl, count: unique.length }, 'BYD model: PDFs encontrados');
  return unique;
}
