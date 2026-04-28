import { scrape } from '../firecrawl/client.js';
import { EVRecord } from '../schema.js';
import { logger } from '../logger.js';

/**
 * Os PDFs da BYD chegam em três layouts diferentes via Firecrawl:
 *
 *   A) Tabela markdown:       `| Potência | 75 cv |`
 *   B) Linhas adjacentes:     `Capacidade da bateria (kWh)\n29,6`
 *   C) Atributo+valor inline: `Volume da caçamba (l)1.200`
 *
 * O parser extrai pares (atributo, valor) das três formas e depois casa cada
 * par com um campo do EVRecord usando keywords. Robusto a variações de layout.
 */
export async function parseFichaTecnicaPdf(pdfUrl, fallbackVariantLabel) {
  logger.info({ pdfUrl }, 'BYD pdf: scrape');
  const res = await scrape(pdfUrl, { timeout: 90_000 });
  // Normaliza acentos decompostos (ex.: "Técnica" → "Técnica") que o
  // Firecrawl às vezes devolve quando o PDF tem texto em forma NFD.
  const markdown = (res?.markdown ?? '').normalize('NFC').replace(/\r/g, '');

  if (markdown.trim().length === 0) {
    logger.warn({ pdfUrl }, 'PDF vazio ou não convertido');
    return null;
  }

  const pairs = extractAllPairs(markdown);
  const modelo = extractModelName(markdown, pdfUrl, fallbackVariantLabel);

  const isHibrido =
    /h[íi]brid/i.test(markdown) ||
    /motor a combust[ãa]o/i.test(markdown) ||
    /tanque de combust[íi]vel/i.test(markdown) ||
    /tamanho do tanque/i.test(markdown);
  const combustivel = isHibrido ? 'hibrido' : 'eletrico';

  const raw = {
    marca: 'BYD',
    modelo,
    ano: extractYear(markdown) ?? new Date().getFullYear(),
    combustivel,

    // Bounds de sanidade evitam que valores soltos vizinhos no markdown
    // (ex.: peso, comprimento) sejam confundidos com o campo procurado em
    // PDFs onde a ordem atributo→valor está embaralhada (ex.: Tan).
    autonomia_km: findInt(pairs, [
      /autonomia(?:\s*el[ée]trica)?\s*(?:nedc|pbev)?\s*\(?\s*(?:km|pbev)/i,
      /^\s*autonomia\b/i,
      /alcance\s*el[ée]trico/i,
    ], { min: 50, max: 1500 }),
    potencia_cv: findInt(pairs, [
      /pot[êe]ncia\s*combinada/i,
      /pot[êe]ncia\s*m[áa]xima/i,
      /^\s*pot[êe]ncia\s*$/i,
      /^\s*pot[êe]ncia\b/i,
    ], { min: 50, max: 800 }),
    capacidade_bateria_kwh: findFloat(pairs, [
      /capacidade.*bateria/i,
      /^bateria\b.*kwh/i,
      /bateria.*kwh/i,
    ], { min: 5, max: 200 }),
    capacidade_tanque_l: findFloat(pairs, [
      /tanque\s*de\s*combust[íi]vel/i,
      /capacidade.*tanque/i,
      /tamanho\s*do\s*tanque/i,
    ], { min: 20, max: 100 }),
    tempo_0_100: findFloat(pairs, [
      /acelera[çc][ãa]o\s*(?:de\s*)?0\s*[-a]?\s*100/i,
      /0\s*[-a]\s*100\s*km/i,
    ], { min: 2, max: 25 }),
    velocidade_maxima_kmh: findInt(pairs, [/velocidade\s*m[áa]xima/i], { min: 80, max: 350 }),
    numero_lugares: findInt(pairs, [
      /^\s*assentos\s*$/i,
      /^\s*assentos\b/i,
      /(?:n[úu]mero\s*de\s*)?lugares/i,
      /passageiros/i,
      /capacidade\s*de\s*ocupantes/i,
    ], { min: 2, max: 9 }),
    porta_malas_l: findInt(pairs, [
      /(?:volume\s*(?:de\s*carga)?\s*(?:do\s*)?)?porta[\s-]?malas/i,
      /volume\s*da\s*ca[çc]amba/i,
      /bagageiro/i,
    ], { min: 100, max: 2000 }),
    preco_base: matchPrice(markdown),

    pdf_url: pdfUrl,
    fonte_dados: 'byd-firecrawl',
    confiabilidade: 80,
  };

  const parsed = EVRecord.safeParse(raw);
  if (!parsed.success) {
    logger.warn({ pdfUrl, issues: parsed.error.issues }, 'EVRecord inválido — pulando');
    return null;
  }
  logger.debug({ modelo, raw }, 'PDF parseado');
  return parsed.data;
}

/**
 * Extrai pares (atributo, valor) de tabelas + valor inline + lookahead curto.
 *
 * Lookahead: se a linha do atributo não traz valor, olha as próximas 3 linhas.
 * Se alguma delas começa com número, considera ela o valor. Tolera linhas
 * não-numéricas no meio (ex.: "Capacidade da bateria (kWh)" → "Bateria Blade
 * (LFP)" → "29,6" → o valor correto é a 3ª linha).
 *
 * Para evitar associações erradas em PDFs com listas de atributos seguidas
 * de listas de valores em ordem embaralhada (caso Tan), valores extraídos por
 * lookahead serão filtrados pelos bounds de sanidade no findInt/findFloat.
 */
function extractAllPairs(md) {
  const pairs = [];
  const lines = md.split('\n').map((l) => l.trim());

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;

    // (A) Tabela markdown
    if (line.includes('|')) {
      const cells = line.split('|').map((c) => c.trim()).filter(Boolean);
      if (cells.length >= 2 && !cells.every((c) => /^-+$/.test(c))) {
        if (cells.length >= 3) {
          pairs.push({ attr: `${cells[0]} ${cells[1]}`.trim(), value: cells[cells.length - 1] });
          pairs.push({ attr: cells[1], value: cells[cells.length - 1] });
        }
        pairs.push({ attr: cells[0], value: cells[cells.length - 1] });
      }
      continue;
    }

    // (C) Atributo+valor grudado: "Volume da caçamba (l)1.200" ou "Assentos5"
    const inline = line.match(/^(.+?[a-zçãáéíóúâêô\)])\s*(\d[\d.,]*\s*[a-z%º]*)$/i);
    if (inline) {
      pairs.push({ attr: inline[1].trim(), value: inline[2].trim() });
      continue;
    }

    // (B) Lookahead curto: olha as próximas 3 linhas em busca de valor numérico.
    // Tolera 1 linha intermediária não-numérica curta (ex.: "Bateria Blade (LFP)"
    // entre "Capacidade da bateria (kWh)" e "29,6").
    for (let j = 1; j <= 3 && i + j < lines.length; j++) {
      const next = lines[i + j];
      if (!next || next.includes('|')) break;
      if (/^[\d,.\-]/.test(next)) {
        pairs.push({ attr: line, value: next });
        break;
      }
      if (next.length > 60) break; // linha longa = provavelmente outra seção
    }
  }

  return pairs;
}

function findInt(pairs, patterns, bounds = {}) {
  const { min = 0, max = Infinity } = bounds;
  for (const re of patterns) {
    for (const { attr, value } of pairs) {
      if (re.test(attr)) {
        const n = parseIntPtBr(value);
        if (n !== null && n >= min && n <= max) return n;
      }
    }
  }
  return null;
}

function findFloat(pairs, patterns, bounds = {}) {
  const { min = 0, max = Infinity } = bounds;
  for (const re of patterns) {
    for (const { attr, value } of pairs) {
      if (re.test(attr)) {
        const n = parseFloatPtBr(value);
        if (n !== null && n >= min && n <= max) return n;
      }
    }
  }
  return null;
}

function parseIntPtBr(s) {
  if (s === null || s === undefined) return null;
  // Reusa o parser de float e trunca para int.
  const f = parseFloatPtBr(s);
  if (f === null) return null;
  return Math.trunc(f);
}

function parseFloatPtBr(s) {
  if (s === null || s === undefined) return null;
  // Aceita ambos formatos:
  //   "1.150,5"   (pt-BR: ponto = milhar, vírgula = decimal)
  //   "108.8"     (en-US: ponto = decimal — alguns PDFs da BYD usam esse)
  const ptBr = String(s).match(/-?\d{1,3}(?:\.\d{3})+(?:,\d+)?|-?\d+,\d+/);
  if (ptBr) {
    const n = parseFloat(ptBr[0].replace(/\./g, '').replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  }
  const enUs = String(s).match(/-?\d+(?:\.\d+)?/);
  if (enUs) {
    const n = parseFloat(enUs[0]);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function matchPrice(md) {
  const m = md.match(/r\$\s*([\d.,]+)/i);
  if (!m) return null;
  const cleaned = m[1].replace(/\./g, '').replace(',', '.');
  const n = parseFloat(cleaned);
  return Number.isFinite(n) && n > 1000 ? n : null;
}

function extractModelName(md, pdfUrl, fallback) {
  // Estratégia 1: rótulo do link da página (ex.: "FICHA TÉCNICA BYD DOLPHIN MINI GS")
  // — tende a ser mais informativo que o filename, que pode estar desatualizado.
  if (fallback && fallback !== '(sem rótulo)') {
    const cleaned = sanitizeModelName(fallback);
    if (cleaned.length > 0) return cleaned;
  }

  // Estratégia 2: nome do PDF na URL
  const fromUrl = extractModelFromUrl(pdfUrl);
  if (fromUrl) return fromUrl;

  // Estratégia 3: cabeçalho dentro do markdown
  const m = md.match(/ficha\s*t[éeê]cnica\s+(?:byd\s+)?([a-z0-9 \-]+?)(?:\n|$|v\d|\.pdf)/i);
  if (m && m[1].trim().length > 0) {
    return sanitizeModelName(m[1]);
  }

  return '';
}

function extractModelFromUrl(url) {
  try {
    // NFC junta acentos decompostos (e + ́) em formas pré-compostas (é).
    // Sem isso, o regex /ficha\s*t[éeê]cnica/i não casa em URLs como
    // "Ficha%20Te%CC%81cnica" (decodificadas como "Ficha Técnica" em NFD).
    const decoded = decodeURIComponent(url).normalize('NFC');
    const filename = decoded.split('/').pop() ?? '';
    return sanitizeModelName(filename.replace(/\.pdf$/i, ''));
  } catch {
    return '';
  }
}

function sanitizeModelName(s) {
  let name = s
    .replace(/\.pdf$/i, '')
    // Splita CamelCase em palavras: "BYDYuanPlusAWD" → "BYD Yuan Plus AWD"
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/[-_]/g, ' ')
    // Remove sufixos de versão tipo "v4", "v7", "V2"
    .replace(/\bv\d+\b/gi, '')
    // Remove prefixos numéricos do código de produto: "356 1575 7802 14"
    .replace(/^[\d.\s]+/, '')
    // Remove palavras de marketing/formato/categoria que não são nome de modelo
    .replace(/\bficha\s*t[éeê]cnica\b/gi, '')
    .replace(/\b(?:lan[çc]amento|digital|turbo|byd|pbev|awd|rgb|nedc|wltp)\b/gi, '')
    .replace(/\b\d+x\d+\b/gi, '') // "9x16"
    .replace(/\s+/g, ' ')
    .trim();
  return toTitleCase(name);
}

function extractYear(md) {
  const m = md.match(/(?:ano(?:\/modelo)?|model[oa]\s+\d{4}\/?)(\d{4})/i)
    ?? md.match(/\b(20\d{2})\/?(?:20\d{2})?\b/);
  if (!m) return null;
  const y = parseInt(m[1], 10);
  return y >= 2015 && y <= 2030 ? y : null;
}

function toTitleCase(s) {
  return s
    .toLowerCase()
    .split(' ')
    .filter(Boolean)
    .map((w) => {
      if (/^\d/.test(w)) return w.toUpperCase();
      if (w.length <= 2) return w.toUpperCase();
      return w[0].toUpperCase() + w.slice(1);
    })
    .join(' ');
}
