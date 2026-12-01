import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { adaptInmetroWorkbook, INMETRO_ADAPTER_VERSION, INMETRO_LIMITS } from './inmetro.js';

const layout = JSON.parse(readFileSync(new URL('../../../../docs/catalogo/fixtures/inmetro-layouts.json', import.meta.url), 'utf8'));
const sha256 = 'a'.repeat(64);
function columnName(column) {
  let name = '';
  while (column > 0) { column -= 1; name = String.fromCharCode(65 + column % 26) + name; column = Math.floor(column / 26); }
  return name;
}
function cell(row, column, value, type = 's', extra = {}) {
  return { sheetIndex: 0, sheet: 'Synthetic', row, column, address: `${columnName(column)}${row}`, type, value, ...extra };
}
function fixture(extraCells = [], lastRow = 2) {
  return { layout, manifest: { sha256, byteLength: 100, originalFilename: 'local.xlsx', rawFile: 'local.json',
    imageId: 'sha256:local-test-image', kind: 'derived', provenanceStatus: 'incomplete', parentArtifactId: null,
    modelYear: null, declaredEditionLabel: 'unverified label' },
  workbook: { schemaVersion: 1, parser: { name: 'sheetjs', version: '0.20.3' }, input: { sha256, byteLength: 100 },
    sheets: [{ sheetIndex: 0, name: 'Synthetic', declaredRange: `A1:AB${lastRow}`, hidden: 0, merges: [],
      cells: [...layout.columns.map((col) => cell(1, col.column, col.header)), cell(2, 2, ' Brand '), cell(2, 3, 'Model'), ...extraCells] }] } };
}
function fields(extraCells) { return adaptInmetroWorkbook(fixture(extraCells)).candidates[0].fields; }
function assertCode(input, code) { expect(() => adaptInmetroWorkbook(input)).toThrow(code); }

describe('pure INMETRO row candidates', () => {
  it('retains all 28 original fields, distinct header locators, context evidence and unlinked provenance deterministically', () => {
    const input = fixture([cell(2, 22, ' 48,8 ', 's', { formatted: '48,8', numberFormat: '0.0' }), cell(2, 25, '197')]);
    const before = structuredClone(input);
    const output = adaptInmetroWorkbook(input);
    const candidate = output.candidates[0];
    expect(adaptInmetroWorkbook(input)).toEqual(output);
    expect(input).toEqual(before);
    expect(Object.keys(candidate.fields)).toEqual(layout.columns.map((col) => col.field));
    expect(candidate.id).toBe(`${sha256}:0:2:${INMETRO_ADAPTER_VERSION}`);
    expect(candidate).toMatchObject({ subjectId: null, canonicalIdentity: null, modelYear: null, publicationStatus: 'pending_review' });
    expect(output.artifact).toMatchObject({ kind: 'derived', provenanceStatus: 'incomplete', parentArtifactId: null, modelYear: null });
    expect(output.extraction).toEqual({ schemaVersion: 1, parser: { name: 'sheetjs', version: '0.20.3' }, rawFile: 'local.json', imageId: 'sha256:local-test-image' });
    expect(candidate.fields.brandLabel.normalized).toBe('Brand');
    expect(candidate.fields.equivalentConsumptionCity).toMatchObject({ original: { present: true, value: ' 48,8 ', formatted: '48,8', numberFormat: '0.0' },
      normalized: 48.8, readingState: 'parsed', locator: { address: 'V2', sha256 }, header: { original: { value: 'Cidade km/le' }, locator: { address: 'V1' } },
      context: { unit: 'km/le', fuel: null, cycle: null, mode: null, scenario: 'city' },
      contextEvidence: { unit: { locator: { address: 'V1' }, header: 'Cidade km/le' }, fuel: null }, calculationEligible: false });
    expect(candidate.fields.electricRange.context).toEqual({ unit: 'km', fuel: null, cycle: null, mode: 'electric', scenario: null });
    for (const field of Object.values(candidate.fields)) {
      expect(field.publicationStatus).toBe('pending_review');
      expect(field.calculationEligible).toBe(false);
      expect(field.header.locator.row).toBe(1);
      expect(field.diagnostics).toContain('provenance_incomplete');
      expect(Object.keys(field.contextEvidence)).toEqual(['unit', 'fuel', 'cycle', 'mode', 'scenario']);
    }
    candidate.fields.equivalentConsumptionCity.original.value = 'mutated output';
    expect(input).toEqual(before);
  });

  it.each(['0', '+0', ' 2,03 ', '2.03', '+12', '001.20'])(
    'accepts only entire decimal lexical values: %s', (value) => {
      expect(fields([cell(2, 24, value)]).energyConsumption).toMatchObject({ normalized: Number(value.trim().replace(',', '.')), readingState: 'parsed' });
    });
  it.each(['12 km/l', '(km/l e) 35,9', '(k3m0/,l7 e)', 'fó1s9s8il', '#VALUE!', '1e2', '1,234.5', '.5', '1.', 'Infinity', '-1', '12\n3'])(
    'rejects contaminated, partial, negative or nonfinite metrics: %s', (value) => {
      expect(fields([cell(2, 22, value)]).equivalentConsumptionCity).toMatchObject({ normalized: null, readingState: 'invalid_value', original: { value } });
    });
  it.each(layout.unresolvedMarkerTokens)('keeps unresolved token %s in number and text fields', (value) => {
    const result = fields([cell(2, 11, value), cell(2, 4, value)]);
    expect(result.nmogNox.readingState).toBe('marker_unresolved');
    expect(result.versionLabel.readingState).toBe('marker_unresolved');
    expect(result.nmogNox.original.value).toBe(value);
  });
  it('distinguishes absent, stub, null, whitespace, native numeric zero, errors, booleans and formulas/cache', () => {
    const result = fields([cell(2, 5, null, 'z'), cell(2, 6, null), cell(2, 7, '  '), cell(2, 11, 0, 'n'),
      cell(2, 12, 7, 'e'), cell(2, 13, true, 'b'), cell(2, 22, 48.8, 'n', { formula: '1+2', formatted: '48.8', numberFormat: '0.0' }), cell(2, 25, '0')]);
    expect(result.versionLabel).toMatchObject({ original: { present: false }, readingState: 'absent_cell', locator: { address: 'D2' } });
    for (const key of ['engineLabel', 'propulsionLabel', 'transmissionLabel']) expect(result[key].readingState).toBe('empty_cell');
    expect(result.nmogNox).toMatchObject({ normalized: 0, readingState: 'parsed', context: { unit: null } });
    for (const key of ['co', 'nox', 'equivalentConsumptionCity']) expect(result[key]).toMatchObject({ normalized: null, readingState: 'unsupported_type' });
    expect(result.equivalentConsumptionCity.original).toMatchObject({ value: 48.8, formula: '1+2', formatted: '48.8', numberFormat: '0.0' });
    expect(result.equivalentConsumptionCity.diagnostics).toContain('formula_requires_review');
    expect(result.electricRange).toMatchObject({ normalized: 0, readingState: 'parsed', calculationEligible: false });
    expect(result.electricRange.diagnostics).toContain('zero_measurement_requires_review');
  });
  it('preserves declared text and independent metric slots without domain inference', () => {
    const result = fields([cell(2, 4, 'REEV (MY25)'), cell(2, 5, '1.0-12V T'), cell(2, 6, 'Plug-In'), cell(2, 7, 'A - 6'),
      cell(2, 10, 'F'), cell(2, 14, 'A'), cell(2, 18, '9,8'), cell(2, 19, '11,0'), cell(2, 20, '14,2'), cell(2, 21, '15,5'), cell(2, 24, 2.03, 'n')]);
    expect(result.propulsionLabel).toMatchObject({ normalized: 'Plug-In', normalizedLabel: 'plug_in_unspecified' });
    expect(result.transmissionLabel.normalized).toBe('A - 6');
    expect(result.versionLabel.normalized).toBe('REEV (MY25)');
    expect(result.relativeReductionLabel.normalized).toBe('A');
    expect([result.consumptionSlot1City, result.consumptionSlot1Highway, result.consumptionSlot2City, result.consumptionSlot2Highway].map((field) => field.normalized))
      .toEqual([9.8, 11, 14.2, 15.5]);
    for (const key of ['fuelCode', 'consumptionSlot1City', 'energyConsumption']) expect(result[key].context.fuel).toBeNull();
    expect(result.energyConsumption.context).toEqual({ unit: 'MJ/km', fuel: null, cycle: null, mode: null, scenario: null });
    expect(fields([cell(2, 6, 'FutureLabel')]).propulsionLabel).toMatchObject({ normalized: 'FutureLabel', normalizedLabel: null, diagnostics: expect.arrayContaining(['unknown_declared_label']) });
    expect(fields([cell(2, 10, 'FutureCode')]).fuelCode.diagnostics).toContain('unknown_declared_code');
  });
  it('keeps duplicate rows and versions as separate candidates and uses the latest repeated header evidence', () => {
    const input = fixture([...layout.columns.map((col) => cell(3, col.column, col.header)), cell(4, 2, ' Brand '), cell(4, 3, 'Model')], 4);
    const result = adaptInmetroWorkbook(input);
    expect(result.sheets[0].rows.map((row) => row.classification)).toEqual(['initial_header', 'candidate', 'repeated_header', 'candidate']);
    expect(result.candidates).toHaveLength(2);
    expect(result.candidates[0].id).not.toBe(result.candidates[1].id);
    expect(result.candidates[0].fields.brandLabel.header.locator.address).toBe('B1');
    expect(result.candidates[1].fields.brandLabel.header.locator.address).toBe('B3');
    expect(result.candidates[1].fields.brandLabel.contextEvidence.fuel).toBeNull();
  });
  it('reports physically absent blank rows separately from stubs/whitespace and preserves unresolved/unclassified rows', () => {
    const result = adaptInmetroWorkbook(fixture([cell(4, 1, null, 'z'), cell(4, 2, ' '), cell(5, 2, 'ND'), cell(6, 2, 'Footer')], 6));
    expect(result.candidates).toHaveLength(1);
    expect(result.sheets[0].rows.map((row) => row.classification)).toEqual(['initial_header', 'candidate', 'blank', 'blank', 'unclassified', 'unclassified']);
    expect(result.sheets[0].rows[2]).toMatchObject({ cells: [], absentColumns: Array.from({ length: 28 }, (_, i) => i + 1) });
    expect(result.sheets[0].rows[3].cells).toHaveLength(2);
    expect(result.sheets[0].rows[4].cells[0].value).toBe('ND');
  });
  it.each([[cell(3, 2, 'Marca'), cell(3, 3, 'Modelo')], [cell(3, 2, 'Modelo'), cell(3, 3, 'Marca')],
    [cell(3, 2, ' Marca '), cell(3, 3, ' Modelo ')]])(
    'does not promote partial or reordered headers to vehicles', (first, second) => {
      const result = adaptInmetroWorkbook(fixture([first, second], 3));
      expect(result.candidates).toHaveLength(1);
      expect(result.sheets[0].rows[2].classification).toBe('unclassified');
      expect(result.sheets[0].rows[2].cells).toEqual([first, second]);
    });
  it.each(['header', 'extra_data', 'extra_range'])('preserves unsupported layout %s without applying mapping', (kind) => {
    const input = fixture();
    if (kind === 'header') input.workbook.sheets[0].cells[0].value = 'Unknown';
    if (kind === 'extra_data') input.workbook.sheets[0].cells.push(cell(2, 29, 'extra'));
    if (kind === 'extra_range') input.workbook.sheets[0].declaredRange = 'A1:AC2';
    const result = adaptInmetroWorkbook(input);
    expect(result.candidates).toEqual([]);
    expect(result.sheets[0].classification).toBe('unsupported_layout');
    expect(result.sheets[0].rows[1].cells).toContainEqual(expect.objectContaining({ value: 'Model' }));
  });
  it('reports every sheet including empty, hidden and merged sheets without propagating values', () => {
    const input = fixture();
    input.workbook.sheets[0].merges = ['D2:E2'];
    input.workbook.sheets.push({ sheetIndex: 1, name: 'Empty', declaredRange: null, hidden: 2, merges: [], cells: [] });
    const output = adaptInmetroWorkbook(input);
    expect(output.sheets).toHaveLength(2);
    expect(output.sheets[1]).toMatchObject({ classification: 'unsupported_layout', hidden: 2, rows: [] });
    expect(output.candidates[0].fields.versionLabel.readingState).toBe('absent_cell');
    expect(output.sheets[0].diagnostics).toContain('merged_cells_not_filled');
  });

  it.each([
    ['hash mismatch', (input) => { input.manifest.sha256 = 'b'.repeat(64); }, 'INMETRO_INVALID_INPUT'],
    ['size mismatch', (input) => { input.manifest.byteLength++; }, 'INMETRO_INVALID_INPUT'],
    ['parser version', (input) => { input.workbook.parser.version = '0.18.5'; }, 'INMETRO_INVALID_INPUT'],
    ['schema version', (input) => { input.workbook.schemaVersion = 2; }, 'INMETRO_INVALID_INPUT'],
    ['unapproved provenance', (input) => { input.manifest.parentArtifactId = 'original'; }, 'INMETRO_MANIFEST'],
    ['cell coordinates', (input) => { input.workbook.sheets[0].cells[0].address = 'A0'; }, 'INMETRO_INVALID_CELL'],
    ['sheet coordinates', (input) => { input.workbook.sheets[0].cells[0].sheetIndex = 2; }, 'INMETRO_INVALID_CELL'],
    ['cell type mismatch', (input) => { input.workbook.sheets[0].cells[0].type = 'n'; }, 'INMETRO_INVALID_CELL'],
    ['unknown cell metadata', (input) => { input.workbook.sheets[0].cells[0].unexpected = true; }, 'INMETRO_INVALID_CELL'],
    ['nonfinite native', (input) => { input.workbook.sheets[0].cells.push(cell(2, 11, Infinity, 'n')); }, 'INMETRO_INVALID_CELL'],
    ['duplicate coordinate', (input) => { input.workbook.sheets[0].cells.push({ ...input.workbook.sheets[0].cells[0] }); }, 'INMETRO_DUPLICATE_COORDINATE'],
    ['reversed range', (input) => { input.workbook.sheets[0].declaredRange = 'B2:A1'; }, 'INMETRO_INVALID_COORDINATE'],
    ['invalid merge', (input) => { input.workbook.sheets[0].merges = ['A1:XFE1']; }, 'INMETRO_INVALID_COORDINATE'],
    ['duplicate sheet name', (input) => { input.workbook.sheets.push({ ...input.workbook.sheets[0], sheetIndex: 1 }); }, 'INMETRO_INVALID_INPUT'],
  ])('rejects malformed input: %s', (_name, mutate, code) => { const input = fixture(); mutate(input); assertCode(input, code); });
  it.each([
    ['sheets', 1, 'INMETRO_SHEET_LIMIT'], ['cells', 29, 'INMETRO_CELL_LIMIT'],
    ['positions', 55, 'INMETRO_POSITION_LIMIT'], ['rawBytes', 100, 'INMETRO_RAW_LIMIT'],
    ['rows', 1, 'INMETRO_ROW_LIMIT'], ['outputBytes', 100, 'INMETRO_OUTPUT_LIMIT'],
  ])('rejects the entire result at lowered operational %s limit', (name, maximum, code) => {
    const input = fixture();
    if (name === 'sheets') input.workbook.sheets.push({ sheetIndex: 1, name: 'Empty', declaredRange: null, hidden: 0, merges: [], cells: [] });
    assertCode({ ...input, limits: { [name]: maximum } }, code);
  });
  it('enforces actual hard row/position limits before expanding pathological ranges and forbids raising ceilings', () => {
    const input = fixture();
    input.workbook.sheets[0].declaredRange = 'A1:A100001';
    assertCode(input, 'INMETRO_ROW_LIMIT');
    input.workbook.sheets[0].declaredRange = 'A1:XFD1048576';
    assertCode(input, 'INMETRO_POSITION_LIMIT');
    assertCode({ ...fixture(), limits: { rows: INMETRO_LIMITS.rows + 1 } }, 'INMETRO_LIMIT_CONFIGURATION');
  });
  it('accepts exact serialized output ceiling and rejects one byte below without truncating success', () => {
    const input = fixture();
    const size = Buffer.byteLength(JSON.stringify(adaptInmetroWorkbook(input)));
    expect(adaptInmetroWorkbook({ ...input, limits: { outputBytes: size } }).candidates).toHaveLength(1);
    assertCode({ ...input, limits: { outputBytes: size - 1 } }, 'INMETRO_OUTPUT_LIMIT');
  });
});
