import { createHash } from 'node:crypto';
import xlsx, { version } from 'xlsx';

export const MAX_INPUT_BYTES = 50 * 1024 * 1024;
export const MAX_OUTPUT_BYTES = 16 * 1024 * 1024;
const MAX_CELLS = 1_000_000;
const MAX_SHEETS = 100;

export function workbookError(code) { return Object.assign(new Error(code), { code }); }

// Raw evidence only. Editions, identity, units and provenance are not inferred
// from filenames, worksheet names, display strings or cached formula results.
export function extractWorkbook(bytes) {
  if (version !== '0.20.3') throw workbookError('PARSER_VERSION');
  if (!Buffer.isBuffer(bytes) || bytes.length < 4 || bytes.length > MAX_INPUT_BYTES) {
    throw workbookError('DOCUMENT_SIZE');
  }
  if (bytes.readUInt32LE(0) !== 0x04034b50) throw workbookError('WORKBOOK_FORMAT');
  let workbook;
  try {
    workbook = xlsx.read(bytes, { type: 'buffer', cellFormula: true, cellText: true, cellNF: true,
      cellDates: false, sheetStubs: true });
  } catch { throw workbookError('WORKBOOK_INVALID'); }
  return workbookToRaw(workbook, {
    sha256: createHash('sha256').update(bytes).digest('hex'), byteLength: bytes.length,
  });
}

export function workbookToRaw(workbook, input) {
  if (!Array.isArray(workbook?.SheetNames) || workbook.SheetNames.length > MAX_SHEETS
    || new Set(workbook.SheetNames).size !== workbook.SheetNames.length) throw workbookError('WORKBOOK_LIMIT');
  let count = 0;
  let scanned = 0;
  const sheets = workbook.SheetNames.map((name, sheetIndex) => {
    const sheet = workbook.Sheets[name];
    if (!sheet || typeof name !== 'string') throw workbookError('WORKBOOK_INVALID');
    const declaredRange = sheet['!ref'] ?? null;
    if (declaredRange !== null) {
      if (typeof declaredRange !== 'string' || !/^[A-Z]+[1-9]\d*(?::[A-Z]+[1-9]\d*)?$/.test(declaredRange)) {
        throw workbookError('WORKBOOK_INVALID');
      }
      const range = xlsx.utils.decode_range(declaredRange);
      if (range.e.r < range.s.r || range.e.c < range.s.c
        || range.e.r > 1048575 || range.e.c > 16383) throw workbookError('WORKBOOK_INVALID');
      const area = (range.e.r - range.s.r + 1) * (range.e.c - range.s.c + 1);
      scanned += area;
      if (!Number.isSafeInteger(area) || area < 1 || scanned > MAX_CELLS) throw workbookError('WORKBOOK_LIMIT');
    }
    const cells = [];
    for (const [address, cell] of Object.entries(sheet)) {
      if (address.startsWith('!')) continue;
      if (!/^[A-Z]+[1-9]\d*$/.test(address) || !cell || !['s', 'n', 'b', 'e', 'z'].includes(cell.t)) {
        throw workbookError('WORKBOOK_INVALID');
      }
      if (++count > MAX_CELLS) throw workbookError('WORKBOOK_LIMIT');
      const point = xlsx.utils.decode_cell(address);
      if (point.r > 1048575 || point.c > 16383) throw workbookError('WORKBOOK_LIMIT');
      const value = cell.v ?? null;
      if (value !== null && !['string', 'number', 'boolean'].includes(typeof value)
        || typeof value === 'number' && !Number.isFinite(value)) throw workbookError('WORKBOOK_INVALID');
      const record = { sheetIndex, sheet: name, row: point.r + 1, column: point.c + 1, address, type: cell.t, value };
      if (cell.f !== undefined) {
        if (typeof cell.f !== 'string') throw workbookError('WORKBOOK_INVALID');
        record.formula = cell.f;
      }
      if (cell.w !== undefined) {
        if (typeof cell.w !== 'string') throw workbookError('WORKBOOK_INVALID');
        record.formatted = cell.w;
      }
      if (cell.z !== undefined) {
        if (typeof cell.z !== 'string') throw workbookError('WORKBOOK_INVALID');
        record.numberFormat = cell.z;
      }
      cells.push(record);
    }
    cells.sort((a, b) => a.row - b.row || a.column - b.column);
    const hidden = workbook.Workbook?.Sheets?.[sheetIndex]?.Hidden ?? 0;
    if (![0, 1, 2].includes(hidden)) throw workbookError('WORKBOOK_INVALID');
    const merges = sheet['!merges'] ?? [];
    if (!Array.isArray(merges) || merges.length > MAX_CELLS) throw workbookError('WORKBOOK_LIMIT');
    return { sheetIndex, name, declaredRange, hidden,
      merges: merges.map((range) => xlsx.utils.encode_range(range)), cells };
  });
  const result = { schemaVersion: 1, parser: { name: 'sheetjs', version }, input, sheets };
  if (Buffer.byteLength(JSON.stringify(result)) > MAX_OUTPUT_BYTES) throw workbookError('OUTPUT_LIMIT');
  return result;
}
