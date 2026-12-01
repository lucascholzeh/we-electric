import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve, dirname, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { adaptInmetroWorkbook } from '../src/catalogo/extraction/inmetro.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const cache = resolve(root, '.catalogo-local/raw-review');
const layout = JSON.parse(await readFile(resolve(root, 'docs/catalogo/fixtures/inmetro-layouts.json'), 'utf8'));
const manifest = JSON.parse(await readFile(resolve(cache, 'manifest.json'), 'utf8'));
const digest = (value) => createHash('sha256').update(value).digest('hex');
const summary = { schemaVersion: 1, verification: 'cached_raw_json_only', sources: [], candidates: 0, sentinels: [] };
assert.equal(manifest.length, layout.sources.length);
assert.equal(new Set(manifest.map((entry) => entry.sha256)).size, manifest.length);
const results = new Map();
for (const source of layout.sources) {
  const entry = manifest.find((item) => item.sha256 === source.sha256);
  assert.ok(entry, `missing expected hash for ${source.filename}`);
  assert.equal(entry.originalFilename, source.filename);
  const rawPath = resolve(cache, entry.rawFile);
  const child = relative(cache, rawPath);
  assert.ok(child && !child.startsWith('..') && !isAbsolute(child) && rawPath.endsWith('.json'));
  const rawBytes = await readFile(rawPath);
  const workbook = JSON.parse(rawBytes.toString('utf8'));
  const output = adaptInmetroWorkbook({ workbook, manifest: entry, layout });
  assert.deepEqual(output.artifact, { sha256: entry.sha256, byteLength: entry.byteLength,
    originalFilename: entry.originalFilename, kind: 'derived', provenanceStatus: 'incomplete',
    parentArtifactId: null, declaredEditionLabel: entry.declaredEditionLabel, modelYear: null });
  assert.equal(output.candidates.length, source.dataRows);
  assert.equal(workbook.sheets.length, 1);
  assert.equal(workbook.sheets[0].sheetIndex, source.sheetIndex);
  assert.equal(workbook.sheets[0].name, source.sheet);
  assert.equal(workbook.sheets[0].cells.length, source.presentCells);
  assert.equal(workbook.sheets[0].cells.filter((cell) => cell.type === 'z' && cell.value === null).length, source.stubCells);
  assert.equal((source.dataRows + 1) * 28 - source.presentCells, source.absentCellsWithinRange);
  assert.equal(output.sheets[0].classification, 'supported_layout');
  assert.equal(output.sheets[0].rows.filter((row) => row.classification === 'candidate').length, source.dataRows);
  assert.equal(output.sheets[0].rows.filter((row) => row.classification === 'initial_header').length, 1);
  assert.equal(output.sheets[0].rows.length, source.dataRows + 1);
  const original = new Map(workbook.sheets[0].cells.map((cell) => [cell.address, cell]));
  const states = {}, diagnostics = {};
  const byRow = new Map();
  for (const candidate of output.candidates) {
    byRow.set(candidate.locator.row, candidate);
    assert.equal(candidate.subjectId, null);
    assert.equal(candidate.canonicalIdentity, null);
    assert.equal(candidate.modelYear, null);
    assert.equal(candidate.publicationStatus, 'pending_review');
    assert.equal(Object.keys(candidate.fields).length, 28);
    for (const column of layout.columns) {
      const field = candidate.fields[column.field];
      const raw = original.get(field.locator.address);
      assert.deepEqual(field.original, raw ? { present: true, ...raw } : { present: false });
      assert.equal(field.locator.sha256, entry.sha256);
      assert.equal(field.locator.sheet, source.sheet);
      assert.equal(field.locator.sheetIndex, source.sheetIndex);
      assert.equal(field.locator.column, column.column);
      assert.equal(field.locator.row, candidate.locator.row);
      assert.deepEqual(field.header.original, original.get(field.header.locator.address));
      assert.equal(field.header.locator.row, 1);
      assert.equal(field.header.locator.sha256, entry.sha256);
      assert.equal(field.calculationEligible, false);
      assert.equal(field.publicationStatus, 'pending_review');
      assert.equal(field.context.fuel, null);
      assert.equal(field.context.cycle, null);
      for (const key of ['unit', 'fuel', 'cycle', 'mode', 'scenario']) {
        const expected = column[key] ?? null;
        assert.equal(field.context[key], expected);
        assert.deepEqual(field.contextEvidence[key], expected === null ? null
          : { locator: field.header.locator, header: column.header });
      }
      states[field.readingState] = (states[field.readingState] ?? 0) + 1;
      for (const code of field.diagnostics) diagnostics[code] = (diagnostics[code] ?? 0) + 1;
    }
  }
  assert.equal(new Set(output.candidates.map((candidate) => candidate.id)).size, source.dataRows);
  const serialized = JSON.stringify(output);
  const outputHash = digest(serialized);
  assert.equal(digest(JSON.stringify(adaptInmetroWorkbook({ workbook, manifest: entry, layout }))), outputHash,
    `adapter output must be stable for ${source.filename}`);
  summary.sources.push({ filename: source.filename, sha256: entry.sha256, rawJsonSha256: digest(rawBytes),
    adapterOutputSha256: outputHash, adapterOutputBytes: Buffer.byteLength(serialized),
    candidateCount: output.candidates.length, states, diagnostics });
  summary.candidates += output.candidates.length;
  // Keep only evidence needed below; no giant candidate output is written to disk.
  results.set(entry.declaredEditionLabel, byRow);
}
assert.equal(summary.candidates, 3799);
function fieldAt(label, address) {
  const [, letters, row] = /^([A-Z]+)([0-9]+)$/.exec(address);
  let column = 0;
  for (const letter of letters) column = column * 26 + letter.charCodeAt(0) - 64;
  const candidate = results.get(label).get(Number(row));
  const field = candidate.fields[layout.columns[column - 1].field];
  summary.sentinels.push({ label, locator: field.locator, original: field.original, header: field.header,
    normalized: field.normalized, normalizedLabel: field.normalizedLabel, readingState: field.readingState,
    context: field.context, contextEvidence: field.contextEvidence, diagnostics: field.diagnostics });
  return field;
}
for (const [address, expected] of [['V2', 48.8], ['W2', 36.8], ['X2', 0.48], ['Y2', 197]]) {
  assert.equal(fieldAt('2023', address).normalized, expected);
}
assert.equal(fieldAt('2023', 'X2').original.type, 'n');
assert.equal(fieldAt('2023', 'V2').context.unit, 'km/le');
assert.equal(fieldAt('2023', 'X2').context.unit, 'MJ/km');
assert.equal(fieldAt('2023', 'Y2').context.mode, 'electric');
assert.equal(fieldAt('2023', 'J4').normalized, 'F');
for (const [address, expected] of [['R4', 9.8], ['S4', 11], ['T4', 14.2], ['U4', 15.5]]) {
  const field = fieldAt('2023', address);
  assert.equal(field.normalized, expected);
  assert.equal(field.context.fuel, null);
  assert.equal(field.context.unit, 'km/l');
}
assert.equal(fieldAt('2023', 'F51').normalizedLabel, 'hybrid_unspecified');
assert.equal(fieldAt('2023', 'X51').normalized, 2.03);
assert.equal(fieldAt('2023', 'X51').context.mode, null);
assert.equal(fieldAt('2023', 'D137').readingState, 'absent_cell');
for (const address of ['D161', 'T7', 'U7']) assert.equal(fieldAt('2024', address).readingState, 'empty_cell');
assert.equal(fieldAt('2024', 'K2').normalized, 0);
assert.equal(fieldAt('2024', 'K43').readingState, 'marker_unresolved');
for (const address of ['V293', 'V730', 'W730', 'P876']) {
  const field = fieldAt('2023', address);
  assert.equal(field.readingState, 'invalid_value');
  assert.equal(field.normalized, null);
}
assert.equal(fieldAt('2025', 'Q538').readingState, 'invalid_value');
assert.equal(fieldAt('2025', 'Q538').original.value, '#VALUE!');
assert.equal(fieldAt('2025', 'Q538').original.type, 's');
for (const [column, expected] of [['B', 'Hyundai'], ['C', 'HB20'], ['D', 'Limited']]) {
  assert.equal(fieldAt('2026', `${column}16`).normalized, expected);
  assert.equal(fieldAt('2026', `${column}17`).normalized, expected);
}
assert.notEqual(results.get('2026').get(16).id, results.get('2026').get(17).id);
assert.equal(fieldAt('2026', 'E16').normalized, '1.0-12V');
assert.equal(fieldAt('2026', 'E17').normalized, '1.0-12V T');
assert.equal(fieldAt('2026', 'G16').normalized, 'M-5');
assert.equal(fieldAt('2026', 'G17').normalized, 'A-6');
for (const address of ['T123', 'U123']) assert.equal(fieldAt('2026', address).readingState, 'absent_cell');
assert.equal(fieldAt('2026', 'F231').normalizedLabel, 'plug_in_unspecified');
assert.equal(fieldAt('2026', 'D231').normalized, 'REEV');
const summaryPath = resolve(root, '.catalogo-local/inmetro-candidates-review.json');
await writeFile(summaryPath, `${JSON.stringify(summary, null, 2)}\n`);
process.stdout.write(`${JSON.stringify({ status: 'PASS', candidates: summary.candidates,
  sources: summary.sources, sentinelChecks: summary.sentinels.length,
  summary: relative(root, summaryPath).replaceAll('\\', '/') }, null, 2)}\n`);
