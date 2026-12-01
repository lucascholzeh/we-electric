export const INMETRO_ADAPTER_VERSION = '1.0.0';
export const INMETRO_LIMITS = Object.freeze({ sheets: 100, cells: 1_000_000, positions: 1_000_000,
  rawBytes: 16 * 1024 * 1024, rows: 100_000, outputBytes: 128 * 1024 * 1024 });

function fail(code) { throw Object.assign(new Error(code), { code }); }
function object(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }
function keys(value, required, optional = []) {
  return object(value) && required.every((key) => Object.hasOwn(value, key))
    && Object.keys(value).every((key) => required.includes(key) || optional.includes(key));
}
function integer(value, maximum) { return Number.isSafeInteger(value) && value > 0 && value <= maximum; }
function bytes(value) {
  try { return Buffer.byteLength(JSON.stringify(value), 'utf8'); } catch { fail('INMETRO_INVALID_INPUT'); }
}
function columnName(column) {
  let name = '';
  while (column > 0) { column -= 1; name = String.fromCharCode(65 + column % 26) + name; column = Math.floor(column / 26); }
  return name;
}
function point(address) {
  const match = typeof address === 'string' && /^([A-Z]+)([1-9][0-9]*)$/.exec(address);
  if (!match) fail('INMETRO_INVALID_COORDINATE');
  let column = 0;
  for (const char of match[1]) column = column * 26 + char.charCodeAt(0) - 64;
  const row = Number(match[2]);
  if (!integer(column, 16384) || !integer(row, 1048576)) fail('INMETRO_INVALID_COORDINATE');
  return { column, row };
}
function range(address) {
  if (typeof address !== 'string' || address.split(':').length > 2) fail('INMETRO_INVALID_COORDINATE');
  const [start, end = start] = address.split(':');
  const first = point(start), last = point(end);
  if (first.row > last.row || first.column > last.column) fail('INMETRO_INVALID_COORDINATE');
  return { first, last };
}

function validate(workbook, manifest, layout, ceilings) {
  if (!object(layout) || layout.schemaVersion !== 1 || layout.layoutId !== 'inmetro-local-converted-28-v1'
    || layout.headerRow !== 1 || layout.headerMatch !== 'exact_ordered_values'
    || !Array.isArray(layout.columns) || layout.columns.length !== 28
    || !layout.columns.every((col, i) => col.column === i + 1 && typeof col.header === 'string'
      && typeof col.field === 'string' && ['text', 'declared_label', 'declared_code', 'number'].includes(col.kind))
    || new Set(layout.columns.map((col) => col.field)).size !== 28
    || layout.numericStringPattern !== '^[+-]?[0-9]+(?:[.,][0-9]+)?$'
    || !Array.isArray(layout.unresolvedMarkerTokens) || !object(layout.propulsionDeclaredLabels)
    || !Array.isArray(layout.observedFuelCodes) || !Array.isArray(layout.observedTransmissionLabels)) fail('INMETRO_LAYOUT_DESCRIPTOR');
  if (!object(manifest) || !/^[a-f0-9]{64}$/.test(manifest.sha256)
    || !integer(manifest.byteLength, 50 * 1024 * 1024)
    || manifest.kind !== 'derived' || manifest.provenanceStatus !== 'incomplete'
    || manifest.parentArtifactId !== null || manifest.modelYear !== null
    || typeof manifest.originalFilename !== 'string' || typeof manifest.rawFile !== 'string'
    || typeof manifest.imageId !== 'string') fail('INMETRO_MANIFEST');
  if (!keys(workbook, ['schemaVersion', 'parser', 'input', 'sheets']) || workbook.schemaVersion !== 1
    || !keys(workbook.parser, ['name', 'version']) || workbook.parser.name !== 'sheetjs' || workbook.parser.version !== '0.20.3'
    || !keys(workbook.input, ['sha256', 'byteLength']) || workbook.input.sha256 !== manifest.sha256
    || workbook.input.byteLength !== manifest.byteLength || !Array.isArray(workbook.sheets)) fail('INMETRO_INVALID_INPUT');
  if (workbook.sheets.length > ceilings.sheets) fail('INMETRO_SHEET_LIMIT');
  if (bytes(workbook) > ceilings.rawBytes) fail('INMETRO_RAW_LIMIT');
  const names = new Set();
  let cells = 0, positions = 0, rowCount = 0;
  return workbook.sheets.map((sheet, index) => {
    if (!keys(sheet, ['sheetIndex', 'name', 'declaredRange', 'hidden', 'merges', 'cells'])
      || sheet.sheetIndex !== index || typeof sheet.name !== 'string' || names.has(sheet.name)
      || ![0, 1, 2].includes(sheet.hidden) || !Array.isArray(sheet.merges) || !Array.isArray(sheet.cells)) fail('INMETRO_INVALID_INPUT');
    names.add(sheet.name);
    if (sheet.merges.length > ceilings.cells) fail('INMETRO_CELL_LIMIT');
    for (const merged of sheet.merges) range(merged);
    const bounds = sheet.declaredRange === null ? null : range(sheet.declaredRange);
    const rows = new Map();
    if (bounds) {
      positions += (bounds.last.row - bounds.first.row + 1) * (bounds.last.column - bounds.first.column + 1);
      if (positions > ceilings.positions) fail('INMETRO_POSITION_LIMIT');
      rowCount += bounds.last.row - bounds.first.row + 1;
      if (rowCount > ceilings.rows) fail('INMETRO_ROW_LIMIT');
      // Only enumerate rows, never the rectangular set of missing cells.
      for (let row = bounds.first.row; row <= bounds.last.row; row++) rows.set(row, new Map());
    }
    for (const cell of sheet.cells) {
      if (++cells > ceilings.cells) fail('INMETRO_CELL_LIMIT');
      if (!keys(cell, ['sheetIndex', 'sheet', 'row', 'column', 'address', 'type', 'value'], ['formatted', 'numberFormat', 'formula'])
        || cell.sheetIndex !== index || cell.sheet !== sheet.name || !integer(cell.row, 1048576) || !integer(cell.column, 16384)
        || cell.address !== `${columnName(cell.column)}${cell.row}` || !['s', 'n', 'b', 'e', 'z'].includes(cell.type)
        || !(cell.value === null || ['string', 'boolean'].includes(typeof cell.value)
          || typeof cell.value === 'number' && Number.isFinite(cell.value))
        || ['formatted', 'numberFormat', 'formula'].some((key) => Object.hasOwn(cell, key) && typeof cell[key] !== 'string')
        || cell.type === 's' && cell.value !== null && typeof cell.value !== 'string'
        || cell.type === 'n' && cell.value !== null && typeof cell.value !== 'number'
        || cell.type === 'b' && cell.value !== null && typeof cell.value !== 'boolean'
        || cell.type === 'z' && cell.value !== null) fail('INMETRO_INVALID_CELL');
      if (!rows.has(cell.row)) {
        if (++rowCount > ceilings.rows) fail('INMETRO_ROW_LIMIT');
        rows.set(cell.row, new Map());
      }
      if (rows.get(cell.row).has(cell.column)) fail('INMETRO_DUPLICATE_COORDINATE');
      rows.get(cell.row).set(cell.column, cell);
    }
    return { sheet, rows: [...rows].sort(([a], [b]) => a - b) };
  });
}

function lexical(cell, descriptor, layout) {
  const result = { normalized: null, normalizedLabel: null, readingState: 'absent_cell', diagnostics: [] };
  if (!cell) return result;
  if (Object.hasOwn(cell, 'formula')) return { ...result, readingState: 'unsupported_type', diagnostics: ['formula_requires_review'] };
  if (cell.value === null || cell.type === 'z' || cell.type === 's' && cell.value.trim() === '') {
    return { ...result, readingState: 'empty_cell' };
  }
  if (cell.type === 's' && layout.unresolvedMarkerTokens.includes(cell.value.trim())) {
    return { ...result, readingState: 'marker_unresolved', diagnostics: ['marker_legend_pending'] };
  }
  if (descriptor.kind === 'number') {
    if (!['n', 's'].includes(cell.type)) return { ...result, readingState: 'unsupported_type' };
    if (cell.type === 's' && !new RegExp(layout.numericStringPattern).test(cell.value.trim())) {
      return { ...result, readingState: 'invalid_value', diagnostics: ['invalid_decimal'] };
    }
    const value = cell.type === 'n' ? cell.value : Number(cell.value.trim().replace(',', '.'));
    if (!Number.isFinite(value) || value < 0) return { ...result, readingState: 'invalid_value', diagnostics: ['invalid_nonnegative_decimal'] };
    result.normalized = value;
    if (value === 0 && descriptor.column >= 18 && descriptor.column <= 25) result.diagnostics.push('zero_measurement_requires_review');
  } else {
    if (cell.type !== 's') return { ...result, readingState: 'unsupported_type' };
    result.normalized = cell.value.trim();
    if (descriptor.field === 'propulsionLabel') {
      result.normalizedLabel = Object.hasOwn(layout.propulsionDeclaredLabels, result.normalized)
        ? layout.propulsionDeclaredLabels[result.normalized] : null;
      if (result.normalizedLabel === null) result.diagnostics.push('unknown_declared_label');
    }
    if (descriptor.field === 'fuelCode') {
      result.diagnostics.push('fuel_legend_pending');
      if (!layout.observedFuelCodes.includes(result.normalized)) result.diagnostics.push('unknown_declared_code');
    }
    if (descriptor.field === 'transmissionLabel' && !layout.observedTransmissionLabels.includes(result.normalized)) {
      result.diagnostics.push('unknown_declared_code');
    }
  }
  return { ...result, readingState: 'parsed' };
}

function locator(sha256, sheet, row, column) {
  return { sha256, sheetIndex: sheet.sheetIndex, sheet: sheet.name, row, column, address: `${columnName(column)}${row}` };
}
function fieldFor(column, cell, header, sheet, row, sha256, layout) {
  const at = locator(sha256, sheet, row, column.column);
  const headerAt = locator(sha256, sheet, header.row, column.column);
  const read = lexical(cell, column, layout);
  const context = {}, contextEvidence = {};
  for (const key of ['unit', 'fuel', 'cycle', 'mode', 'scenario']) {
    context[key] = column[key] ?? null;
    contextEvidence[key] = context[key] === null ? null : { locator: headerAt, header: column.header };
  }
  return { key: column.field, original: cell ? { present: true, ...cell } : { present: false }, locator: at,
    header: { original: { ...header.cells.get(column.column) }, locator: headerAt }, ...read, context, contextEvidence,
    calculationEligible: false, publicationStatus: 'pending_review',
    diagnostics: [...read.diagnostics, ...(column.kind === 'number'
      ? ['measurement_context_pending', 'provenance_incomplete'] : ['provenance_incomplete'])] };
}
function blank(cell) {
  return !Object.hasOwn(cell, 'formula') && (cell.value === null || cell.type === 'z'
    || cell.type === 's' && cell.value.trim() === '');
}

/** Pure adapter of the validated raw contract. No parsing, I/O, domain conversion or canonical identity. */
export function adaptInmetroWorkbook({ workbook, manifest, layout, limits = {} } = {}) {
  if (!object(limits) || Object.keys(limits).some((key) => !Object.hasOwn(INMETRO_LIMITS, key)
    || !integer(limits[key], INMETRO_LIMITS[key]))) fail('INMETRO_LIMIT_CONFIGURATION');
  const ceilings = { ...INMETRO_LIMITS, ...limits };
  const validated = validate(workbook, manifest, layout, ceilings);
  const output = { schemaVersion: 1, adapter: { name: 'inmetro-row-candidates', version: INMETRO_ADAPTER_VERSION },
    layout: { id: layout.layoutId, schemaVersion: layout.schemaVersion },
    extraction: { schemaVersion: workbook.schemaVersion, parser: { ...workbook.parser }, rawFile: manifest.rawFile, imageId: manifest.imageId },
    artifact: { sha256: manifest.sha256, byteLength: manifest.byteLength, originalFilename: manifest.originalFilename,
      kind: 'derived', provenanceStatus: 'incomplete', parentArtifactId: null,
      declaredEditionLabel: manifest.declaredEditionLabel ?? null, modelYear: null },
    publicationStatus: 'pending_review', diagnostics: ['original_artifact_link_pending'], candidates: [], sheets: [] };
  let outputBytes = bytes(output);
  function reserve(value, hasPrevious) {
    outputBytes += bytes(value) + (hasPrevious ? 1 : 0);
    if (outputBytes > ceilings.outputBytes) fail('INMETRO_OUTPUT_LIMIT');
  }
  for (const { sheet, rows } of validated) {
    const initial = rows.find(([row]) => row === layout.headerRow)?.[1];
    const matches = (cells) => cells?.size === 28 && layout.columns.every((col) => {
      const cell = cells.get(col.column);
      return cell?.type === 's' && cell.value === col.header && !Object.hasOwn(cell, 'formula');
    });
    const extraColumns = rows.some(([, cells]) => [...cells.keys()].some((column) => column > 28))
      || sheet.declaredRange !== null && range(sheet.declaredRange).last.column > 28;
    const supported = matches(initial) && !extraColumns;
    const report = { sheetIndex: sheet.sheetIndex, sheet: sheet.name, hidden: sheet.hidden,
      declaredRange: sheet.declaredRange, merges: [...sheet.merges],
      classification: supported ? 'supported_layout' : 'unsupported_layout',
      diagnostics: [...(!supported ? ['unsupported_layout'] : []), ...(extraColumns ? ['extra_columns'] : []),
        ...(sheet.merges.length ? ['merged_cells_not_filled'] : [])], rows: [] };
    reserve(report, output.sheets.length > 0);
    let header = { row: layout.headerRow, cells: initial };
    for (const [row, cells] of rows) {
      let classification, candidateId = null;
      if (!supported) classification = 'unsupported_layout';
      else if (row === layout.headerRow) classification = 'initial_header';
      else if (matches(cells)) { classification = 'repeated_header'; header = { row, cells }; }
      else if ([...cells.values()].every(blank)) classification = 'blank';
      else {
        const brand = lexical(cells.get(2), layout.columns[1], layout);
        const model = lexical(cells.get(3), layout.columns[2], layout);
        const headerValues = new Set(layout.columns.map((col) => col.header));
        const headerLike = [cells.get(2), cells.get(3)].some((cell) => cell?.type === 's' && headerValues.has(cell.value?.trim()))
          || [...cells.values()].filter((cell) => cell.type === 's' && headerValues.has(cell.value?.trim())).length >= 2;
        classification = !headerLike && brand.readingState === 'parsed' && model.readingState === 'parsed' ? 'candidate' : 'unclassified';
      }
      if (classification === 'candidate') {
        candidateId = `${manifest.sha256}:${sheet.sheetIndex}:${row}:${INMETRO_ADAPTER_VERSION}`;
        const candidate = { id: candidateId, subjectId: null, canonicalIdentity: null, modelYear: null,
          publicationStatus: 'pending_review', provenanceStatus: 'incomplete',
          locator: { sha256: manifest.sha256, sheetIndex: sheet.sheetIndex, sheet: sheet.name, row },
          diagnostics: ['original_artifact_link_pending'], fields: Object.fromEntries(layout.columns.map((column) => [column.field,
            fieldFor(column, cells.get(column.column), header, sheet, row, manifest.sha256, layout)])) };
        reserve(candidate, output.candidates.length > 0);
        output.candidates.push(candidate);
      }
      const rowReport = { row, classification, candidateId,
        ...(classification !== 'candidate' ? { cells: [...cells.values()].sort((a, b) => a.column - b.column).map((cell) => ({ ...cell })),
          absentColumns: layout.columns.filter((col) => !cells.has(col.column)).map((col) => col.column) } : {}),
        diagnostics: classification === 'unclassified' ? ['row_requires_review'] : [] };
      reserve(rowReport, report.rows.length > 0);
      report.rows.push(rowReport);
    }
    output.sheets.push(report);
  }
  if (bytes(output) > ceilings.outputBytes) fail('INMETRO_OUTPUT_LIMIT');
  return output;
}
