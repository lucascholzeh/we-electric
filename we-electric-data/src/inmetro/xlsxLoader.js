import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import xlsx from 'xlsx';
import { logger } from '../logger.js';

const INMETRO_DIR = fileURLToPath(new URL('../../inmetro/', import.meta.url));

// Marcas cujo nome no fichacompleta difere do nome na planilha INMETRO.
// Chave: nome derivado da URL (uppercase). Valor: nome exato na planilha (uppercase).
const BRAND_NAME_MAP = {
  'LAND-ROVER': 'LAND ROVER',
  'CHERY': 'CAOA CHERY',
};

// Normaliza o nome da marca como vem na planilha para o nome canônico usado no pipeline.
// Necessário porque algumas planilhas usam abreviações inconsistentes (ex.: 2026 usa "VW").
const SHEET_BRAND_NORMALIZE = {
  'VW': 'VOLKSWAGEN',
};

/**
 * Lê todos os .xlsx em `inmetro/` e devolve:
 *   { years: number[], byYear: Map<ano, Map<"MODELO||VERSAO", dados>> }
 *
 * Filtrado pela marca recebida. Carrega todos os anos disponíveis de uma vez
 * para que o merge possa usar fallback entre anos.
 */
export async function loadInmetroData(brandName) {
  const rawMarca = String(brandName ?? '').toUpperCase().trim().replace(/-/g, ' ');
  const targetMarca = BRAND_NAME_MAP[rawMarca] ?? rawMarca;
  if (!targetMarca) {
    logger.warn('loadInmetroData chamado sem brandName — retornando vazio');
    return { years: [], byYear: new Map() };
  }

  const entries = await readdir(INMETRO_DIR);
  const xlsxFiles = entries
    .filter((name) => /\.xlsx?$/i.test(name) && !name.startsWith('~'))
    .sort();

  if (!xlsxFiles.length) {
    logger.warn({ dir: INMETRO_DIR }, 'Nenhum .xlsx encontrado em inmetro/ — seguindo sem dados InMetro');
    return { years: [], byYear: new Map() };
  }

  const byYear = new Map();

  for (const xlsxFile of xlsxFiles) {
    const yearMatch = xlsxFile.match(/(20\d{2})/);
    const year = yearMatch ? parseInt(yearMatch[1], 10) : null;
    if (!year) {
      logger.warn({ xlsxFile }, 'Não consegui extrair ano do nome do arquivo — pulando');
      continue;
    }

    const path = join(INMETRO_DIR, xlsxFile);
    logger.info({ path, year }, 'InMetro: lendo planilha');

    const buf = await readFile(path);
    const wb = xlsx.read(buf, { type: 'buffer' });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const rows = xlsx.utils.sheet_to_json(sheet, { defval: null, header: 1 });

    if (rows.length < 2) {
      logger.warn({ path }, 'Planilha InMetro vazia — pulando');
      continue;
    }

    const header = rows[0].map((h) => (h ? String(h).trim().toLowerCase() : ''));
    const idx = {
      marca: header.indexOf('marca'),
      modelo: header.indexOf('modelo'),
      versao: header.findIndex((h) => h === 'versão' || h === 'versao'),
      motor: header.indexOf('motor'),
      cidadeKmL: header.indexOf('cidade km/l'),
      estradaKmL: header.indexOf('estrada km/l'),
      cidadeKmL2: header.indexOf('cidade km/l 2'),
      estradaKmL2: header.indexOf('estrada km/l 2'),
      cidadeKmLe: header.indexOf('cidade km/le'),
      estradaKmLe: header.indexOf('estrada km/le'),
      classificacao: header.findIndex((h) => h.includes('classificação geral') || h.includes('classificacao geral')),
    };

    if (idx.marca === -1 || idx.modelo === -1) {
      logger.warn({ xlsxFile, header }, 'Não consegui identificar colunas Marca/Modelo — pulando');
      continue;
    }

    const map = new Map();
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row) continue;

      const marcaRaw = String(row[idx.marca] ?? '').toUpperCase().trim();
      const marca = SHEET_BRAND_NORMALIZE[marcaRaw] ?? marcaRaw;
      if (!marca || marca !== targetMarca) continue;

      const modelo = norm(row[idx.modelo]);
      const versao = norm(row[idx.versao]);
      if (!modelo) continue;

      const motorRaw = idx.motor !== -1 ? String(row[idx.motor] ?? '').trim() : '';
      // Extrai só a cilindrada (primeiro número decimal, ex: "1.5-16V" → "1.5")
      const motorMatch = motorRaw.match(/(\d+[.,]\d+)/);
      const cilindrada = motorMatch ? motorMatch[1].replace(',', '.') : null;

      const key = `${modelo}||${versao}`;

      const cidadeKmLe = toFloat(row[idx.cidadeKmLe]);
      const estradaKmLe = toFloat(row[idx.estradaKmLe]);
      const cidadeKmL = toFloat(row[idx.cidadeKmL2]) ?? toFloat(row[idx.cidadeKmL]);
      const estradaKmL = toFloat(row[idx.estradaKmL2]) ?? toFloat(row[idx.estradaKmL]);

      const temCombustao = cidadeKmL != null || estradaKmL != null;
      const temEletrico = cidadeKmLe != null || estradaKmLe != null;
      let combustivel = null;
      if (temCombustao && temEletrico) combustivel = 'hibrido';
      else if (temCombustao) combustivel = 'combustao';
      else if (temEletrico) combustivel = 'eletrico';

      map.set(key, {
        consumo_cidade: cidadeKmL,
        consumo_estrada: estradaKmL,
        consumo_cidade_eletrico: cidadeKmLe,
        consumo_estrada_eletrico: estradaKmLe,
        classificacao_inmetro: row[idx.classificacao] ? String(row[idx.classificacao]).trim() : null,
        combustivel,
        cilindrada,
      });
    }

    logger.info({ marca: targetMarca, year, count: map.size }, 'InMetro: registros da marca carregados');
    byYear.set(year, map);
  }

  const years = [...byYear.keys()].sort();
  return { years, byYear };
}

function norm(v) {
  if (v === null || v === undefined) return '';
  return String(v).replace(/\r\n/g, '\n').toUpperCase().trim();
}

function toFloat(v) {
  if (v === null || v === undefined || v === '' || v === '\\') return null;
  if (typeof v === 'number') return v;
  const s = String(v).replace(',', '.').replace(/[^\d.-]/g, '');
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
}
