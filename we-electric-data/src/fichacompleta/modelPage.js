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
      const fuelLabel = extractFuelLabel(trimmed);
      versions.push({ label: trimmed, grade, ano, fuelLabel, url });
    }
  }

  logger.info({ modelUrl, count: versions.length }, 'fichacompleta: versões descobertas');
  return versions;
}

// Extrai o sufixo de combustível do label da versão. Ex.: "2026GSEletricidade" → "eletricidade",
// "2026Gasolina/eletricidade" → "gasolina/eletricidade". Retorna null se nada bater.
function extractFuelLabel(label) {
  const m = label.match(/(Eletricidade(?:\/gasolina)?|Gasolina\/eletricidade|El[ée]trico|H[íi]brido|Gasolina|Flex|Diesel)\s*$/i);
  return m ? m[1].toLowerCase() : null;
}

// Decide se o fuelLabel representa um veículo "eletrificado"
// (puro elétrico ou híbrido com componente elétrico).
export function isEletrificado(fuelLabel) {
  if (!fuelLabel) return false;
  const v = fuelLabel.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  return v.includes('eletric') || v.includes('hibrid');
}
