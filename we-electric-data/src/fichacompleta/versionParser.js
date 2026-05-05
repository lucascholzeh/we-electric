import { scrape } from '../firecrawl/client.js';
import { EVRecord } from '../schema.js';
import { logger } from '../logger.js';
import { parseFloatPtBr, parseIntPtBr } from '../utils/parsers.js';

/**
 * O fichacompleta.com.br entrega linhas com título e valor grudados, ex.:
 *   "Ano2024"
 *   "CombustívelEletricidade"
 *   "Potência75 cv (dianteiro)"
 *   "Consumo elétrico9,6 kWh/100 km"
 *
 * O parser usa regex por atributo conhecido para separar título de valor.
 * Cada seção do HTML (Informações, Motor elétrico, Motor a combustão, etc.)
 * é identificada por cabeçalho Markdown `### Seção` ou `## Seção`.
 */
export async function parseVersion(versionUrl, modelName, brandName) {
  logger.info({ versionUrl }, 'fichacompleta: scrape da versão');
  const res = await scrape(versionUrl, { timeout: 60_000 });
  const markdown = (res?.markdown ?? '').normalize('NFC').replace(/\r/g, '');

  if (!markdown.trim()) {
    logger.warn({ versionUrl }, 'Página de versão vazia');
    return null;
  }

  // Heurística pelas seções da página:
  //   tem "Motor a combustão" / "tanque de combustível" → tem motor a combustão
  //   tem "Motor elétrico" / "Capacidade da bateria"    → tem motor elétrico
  // Combinando os dois sinais decidimos eletrico / combustao / hibrido.
  const temCombustao =
    /###?\s*Motor\s*a\s*combust[ãa]o/i.test(markdown) ||
    /tanque\s*de\s*combust[íi]vel/i.test(markdown) ||
    /capacidade\s*do\s*tanque/i.test(markdown);
  const temEletrico =
    /###?\s*Motor\s*el[ée]trico/i.test(markdown) ||
    /capacidade\s*da\s*bateria/i.test(markdown);

  let combustivel;
  if (temCombustao && temEletrico) combustivel = 'hibrido';
  else if (temCombustao) combustivel = 'combustao';
  else combustivel = 'eletrico';

  // Extrai seções como Map: "informacoes" | "eletrico" | "combustao" | "desempenho" | "dimensoes"
  const sections = parseSections(markdown);

  const info = sections.get('informacoes') ?? [];
  const eletrico = sections.get('eletrico') ?? [];
  const combustao = sections.get('combustao') ?? [];
  const desempenho = sections.get('desempenho') ?? [];
  const dimensoes = sections.get('dimensoes') ?? [];

  // Extrai ano da URL ou do conteúdo
  const anoFromUrl = versionUrl.match(/[-/](20\d{2})(?:[-/]|$)/)?.[1];
  const anoFromContent = extractField(info, /^Ano(\d{4})/);
  const ano = parseInt(anoFromContent ?? anoFromUrl ?? new Date().getFullYear(), 10);

  const combustivelRaw = extractField(info, /^Combust[íi]vel(.+)/i);
  const combustivelMapped = mapCombustivel(combustivelRaw) ?? combustivel;

  const lugares = parseIntPtBr(extractField(info, /^Lugares(\d+)/));
  const fipe = extractFipe(info);

  const aceleracao = parseFloatPtBr(extractField(desempenho, /^Acelera[çc][ãa]o\s*0[\s-]*100\s*km\/h([\d,. ]+)/i));
  const portaMalas = parseIntPtBr(extractField(dimensoes, /^Porta[\s-]?malas(\d+)/i));

  const autonomia = parseIntPtBr(extractField(eletrico, /^Autonomia(\d+)/i));
  const bateria = parseFloatPtBr(extractField(eletrico, /^Capacidade\s*da\s*bateria([\d,.]+)/i));

  const potenciaEletrica = parseIntPtBr(extractFirstMatch(eletrico, [
    /^Pot[êe]ncia\s*(?:do\s*motor\s*el[ée]trico|el[ée]trica?)\s*([\d,.]+)/i,
    /^Pot[êe]ncia(\d[\d,.]*)\s*cv/i,
    /^Pot[êe]ncia([\d,.]+)/i,
  ]));

  const potenciaCombinada = parseIntPtBr(extractFirstMatch(eletrico, [
    /^Pot[êe]ncia\s*combinada([\d,.]+)/i,
  ]));

  const potenciaCombustao = parseIntPtBr(extractFirstMatch(combustao, [
    /^Pot[êe]ncia\s*m[áa]xima([\d,.]+)/i,
    /^Pot[êe]ncia([\d,.]+)/i,
  ]));

  const tanque = parseFloatPtBr(extractFirstMatch(combustao, [
    /^Tanque\s*de\s*combust[íi]vel([\d,.]+)/i,
    /^Capacidade\s*do\s*tanque([\d,.]+)/i,
    /^Tanque([\d,.]+)/i,
  ]));

  // Consumos (cidade/estrada/elétrico) vêm exclusivamente da planilha InMetro,
  // aplicada no merge.js. O fichacompleta não é confiável nem padronizado o
  // bastante para esses campos.

  const raw = {
    marca: brandName,
    modelo: modelName,
    ano,
    combustivel: combustivelMapped,

    autonomia_km: autonomia,
    potencia_eletrica_cv: potenciaEletrica,
    potencia_combustao_cv: potenciaCombustao,
    potencia_combinada_cv: potenciaCombinada,
    capacidade_bateria_kwh: bateria,
    capacidade_tanque_l: tanque,
    tempo_0_100: aceleracao,
    numero_lugares: lugares,
    porta_malas_l: portaMalas,
    preco_base: fipe,

    version_url: versionUrl,
    fonte_dados: 'fichacompleta',
    confiabilidade: 85,
  };

  const parsed = EVRecord.safeParse(raw);
  if (!parsed.success) {
    logger.warn({ versionUrl, issues: parsed.error.issues }, 'EVRecord inválido — pulando');
    return null;
  }

  logger.debug({ modelo: modelName, ano, combustivel: combustivelMapped }, 'Versão parseada');
  return parsed.data;
}

/**
 * Divide o markdown em seções baseadas em cabeçalhos.
 * Retorna Map com chave normalizada → array de linhas da seção.
 */
function parseSections(md) {
  const sections = new Map();
  let currentKey = 'topo';
  let currentLines = [];

  for (const line of md.split('\n')) {
    const heading = line.match(/^#{1,4}\s+(.+)/);
    if (heading) {
      if (currentLines.length > 0) {
        sections.set(currentKey, currentLines);
      }
      currentKey = normalizeSectionKey(heading[1]);
      currentLines = [];
    } else {
      const trimmed = line.trim();
      if (trimmed) currentLines.push(trimmed);
    }
  }
  if (currentLines.length > 0) {
    sections.set(currentKey, currentLines);
  }

  // Consolida seções com nomes similares
  const result = new Map();
  for (const [key, lines] of sections) {
    const canonical = toCanonicalSection(key);
    if (result.has(canonical)) {
      result.set(canonical, [...result.get(canonical), ...lines]);
    } else {
      result.set(canonical, lines);
    }
  }

  return result;
}

function normalizeSectionKey(heading) {
  return heading
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

function toCanonicalSection(key) {
  if (/motor.*elet|elet.*motor|motor_eletric/.test(key)) return 'eletrico';
  if (/motor.*combust|combust.*motor/.test(key)) return 'combustao';
  if (/desempenho|performance/.test(key)) return 'desempenho';
  if (/dimens/.test(key)) return 'dimensoes';
  if (/informa/.test(key)) return 'informacoes';
  if (/transmiss/.test(key)) return 'transmissao';
  if (/pneu/.test(key)) return 'pneus';
  if (/dire/.test(key)) return 'direcao';
  return key;
}

/**
 * Extrai o valor capturado pelo primeiro grupo do regex numa lista de linhas.
 */
function extractField(lines, regex) {
  for (const line of lines) {
    const m = line.match(regex);
    if (m) return m[1]?.trim() ?? null;
  }
  return null;
}

/**
 * Tenta múltiplos regex em sequência, retorna o primeiro match.
 */
function extractFirstMatch(lines, regexes) {
  for (const re of regexes) {
    const val = extractField(lines, re);
    if (val != null) return val;
  }
  return null;
}

/**
 * Extrai preço da FIPE das linhas de Informações.
 * Formato esperado: "FIPE 03/26[R$ 98.784,00]" ou "FIPE 2026R$ 98.784,00"
 */
function extractFipe(lines) {
  for (const line of lines) {
    if (/FIPE/i.test(line)) {
      const m = line.match(/R\$\s*([\d.,]+)/i);
      if (m) {
        const cleaned = m[1].replace(/\./g, '').replace(',', '.');
        const n = parseFloat(cleaned);
        if (Number.isFinite(n) && n > 1000) return n;
      }
    }
  }
  return null;
}

function mapCombustivel(raw) {
  if (!raw) return null;
  const v = raw.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
  const temEletric = v.includes('eletric');
  const temFossil = v.includes('gasolin') || v.includes('flex') || v.includes('diesel') || v.includes('etanol') || v.includes('alcool');
  // Combinações como "eletricidade/gasolina" ou "hibrido" → híbrido.
  if (v.includes('hibrid')) return 'hibrido';
  if (temEletric && temFossil) return 'hibrido';
  if (temEletric) return 'eletrico';
  if (temFossil) return 'combustao';
  return null;
}
