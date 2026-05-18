import { scrape } from '../firecrawl/client.js';
import { logger } from '../logger.js';

export async function listVersionUrls(modelUrl) {
  logger.info({ modelUrl }, 'fichacompleta: scrape da página do modelo');
  const res = await scrape(modelUrl);
  const markdown = (res?.markdown ?? '').normalize('NFC').replace(/\r/g, '');

  if (!markdown.trim()) {
    logger.warn({ modelUrl }, 'Página do modelo vazia');
    return [];
  }

  // Localiza seção ## Versões
  const versionsSection = markdown.match(/##\s*Vers[õo]es([\s\S]*?)(?=^##\s|\Z)/m)?.[1] ?? '';

  if (!versionsSection.trim()) {
    logger.warn({ modelUrl }, 'Seção de versões não encontrada');
    return [];
  }

  // Extrai links [TextoColado](URL)
  const linkRegex = /\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g;
  const versions = [];
  const seen = new Set();

  for (const match of versionsSection.matchAll(linkRegex)) {
    const [, label, url] = match;
    if (!seen.has(url)) {
      seen.add(url);
      const trimmed = label.trim();
      // Extrai sufixo de grade entre o ano e "Eletricidade"/"Híbrido"/etc.
      // Ex.: "2026GSEletricidade" → "GS" | "2026GLHíbrido" → "GL" | "2026Eletricidade" → null
      const gradeRaw = trimmed.match(/^\d{4}(.+?)(?=Eletricidade|Elétrico|H[íi]brido|Gasolina|Flex|Diesel|$)/i)?.[1]?.trim() ?? '';
      const grade = gradeRaw || null;
      const ano = parseInt(trimmed.slice(0, 4), 10) || null;
      versions.push({ label: trimmed, grade, ano, url });
    }
  }

  logger.info({ modelUrl, count: versions.length }, 'fichacompleta: versões descobertas');
  return versions;
}
