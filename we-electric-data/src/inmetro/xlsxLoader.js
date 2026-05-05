import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import xlsx from 'xlsx';
import { logger } from '../logger.js';

const INMETRO_DIR = fileURLToPath(new URL('../../inmetro/', import.meta.url));

/**
 * Lê o primeiro .xlsx em `inmetro/` (formato PBEV/InMetro) e devolve um Map
 * indexado por chave "MODELO||VERSAO" (UPPERCASE, trimado), filtrando pela marca recebida.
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
export async function loadInmetroData(brandName, targetYear = null) {
  const targetMarca = String(brandName ?? '').toUpperCase().trim();
  if (!targetMarca) {
    logger.warn('loadInmetroData chamado sem brandName — retornando vazio');
    return { year: null, byKey: new Map() };
  }

  const entries = await readdir(INMETRO_DIR);
  const xlsxFiles = entries.filter((name) => /\.xlsx?$/i.test(name) && !name.startsWith('~'));
  if (!xlsxFiles.length) {
    logger.warn({ dir: INMETRO_DIR }, 'Nenhum .xlsx encontrado em inmetro/ — seguindo sem dados InMetro');
    return { year: null, byKey: new Map() };
  }

  // Se targetYear foi passado, prioriza o arquivo que contém esse ano no nome.
  // Caso contrário usa o de ano mais recente (maior número no nome).
  const xlsxFile = targetYear
    ? (xlsxFiles.find((name) => name.includes(String(targetYear))) ?? xlsxFiles[0])
    : xlsxFiles.reduce((best, name) => {
        const m = name.match(/(20\d{2})/);
        const y = m ? parseInt(m[1], 10) : 0;
        const bm = best.match(/(20\d{2})/);
        const by = bm ? parseInt(bm[1], 10) : 0;
        return y > by ? name : best;
      });
  if (!xlsxFile) {
    logger.warn({ dir: INMETRO_DIR }, 'Nenhum .xlsx encontrado em inmetro/ — seguindo sem dados InMetro');
    return { year: null, byKey: new Map() };
  }

  // Ano vem do nome do arquivo: Tabela_PBEV_2026_*.xlsx → 2026
  const yearMatch = xlsxFile.match(/(20\d{2})/);
  const year = yearMatch ? parseInt(yearMatch[1], 10) : null;
  if (!year) {
    logger.warn({ xlsxFile }, 'Não consegui extrair ano do nome do arquivo (esperado padrão Tabela_PBEV_YYYY_*.xlsx)');
  }

  const path = join(INMETRO_DIR, xlsxFile);
  logger.info({ path, year }, 'InMetro: lendo planilha');

  const buf = await readFile(path);
  const wb = xlsx.read(buf, { type: 'buffer' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rows = xlsx.utils.sheet_to_json(sheet, { defval: null, header: 1 });

  if (rows.length < 2) {
    logger.warn({ path }, 'Planilha InMetro vazia');
    return { year, byKey: new Map() };
  }

  const header = rows[0].map((h) => (h ? String(h).trim().toLowerCase() : ''));
  const idx = {
    marca: header.indexOf('marca'),
    modelo: header.indexOf('modelo'),
    versao: header.findIndex((h) => h === 'versão' || h === 'versao'),
    cidadeKmL: header.indexOf('cidade km/l'),
    estradaKmL: header.indexOf('estrada km/l'),
    // Combustão pura e híbridos não plug-in trazem o consumo nas colunas com sufixo "2"
    cidadeKmL2: header.indexOf('cidade km/l 2'),
    estradaKmL2: header.indexOf('estrada km/l 2'),
    cidadeKmLe: header.indexOf('cidade km/le'),
    estradaKmLe: header.indexOf('estrada km/le'),
    classificacao: header.findIndex((h) => h.includes('classificação geral') || h.includes('classificacao geral')),
  };

  if (idx.marca === -1 || idx.modelo === -1) {
    logger.warn({ header }, 'Não consegui identificar colunas Marca/Modelo na planilha');
    return { year, byKey: new Map() };
  }

  const map = new Map();
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row) continue;

    const marca = row[idx.marca];
    if (!marca || String(marca).toUpperCase().trim() !== targetMarca) continue;

    const modelo = norm(row[idx.modelo]);
    const versao = norm(row[idx.versao]);
    if (!modelo) continue;

    const key = `${modelo}||${versao}`;

    const cidadeKmLe = toFloat(row[idx.cidadeKmLe]);
    const estradaKmLe = toFloat(row[idx.estradaKmLe]);
    // Para flex (Cidade km/l = álcool, Cidade km/l 2 = gasolina) preferimos gasolina.
    // Para os demais casos (combustão a gasolina/diesel, HEV) só uma das duas vem preenchida.
    const cidadeKmL = toFloat(row[idx.cidadeKmL2]) ?? toFloat(row[idx.cidadeKmL]);
    const estradaKmL = toFloat(row[idx.estradaKmL2]) ?? toFloat(row[idx.estradaKmL]);

    // Inferência de tipo de combustível pela presença das colunas:
    //   km/l + km/le → híbrido | só km/l → combustão | só km/le → elétrico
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
    });
  }

  logger.info({ marca: targetMarca, year, count: map.size }, 'InMetro: registros da marca carregados');
  return { year, byKey: map };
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
