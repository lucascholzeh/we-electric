import { createHash } from 'node:crypto';
import { canonicalJson } from './persist.js';
import { validatePdfResult } from './pdfSchema.js';

export const INMETRO_PDF_VERSION = '1';
export const INMETRO_PDF_LIMITS = Object.freeze({ rawBytes: 16 * 1024 * 1024, pages: 500,
  items: 1_000_000, candidates: 100_000, outputBytes: 128 * 1024 * 1024 });
const EPSILON = 0.02;
const SHA = /^[a-f0-9]{64}$/;
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const hash = (value) => createHash('sha256').update(value).digest('hex');
const size = (value) => Buffer.byteLength(JSON.stringify(value));
const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const fail = (code) => { throw Object.assign(new Error(code), { code }); };
const label = (value) => value.normalize('NFC').trim().replace(/\s+/gu, ' ');
const reference = (pageNumber, itemIndexes) => ({ pageNumber, itemIndexes });
const own = (mapping, key) => mapping && Object.hasOwn(mapping, key) ? mapping[key] : null;

function ceilingsFor(limits) {
  if (!object(limits) || Object.keys(limits).some((key) => !Object.hasOwn(INMETRO_PDF_LIMITS, key)
    || !Number.isSafeInteger(limits[key]) || limits[key] < 1 || limits[key] > INMETRO_PDF_LIMITS[key])) fail('INMETRO_PDF_LIMIT_CONFIGURATION');
  return { ...INMETRO_PDF_LIMITS, ...limits };
}

function validateDescriptor(contract, layout) {
  if (!object(contract) || contract.contractId !== 'inmetro-pdf-text-candidates-v1' || contract.schemaVersion !== 1
    || !Array.isArray(contract.layouts)) fail('INMETRO_PDF_CONTRACT');
  if (!layout) return;
  const count = { 'inmetro-pdf-2026-33-v1': 33, 'inmetro-pdf-2013-23-v1': 23 }[layout.layoutId];
  if (!count || !SHA.test(layout.sourceSha256) || !SHA.test(layout.rawSha256) || !SHA.test(layout.canonicalResultSha256)
    || !UUID.test(layout.originalArtifactId) || !Array.isArray(layout.columns) || layout.columns.length !== count
    || new Set(layout.columns.map((col) => col.field)).size !== count
    || !layout.columns.every((col) => typeof col.field === 'string' && ['number', 'text', 'declared_code', 'declared_label'].includes(col.kind)
      && Array.isArray(col.x) && col.x.length === 2 && col.x.every(Number.isFinite) && col.x[0] < col.x[1]
      && Array.isArray(col.headerItems) && Array.isArray(col.headerText) && col.headerItems.length === col.headerText.length)
    || !Array.isArray(layout.bodyYBaselineRanges) || !layout.bodyYBaselineRanges.every((range) => Array.isArray(range)
      && range.length === 2 && range.every(Number.isFinite) && range[0] <= range[1])
    || !Array.isArray(layout.multilineFields) || !object(layout.rowTolerancePoints)
    || !['text', 'singleValue'].every((key) => Number.isFinite(layout.rowTolerancePoints[key]) && layout.rowTolerancePoints[key] >= 0)) fail('INMETRO_PDF_LAYOUT_DESCRIPTOR');
  for (let a = 0; a < count; a++) for (let b = a + 1; b < count; b++) {
    if (Math.max(layout.columns[a].x[0], layout.columns[b].x[0]) < Math.min(layout.columns[a].x[1], layout.columns[b].x[1])) fail('INMETRO_PDF_LAYOUT_DESCRIPTOR');
  }
}

function headerFor(page, column, layout) {
  const indexes = column.headerItemsByPage?.[page.pageNumber - 1] ?? column.headerItems;
  let expected = column.headerItems.map((itemIndex, index) => ({ itemIndex, str: column.headerText[index] }));
  for (const override of layout.headerFragmentOverrides ?? []) {
    if (override.page !== page.pageNumber || !override.referenceItems.every((i) => column.headerItems.includes(i))) continue;
    const first = expected.findIndex((item) => item.itemIndex === override.referenceItems[0]);
    expected.splice(first, override.referenceItems.length, ...override.actualItems.map((itemIndex) => ({ itemIndex, str: override.str })));
  }
  if (!Array.isArray(indexes) || indexes.length !== expected.length || indexes.some((i, j) => page.items[i]?.str !== expected[j].str)) return null;
  return { ...reference(page.pageNumber, [...indexes]), texts: indexes.map((i) => page.items[i].str) };
}

function columnFor(item, columns) {
  const x = item.transform[4], center = x + item.width / 2;
  const matches = columns.filter((col) => center >= col.x[0] && center < col.x[1]
    && x >= col.x[0] - 0.1 && x + item.width <= col.x[1] + 0.1);
  return matches.length === 1 ? matches[0] : null;
}
function nearestRow(item, rows, tolerance) {
  const ranked = rows.map((row) => ({ row, distance: Math.abs(row.y - item.transform[5]) }))
    .sort((a, b) => a.distance - b.distance || a.row.anchor.itemIndex - b.row.anchor.itemIndex);
  if (!ranked.length || ranked[0].distance > tolerance + Number.EPSILON * 32
    || ranked[1] && ranked[1].distance - ranked[0].distance <= EPSILON) return null;
  return ranked[0].row;
}
function read(items, column, contract) {
  const sorted = [...items].sort((a, b) => b.transform[5] - a.transform[5] || a.transform[4] - b.transform[4] || a.itemIndex - b.itemIndex);
  const values = sorted.filter((item) => item.str.trim());
  let text = '';
  for (let i = 0; i < values.length; i++) text += `${i ? Math.abs(values[i - 1].transform[5] - values[i].transform[5]) <= EPSILON ? ' ' : '\n' : ''}${values[i].str}`;
  const result = { text, normalizedLabel: values.length ? label(text) : null, value: null, normalizedDeclaredLabel: null,
    readingState: !items.length ? 'absent_text' : !values.length ? 'empty_text' : 'parsed', diagnostics: [] };
  if (!values.length) return result;
  if (contract.number.markers.includes(text.trim())) return { ...result, readingState: 'marker_unresolved' };
  if (column.kind === 'number') {
    if (values.length !== 1 || !new RegExp(contract.number.pattern).test(text.trim()) || text.trim().startsWith('-') && /[1-9]/u.test(text)) {
      return { ...result, readingState: 'invalid_value', diagnostics: ['invalid_nonnegative_decimal'] };
    }
    result.value = text.trim().replace(',', '.');
    if (/^[+-]?0+(?:\.0+)?$/u.test(result.value) && (column.unit === 'km/l' || column.unit === 'km/le' || column.field === 'electricRange')) result.diagnostics.push('zero_measurement_requires_review');
  } else result.value = result.normalizedLabel;
  if (column.field === 'propulsionLabel') result.normalizedDeclaredLabel = own(contract.propulsionDeclaredLabels, result.normalizedLabel);
  if (column.field === 'fuelCode') {
    result.normalizedDeclaredLabel = own(column.declaredCodeMap, result.value);
    if (result.value === 'E' && !column.declaredCodeMap) result.diagnostics.push('fuel_E_legend_conflicts_with_electric_rows');
    if (result.value === 'E100') result.diagnostics.push('fuel_code_not_expanded_by_legend');
  }
  return result;
}

function fieldFor(column, items, header, row, page, contract, fuel, layout) {
  const parsed = read(items, column, contract);
  const context = {}, contextEvidence = {};
  for (const key of ['unit', 'fuel', 'cycle', 'mode', 'scenario', 'fuelGroup', 'applicabilityLabel', 'referenceFuelLabel']) {
    context[key] = column[key] ?? null;
    contextEvidence[key] = context[key] === null ? null : [reference(page.pageNumber, header.itemIndexes)];
  }
  if (column.fuelGroup === 'gasoline_or_diesel') {
    const code = read(fuel, { kind: 'declared_code', field: 'fuelCode' }, contract).value;
    context.fuel = own(contract.fuelRules.gasolineOrDieselGroupResolution, code);
    contextEvidence.fuel = context.fuel === null ? null : [reference(page.pageNumber, header.itemIndexes), reference(page.pageNumber, fuel.map((i) => i.itemIndex))];
  }
  const note = layout.notes?.find((item) => item.testProtocolLabel);
  context.testProtocolLabel = column.kind === 'number' && ['km/l'].includes(column.unit) ? note?.testProtocolLabel ?? null : null;
  contextEvidence.testProtocolLabel = context.testProtocolLabel === null ? null : [reference(note.page, note.itemIndexes)];
  return { key: column.field, ...parsed, evidence: reference(page.pageNumber, items.map((item) => item.itemIndex)), header,
    expectedPosition: { pageNumber: page.pageNumber, x: [...column.x], baselineY: row.y }, context, contextEvidence,
    calculationEligible: false, publicationStatus: 'pending_review' };
}

/** Pure adapter. Contract/layout are trusted reviewed configuration, never derived from incoming PDF text. */
export function adaptInmetroPdf({ result, provenance, contract, layout: suppliedLayout, limits = {} } = {}) {
  const ceilings = ceilingsFor(limits);
  validateDescriptor(contract);
  if (!object(provenance) || !SHA.test(provenance.sourceSha256) || !UUID.test(provenance.originalArtifactId)
    || !Number.isSafeInteger(provenance.byteLength) || provenance.byteLength < 1) fail('INMETRO_PDF_PROVENANCE');
  canonicalJson(provenance);
  const serialized = canonicalJson(result);
  if (Buffer.byteLength(serialized) > ceilings.rawBytes) fail('INMETRO_PDF_RAW_LIMIT');
  validatePdfResult(result, { sha256: provenance.sourceSha256, byteLength: provenance.byteLength });
  if (result.pages.length > ceilings.pages) fail('INMETRO_PDF_PAGE_LIMIT');
  const itemCount = result.pages.reduce((sum, page) => sum + page.items.length, 0);
  if (itemCount > ceilings.items) fail('INMETRO_PDF_ITEM_LIMIT');
  const layout = suppliedLayout ?? contract.layouts.find((item) => item.sourceSha256 === provenance.sourceSha256);
  validateDescriptor(contract, layout);
  const canonicalResultSha256 = hash(serialized);
  const output = { schemaVersion: 1, adapter: { name: 'inmetro-pdf-candidates', version: INMETRO_PDF_VERSION },
    contractId: contract.contractId, layoutId: layout?.layoutId ?? null, classification: 'unsupported_layout',
    extraction: { ...JSON.parse(canonicalJson(provenance)), canonicalResultSha256, rawSha256: layout?.rawSha256 ?? null,
      parser: { name: result.parser.name, version: result.parser.version } },
    publicationStatus: 'pending_review', diagnostics: [], candidates: [], pages: [], reconciliation: { items: itemCount, dispositions: {}, rows: 0, candidates: 0, unclassifiedRows: 0 } };
  const supported = layout && layout.sourceSha256 === provenance.sourceSha256 && layout.originalArtifactId === provenance.originalArtifactId
    && canonicalResultSha256 === layout.canonicalResultSha256 && result.pages.length === layout.bodyYBaselineRanges.length
    && result.pages.every((page) => page.rotate === 0 && page.userUnit === 1 && canonicalJson(page.view) === canonicalJson(layout.pageView)
      && page.viewport.rotation === 0 && page.viewport.scale === 1 && page.viewport.width === layout.pageView[2] - layout.pageView[0]
      && page.viewport.height === layout.pageView[3] - layout.pageView[1]
      && canonicalJson(page.viewport.transform) === canonicalJson([1, 0, 0, -1, 0, page.viewport.height])
      && layout.columns.every((col) => headerFor(page, col, layout)));
  if (!supported) output.diagnostics.push('unsupported_layout');
  else output.classification = 'supported_layout';
  let outputBytes = size(output);
  function reserve(value) {
    outputBytes += size(value) + 1;
    if (outputBytes > ceilings.outputBytes) fail('INMETRO_PDF_OUTPUT_LIMIT');
  }
  for (const page of result.pages) {
    const report = { pageNumber: page.pageNumber, rows: [], items: [], fields: {}, diagnostics: [] };
    const headers = supported ? Object.fromEntries(layout.columns.map((col) => [col.field, headerFor(page, col, layout)])) : {};
    const recognized = new Map();
    if (supported) {
      for (const header of Object.values(headers)) for (const i of header.itemIndexes) recognized.set(i, 'page_header');
      if (layout.headerItemIndexRangeInclusiveEveryPage) for (let i = layout.headerItemIndexRangeInclusiveEveryPage[0]; i <= layout.headerItemIndexRangeInclusiveEveryPage[1]; i++) recognized.set(i, 'page_header');
      if (page.pageNumber === 1 && layout.firstPageMetadataItemIndexRangeInclusive) for (let i = layout.firstPageMetadataItemIndexRangeInclusive[0]; i <= layout.firstPageMetadataItemIndexRangeInclusive[1]; i++) recognized.set(i, 'document_metadata');
      for (const key of ['edition', 'internalUpdate', 'declaredTotal']) if (layout[key]?.page === page.pageNumber) for (const i of layout[key].itemIndexes) recognized.set(i, 'document_metadata');
      for (const note of layout.notes ?? []) if (note.page === page.pageNumber) for (const i of note.itemIndexes) recognized.set(i, 'note_or_footer');
      if (page.pageNumber === result.pages.length) for (const i of layout.lastPageFooterItems ?? []) recognized.set(i, 'note_or_footer');
      if (layout.paginationPattern) for (const item of page.items) if (new RegExp(layout.paginationPattern).test(item.str)) recognized.set(item.itemIndex, 'note_or_footer');
    }
    const body = (item) => supported && item.transform[5] >= layout.bodyYBaselineRanges[page.pageNumber - 1][0] - EPSILON
      && item.transform[5] <= layout.bodyYBaselineRanges[page.pageNumber - 1][1] + EPSILON;
    const eligible = page.items.filter((item) => !recognized.has(item.itemIndex) && body(item));
    const rows = supported ? eligible.filter((item) => item.str.trim() && columnFor(item, layout.columns)?.field === layout.rowAnchorField)
      .map((anchor) => ({ anchor, y: anchor.transform[5], fields: new Map(), candidateId: null }))
      .sort((a, b) => b.y - a.y || a.anchor.itemIndex - b.anchor.itemIndex) : [];
    // Model text with no nearby brand establishes an unclassified row, never an invented identity.
    const brandRows = [...rows];
    if (supported) for (const item of eligible) {
      if (item.str.trim() && columnFor(item, layout.columns)?.field === 'modelLabel'
        && !brandRows.some((row) => Math.abs(row.y - item.transform[5]) <= layout.rowTolerancePoints.singleValue + Number.EPSILON * 32)) {
        rows.push({ anchor: item, y: item.transform[5], fields: new Map(), candidateId: null, missingBrand: true });
      }
    }
    rows.sort((a, b) => b.y - a.y || a.anchor.itemIndex - b.anchor.itemIndex);
    const assignments = new Map();
    for (const item of eligible) {
      const col = columnFor(item, layout.columns);
      if (!col) continue;
      const row = nearestRow(item, rows, layout.rowTolerancePoints[layout.multilineFields.includes(col.field) ? 'text' : 'singleValue']);
      if (!row) continue;
      if (!row.fields.has(col.field)) row.fields.set(col.field, []);
      row.fields.get(col.field).push(item);
      assignments.set(item.itemIndex, { row, field: col.field });
    }
    for (const row of rows) {
      const fields = Object.fromEntries(layout.columns.map((col) => [col.field, fieldFor(col, row.fields.get(col.field) ?? [], headers[col.field], row, page, contract, row.fields.get('fuelCode') ?? [], layout)]));
      const candidate = !row.missingBrand && fields.brandLabel.readingState === 'parsed' && fields.modelLabel.readingState === 'parsed';
      const diagnostics = layout.crossCheckAnchorFields.filter((field) => fields[field].readingState !== 'parsed').map((field) => `anchor_requires_review:${field}`);
      if (candidate) {
        if (output.candidates.length >= ceilings.candidates) fail('INMETRO_PDF_CANDIDATE_LIMIT');
        row.candidateId = hash(canonicalJson([provenance.sourceSha256, page.pageNumber, row.anchor.itemIndex, contract.contractId]));
        const value = { id: row.candidateId, locator: { pageNumber: page.pageNumber, brandAnchorItemIndex: row.anchor.itemIndex },
          subjectId: null, canonicalIdentity: null, modelYear: null, canonicalPropulsion: null, identityStatus: 'pending_review',
          publicationStatus: 'pending_review', pilotRoute: Object.entries(contract.pilotRoutingLabels).find(([, labels]) => labels.includes(fields.brandLabel.value))?.[0] ?? null,
          diagnostics, fields };
        reserve(value); output.candidates.push(value);
      }
      report.rows.push({ brandAnchorItemIndex: row.missingBrand ? null : row.anchor.itemIndex,
        ...(row.missingBrand ? { modelAnchorItemIndex: row.anchor.itemIndex } : {}), baselineY: row.y, classification: candidate ? 'candidate' : 'unclassified', candidateId: row.candidateId,
        itemIndexes: [...row.fields.values()].flat().map((item) => item.itemIndex).sort((a, b) => a - b), diagnostics });
      for (const [key, field] of Object.entries(fields)) {
        report.fields[key] ??= { states: {}, multiline: 0, diagnostics: {} };
        const stats = report.fields[key];
        stats.states[field.readingState] = (stats.states[field.readingState] ?? 0) + 1;
        if (field.text.includes('\n')) stats.multiline++;
        for (const code of field.diagnostics) stats.diagnostics[code] = (stats.diagnostics[code] ?? 0) + 1;
      }
    }
    for (const item of page.items) {
      const assigned = assignments.get(item.itemIndex);
      const disposition = !item.str.trim() ? 'whitespace' : recognized.get(item.itemIndex)
        ?? (assigned?.row.candidateId ? 'candidate_field' : body(item) ? 'unclassified_body' : 'unclassified_outside_body');
      report.items.push({ itemIndex: item.itemIndex, disposition,
        ...(disposition === 'candidate_field' ? { candidateId: assigned.row.candidateId, field: assigned.field } : {}) });
      const counts = output.reconciliation.dispositions;
      counts[disposition] = (counts[disposition] ?? 0) + 1;
    }
    output.reconciliation.rows += rows.length;
    output.reconciliation.unclassifiedRows += rows.filter((row) => !row.candidateId).length;
    reserve(report); output.pages.push(report);
  }
  output.reconciliation.candidates = output.candidates.length;
  if (supported && layout.declaredTotal.value !== output.candidates.length) output.diagnostics.push({ code: 'declared_total_mismatch',
    declared: layout.declaredTotal.value, observed: output.candidates.length, evidence: reference(layout.declaredTotal.page, layout.declaredTotal.itemIndexes) });
  if (size(output) > ceilings.outputBytes) fail('INMETRO_PDF_OUTPUT_LIMIT');
  return output;
}
