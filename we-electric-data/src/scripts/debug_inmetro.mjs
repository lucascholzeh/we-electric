import xlsx from 'xlsx';
import { readFileSync, readdirSync } from 'fs';
const dir = './inmetro/';
const file = readdirSync(dir).find(f => /\.xlsx?$/i.test(f) && !f.startsWith('~'));
const buf = readFileSync(dir + file);
const wb = xlsx.read(buf, { type: 'buffer' });
const sheet = wb.Sheets[wb.SheetNames[0]];
const rows = xlsx.utils.sheet_to_json(sheet, { defval: null, header: 1 });
const hdr = rows[0].map(h => (h ? String(h).trim().toLowerCase() : ''));

const idx = {
  marca: hdr.indexOf('marca'),
  modelo: hdr.indexOf('modelo'),
  versao: hdr.findIndex((h) => h === 'versão' || h === 'versao'),
  cidadeKmL: hdr.indexOf('cidade km/l'),
  estradaKmL: hdr.indexOf('estrada km/l'),
  cidadeKmL2: hdr.indexOf('cidade km/l 2'),
  estradaKmL2: hdr.indexOf('estrada km/l 2'),
  cidadeKmLe: hdr.indexOf('cidade km/le'),
  estradaKmLe: hdr.indexOf('estrada km/le'),
};
console.log('idx:', JSON.stringify(idx));

function toFloat(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'string' && v.trim() === String.fromCharCode(92)) return null;
  if (typeof v === 'number') return v;
  const s = String(v).replace(',', '.').replace(/[^\d.-]/g, '');
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
}

const bydRows = rows.filter(r => r && String(r[idx.marca] ?? '').toUpperCase() === 'BYD');
for (const r of bydRows) {
  const modelo = r[idx.modelo];
  const versao = r[idx.versao];
  const cidL2 = toFloat(r[idx.cidadeKmL2]);
  const cidL = toFloat(r[idx.cidadeKmL]);
  const cidLe = toFloat(r[idx.cidadeKmLe]);
  const finalCidL = cidL2 ?? cidL;
  const temComb = finalCidL != null;
  const temElet = cidLe != null;
  let comb = null;
  if (temComb && temElet) comb = 'hibrido';
  else if (temComb) comb = 'combustao';
  else if (temElet) comb = 'eletrico';
  const rawL = r[idx.cidadeKmL];
  const rawL2 = r[idx.cidadeKmL2];
  console.log(`${modelo} | ${versao} | raw km/l="${rawL}" raw km/l2="${rawL2}" cidLe=${cidLe} -> ${comb}`);
}
