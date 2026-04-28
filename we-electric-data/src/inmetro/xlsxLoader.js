import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import xlsx from 'xlsx';
import { logger } from '../logger.js';

const INMETRO_DIR = fileURLToPath(new URL('../../inmetro/', import.meta.url));

/**
 * Lê o primeiro .xlsx em `inmetro/` (formato PBEV/InMetro) e devolve um Map
 * indexado por chave "MODELO||VERSAO" (UPPERCASE, trimado), filtrando só BYD.
 *
 * Para EVs/híbridos o InMetro registra consumo em km/le (km por litro
 * equivalente) — esses valores vão para `consumo_cidade`/`consumo_estrada`
 * porque é o que o frontend exibe como "consumo elétrico em km/kWh equivalente".
 *
 * Cabeçalhos esperados (PBEV 2026):
 *   Categoria | Marca | Modelo | Versão | Motor | Tipo Propulsão | ... |
 *   Cidade km/l | Estrada km/l | Cidade km/l 2 | Estrada km/l 2 |
 *   Cidade km/le | Estrada km/le | ... | Classificação Geral | Selo CONPET
 */
export async function loadInmetroData() {
  const entries = await readdir(INMETRO_DIR);
  const xlsxFile = entries.find((name) => /\.xlsx?$/i.test(name) && !name.startsWith('~'));
  if (!xlsxFile) {
    logger.warn({ dir: INMETRO_DIR }, 'Nenhum .xlsx encontrado em inmetro/ — seguindo sem dados InMetro');
    return new Map();
  }

  const path = join(INMETRO_DIR, xlsxFile);
  logger.info({ path }, 'InMetro: lendo planilha');

  const buf = await readFile(path);
  const wb = xlsx.read(buf, { type: 'buffer' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rows = xlsx.utils.sheet_to_json(sheet, { defval: null, header: 1 });

  if (rows.length < 2) {
    logger.warn({ path }, 'Planilha InMetro vazia');
    return new Map();
  }

  const header = rows[0].map((h) => (h ? String(h).trim().toLowerCase() : ''));
  const idx = {
    marca: header.indexOf('marca'),
    modelo: header.indexOf('modelo'),
    versao: header.findIndex((h) => h === 'versão' || h === 'versao'),
    cidadeKmL: header.indexOf('cidade km/l'),
    estradaKmL: header.indexOf('estrada km/l'),
    cidadeKmLe: header.indexOf('cidade km/le'),
    estradaKmLe: header.indexOf('estrada km/le'),
    classificacao: header.findIndex((h) => h.includes('classificação geral') || h.includes('classificacao geral')),
  };

  if (idx.marca === -1 || idx.modelo === -1) {
    logger.warn({ header }, 'Não consegui identificar colunas Marca/Modelo na planilha');
    return new Map();
  }

  const map = new Map();
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row) continue;

    const marca = row[idx.marca];
    if (marca !== 'BYD') continue;

    const modelo = norm(row[idx.modelo]);
    const versao = norm(row[idx.versao]);
    if (!modelo) continue;

    const key = `${modelo}||${versao}`;

    const cidadeKmLe = toFloat(row[idx.cidadeKmLe]);
    const estradaKmLe = toFloat(row[idx.estradaKmLe]);
    const cidadeKmL = toFloat(row[idx.cidadeKmL]);
    const estradaKmL = toFloat(row[idx.estradaKmL]);

    map.set(key, {
      consumo_cidade: cidadeKmLe ?? cidadeKmL,
      consumo_estrada: estradaKmLe ?? estradaKmL,
      consumo_eletrico: cidadeKmLe,
      classificacao_inmetro: row[idx.classificacao] ? String(row[idx.classificacao]).trim() : null,
    });
  }

  logger.info({ count: map.size }, 'InMetro: registros BYD carregados');
  return map;
}

function norm(v) {
  if (v === null || v === undefined) return '';
  return String(v).toUpperCase().trim();
}

function toFloat(v) {
  if (v === null || v === undefined || v === '' || v === '\\') return null;
  if (typeof v === 'number') return v;
  const s = String(v).replace(',', '.').replace(/[^\d.-]/g, '');
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
}
