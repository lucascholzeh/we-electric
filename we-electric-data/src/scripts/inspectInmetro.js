import { readFileSync } from 'fs';
import xlsx from 'xlsx';

const buf = readFileSync('./inmetro/Tabela_PBEV_2026_convertida.xlsx');
const wb = xlsx.read(buf, { type: 'buffer' });
const sheet = wb.Sheets[wb.SheetNames[0]];
const rows = xlsx.utils.sheet_to_json(sheet, { defval: null, header: 1 });
const header = rows[0];

const filterModelos = process.argv.slice(2);

for (let i = 1; i < rows.length; i++) {
  const row = rows[i];
  if (!row) continue;
  const marca = String(row[1] ?? '').trim();
  const modelo = String(row[2] ?? '').trim();
  if (marca !== 'GWM') continue;
  if (filterModelos.length && !filterModelos.some((f) => modelo.includes(f))) continue;
  console.log('---');
  console.log('Modelo:', modelo, '| Versão:', row[3]);
  for (let j = 0; j < header.length; j++) {
    const v = row[j];
    if (v === null || v === '' || v === '\\') continue;
    console.log(`  ${header[j]}: ${v}`);
  }
}
