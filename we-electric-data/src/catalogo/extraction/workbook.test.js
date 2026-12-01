import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import xlsx from 'xlsx';
import { extractWorkbook, workbookToRaw } from './workbook.js';

function fixture() {
  const book = xlsx.utils.book_new();
  const sheet = xlsx.utils.aoa_to_sheet([
    ['Tabela 2014 — edição, não ano-modelo'],
    ['Marca', 'Modelo', 'Versão', 'Cidade km/le', 'Consumo MJ/km'],
    ['VW', 'MODELO', '1.0 / 1.0 T', 42.5, 0.6],
    ['VW', 'MODELO', '1.0 / 1.0 T', 42.5, 0.6],
  ]);
  sheet.F3 = { t: 'n', v: 84, f: 'D3*2' };
  sheet.G3 = { t: 'b', v: false };
  sheet.H3 = { t: 'n', v: 45000, z: 'yyyy-mm-dd' };
  sheet['!ref'] = 'A1:H4';
  sheet['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 4 } }];
  xlsx.utils.book_append_sheet(book, sheet, 'Tabela de consumo');
  xlsx.utils.book_append_sheet(book, xlsx.utils.aoa_to_sheet([['Nota', 'km/le não é km/kWh']]), 'Notas');
  xlsx.utils.book_append_sheet(book, {}, 'Vazia');
  book.Workbook = { Sheets: [{ Hidden: 0 }, { Hidden: 1 }, { Hidden: 0 }] };
  return xlsx.write(book, { type: 'buffer', bookType: 'xlsx' });
}

describe('raw workbook evidence (synthetic fixtures only on host)', () => {
  it('preserves every sheet, repeated row and exact evidence locator without normalizing', () => {
    const bytes = fixture();
    const raw = extractWorkbook(bytes);
    expect(raw.input).toEqual({ sha256: createHash('sha256').update(bytes).digest('hex'), byteLength: bytes.length });
    expect(raw.sheets.map((sheet) => sheet.name)).toEqual(['Tabela de consumo', 'Notas', 'Vazia']);
    expect(raw.sheets[1].hidden).toBe(1);
    expect(raw.sheets[2].cells).toEqual([]);
    expect(raw.sheets[0].merges).toEqual(['A1:E1']);
    expect(raw.sheets[0].cells.find((cell) => cell.address === 'D3')).toMatchObject({
      sheet: 'Tabela de consumo', row: 3, column: 4, type: 'n', value: 42.5,
    });
    expect(raw.sheets[0].cells.find((cell) => cell.address === 'D4').value).toBe(42.5);
    expect(JSON.stringify(raw)).not.toContain('modelYear');
    expect(raw).toEqual(extractWorkbook(bytes));
  });
  it('preserves formula and cached value, boolean false and date serial independently', () => {
    const cells = extractWorkbook(fixture()).sheets[0].cells;
    expect(cells.find((cell) => cell.address === 'F3')).toMatchObject({ value: 84, formula: 'D3*2' });
    expect(cells.find((cell) => cell.address === 'G3').value).toBe(false);
    expect(cells.find((cell) => cell.address === 'H3')).toMatchObject({ type: 'n', value: 45000, numberFormat: 'yyyy-mm-dd' });
  });
  it.each([Buffer.alloc(0), Buffer.from('<html>not a workbook</html>'), Buffer.from('PK\x03\x04invalid')])(
    'rejects empty, non-ZIP and broken archives without embedding document text', (bytes) => {
      expect(() => extractWorkbook(bytes)).toThrow(/^(DOCUMENT_SIZE|WORKBOOK_FORMAT|WORKBOOK_INVALID)$/);
    },
  );
  it('rejects pathological worksheet dimensions before iterating cells', () => {
    expect(() => workbookToRaw({ SheetNames: ['Large'], Sheets: { Large: { '!ref': 'A1:XFD1048576' } } }, {}))
      .toThrow('WORKBOOK_LIMIT');
  });
  it('rejects too many worksheets without truncating them', () => {
    expect(() => workbookToRaw({ SheetNames: Array.from({ length: 101 }, (_, i) => `sheet${i}`) }, {}))
      .toThrow('WORKBOOK_LIMIT');
  });
  it('preserves offsets, errors, stubs, zero and missing cells distinctly', () => {
    const sheet = { '!ref': 'C2:H4', C2: { t: 's', v: 'Combustível / ciclo' },
      C4: { t: 's', v: '12,3 km/le' }, D4: { t: 'n', v: 0 },
      F4: { t: 'n', v: 3, f: '1+2' }, G4: { t: 'e', v: 7 }, H4: { t: 'z' } };
    const cells = workbookToRaw({ SheetNames: ['Dados'], Sheets: { Dados: sheet } }, {}).sheets[0].cells;
    expect(cells.find((cell) => cell.address === 'C4')).toMatchObject({ sheetIndex: 0, row: 4, column: 3, value: '12,3 km/le' });
    expect(cells.find((cell) => cell.address === 'D4').value).toBe(0);
    expect(cells.some((cell) => cell.address === 'E4')).toBe(false);
    expect(cells.find((cell) => cell.address === 'G4')).toMatchObject({ type: 'e', value: 7 });
    expect(cells.find((cell) => cell.address === 'H4')).toMatchObject({ type: 'z', value: null });
  });
  it('changes the source digest when one cell changes', () => {
    const original = fixture();
    const book = xlsx.read(original, { type: 'buffer' });
    book.Sheets['Tabela de consumo'].D3.v = 43;
    const changed = xlsx.write(book, { type: 'buffer', bookType: 'xlsx' });
    expect(extractWorkbook(changed).input.sha256).not.toBe(extractWorkbook(original).input.sha256);
  });
});
