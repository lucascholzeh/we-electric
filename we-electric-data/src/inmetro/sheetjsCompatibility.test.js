import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import xlsx, { version } from 'xlsx';

const officialTarball = 'https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz';

describe('SheetJS official distribution compatibility', () => {
  it('loads version 0.20.3 with the approved source and lock integrity', () => {
    const manifest = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
    const lock = JSON.parse(readFileSync(new URL('../../package-lock.json', import.meta.url), 'utf8'));

    expect(version).toBe('0.20.3');
    expect(manifest.dependencies.xlsx).toBe(officialTarball);
    expect(lock.packages[''].dependencies.xlsx).toBe(officialTarball);
    expect(lock.packages['node_modules/xlsx']).toMatchObject({
      version: '0.20.3',
      resolved: officialTarball,
      integrity: 'sha512-oLDq3jw7AcLqKWH2AhCpVTZl8mf6X2YReP+Neh0SJUzV/BdZYjth94tG5toiMB1PPrYtxOCfaoUCkvtuH+3AJA==',
    });
    expect(xlsx.read).toBeTypeOf('function');
    expect(xlsx.utils.sheet_to_json).toBeTypeOf('function');
  });

  it('preserves all synthetic sheets, Unicode headers and raw cell types through buffer read/write', () => {
    const workbook = xlsx.utils.book_new();
    const values = [
      ['Marca', 'Modelo', 'Versão', 'Cidade km/l', 'Cidade km/l 2', 'Ativo', 'Código'],
      ['FIAT', 'Modelo ç', 'Série elétrica', 0, '12,3', false, '00123'],
      ['BYD', 'Outro', null, 12.3, null, true, '00000'],
    ];
    xlsx.utils.book_append_sheet(workbook, xlsx.utils.aoa_to_sheet(values), 'Dados 2026');
    const notes = xlsx.utils.aoa_to_sheet([['Revisão', 'Observação'], [2, 'km/le não é km/kWh']]);
    notes['!merges'] = [{ s: { r: 2, c: 0 }, e: { r: 2, c: 1 } }];
    notes.A3 = { t: 's', v: 'Tabela derivada local' };
    notes.B4 = { t: 'n', v: 3, f: '1+2' };
    notes['!ref'] = 'A1:B4';
    xlsx.utils.book_append_sheet(workbook, notes, 'Notas e revisão');

    const buffer = xlsx.write(workbook, { type: 'buffer', bookType: 'xlsx' });
    const reopened = xlsx.read(buffer, { type: 'buffer' });

    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(reopened.SheetNames).toEqual(['Dados 2026', 'Notas e revisão']);
    expect(xlsx.utils.sheet_to_json(reopened.Sheets['Dados 2026'], { header: 1, defval: null })).toEqual(values);
    expect(reopened.Sheets['Dados 2026'].D2).toMatchObject({ t: 'n', v: 0 });
    expect(reopened.Sheets['Dados 2026'].E2).toMatchObject({ t: 's', v: '12,3' });
    expect(reopened.Sheets['Dados 2026'].F2).toMatchObject({ t: 'b', v: false });
    expect(reopened.Sheets['Dados 2026'].G2).toMatchObject({ t: 's', v: '00123' });
    expect(reopened.Sheets['Notas e revisão']['!merges']).toEqual(notes['!merges']);
    expect(reopened.Sheets['Notas e revisão'].B4).toMatchObject({ t: 'n', v: 3, f: '1+2' });
    expect(xlsx.utils.sheet_to_json(reopened.Sheets['Notas e revisão'], { header: 1, defval: null })).toEqual([
      ['Revisão', 'Observação'],
      [2, 'km/le não é km/kWh'],
      ['Tabela derivada local', null],
      [null, 3],
    ]);
  });
});
