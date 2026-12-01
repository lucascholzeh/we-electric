import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { adaptInmetroPdf, INMETRO_PDF_LIMITS } from './inmetroPdf.js';
import { canonicalJson } from './persist.js';

const approved = JSON.parse(readFileSync(new URL('../../../../docs/catalogo/fixtures/inmetro-pdf-layouts.json', import.meta.url), 'utf8'));
const digest = (value) => createHash('sha256').update(canonicalJson(value)).digest('hex');
function fixture(rows = [{ y: 300, brandLabel: 'FIAT', modelLabel: 'Uno' }], edition = 0) {
  const contract = structuredClone(approved), layout = contract.layouts[edition];
  layout.bodyYBaselineRanges = [[100, 400]];
  layout.headerFragmentOverrides = [];
  delete layout.headerItemIndexRangeInclusiveEveryPage;
  delete layout.firstPageMetadataItemIndexRangeInclusive;
  delete layout.lastPageFooterItems;
  delete layout.paginationPattern;
  layout.notes = [];
  for (const key of ['edition', 'internalUpdate', 'declaredTotal']) layout[key] = { value: key === 'declaredTotal' ? rows.length : 'document', page: 1, itemIndexes: [] };
  const page = { pageNumber: 1, view: [...layout.pageView], rotate: 0, userUnit: 1,
    viewport: { width: layout.pageView[2], height: layout.pageView[3], transform: [1, 0, 0, -1, 0, layout.pageView[3]], scale: 1, rotation: 0 }, items: [] };
  function add(field, str, y = 300, extra = {}) {
    const col = layout.columns.find((entry) => entry.field === field);
    const item = { itemIndex: page.items.length, str, dir: 'ltr', transform: [1, 0, 0, 1, col.x[0] + 1, y],
      width: 1, height: 1, fontName: 'synthetic', hasEOL: false, ...extra };
    page.items.push(item); return item;
  }
  for (const row of rows) for (const [key, value] of Object.entries(row)) if (key !== 'y') add(key, value, row.y);
  // Headers deliberately come after all vehicle items in the array.
  for (const col of layout.columns) {
    const indexes = col.headerText.map((text) => add(col.field, text, 500).itemIndex);
    col.headerItems = indexes;
    col.headerItemsByPage = [indexes];
  }
  const result = { schemaVersion: 1, parser: { name: 'pdfjs', version: '6.5.438' }, input: { sha256: layout.sourceSha256, byteLength: 100 }, pages: [page] };
  const input = { result, contract, layout, provenance: { sourceSha256: layout.sourceSha256, originalArtifactId: layout.originalArtifactId, byteLength: 100 } };
  return { input, layout, page, add, seal: () => { layout.canonicalResultSha256 = digest(result); return input; } };
}
function candidate(rows, edition) { const f = fixture(rows, edition); return adaptInmetroPdf(f.seal()).candidates[0]; }
function reverseKeys(value) {
  if (Array.isArray(value)) return value.map(reverseKeys);
  return value !== null && typeof value === 'object' ? Object.fromEntries(Object.keys(value).reverse().map((key) => [key, reverseKeys(value[key])])) : value;
}

describe('closed PDF candidate adapter', () => {
  it('preserves lexical values, exact headers and immutable evidence while never approving identity or calculation', () => {
    const f = fixture([{ y: 300, brandLabel: 'FIAT', modelLabel: 'Uno', fuelCode: 'F', propulsionLabel: 'Híbrido', equivalentElectricCity: '+0011,00', nox: '0,01' }]);
    const input = f.seal(), before = structuredClone(input), out = adaptInmetroPdf(input), c = out.candidates[0];
    expect(input).toEqual(before);
    expect(adaptInmetroPdf(input)).toEqual(out);
    expect(c).toMatchObject({ subjectId: null, canonicalIdentity: null, canonicalPropulsion: null, modelYear: null, publicationStatus: 'pending_review' });
    expect(c.fields.propulsionLabel.normalizedDeclaredLabel).toBe('hybrid_unspecified');
    expect(c.fields.equivalentElectricCity).toMatchObject({ value: '+0011.00', context: { unit: 'km/le', mode: 'electric', fuel: null, cycle: null }, calculationEligible: false });
    expect(c.fields.nox.context.unit).toBe('g/km');
    for (const field of Object.values(c.fields)) {
      expect(field.publicationStatus).toBe('pending_review');
      expect(field.header.itemIndexes.length).toBeGreaterThan(0);
      for (const [key, value] of Object.entries(field.context)) if (value !== null) expect(field.contextEvidence[key]?.length).toBeGreaterThan(0);
    }
    expect(c.fields.versionLabel).toMatchObject({ readingState: 'absent_text', value: null, evidence: { itemIndexes: [] }, expectedPosition: { baselineY: 300 } });
    expect(out.pages[0].items.filter((item) => item.disposition === 'page_header').length).toBeGreaterThan(0);
  });

  it('accepts recursive key reordering and a canonical bronze envelope result roundtrip', () => {
    const f = fixture(), input = f.seal(), expected = adaptInmetroPdf(input);
    expect(adaptInmetroPdf({ ...input, result: reverseKeys(input.result) })).toEqual(expected);
    expect(JSON.stringify(adaptInmetroPdf({ ...input, result: reverseKeys(input.result) }))).toBe(JSON.stringify(expected));
    const envelope = JSON.parse(canonicalJson({ result: input.result, artifact: { id: input.provenance.originalArtifactId } }));
    expect(adaptInmetroPdf({ ...input, result: envelope.result })).toEqual(expected);
  });
  it('rejects a schema-valid reorder of raw item content through canonical integrity', () => {
    const f = fixture(), input = f.seal();
    [f.page.items[0], f.page.items[1]] = [f.page.items[1], f.page.items[0]];
    f.page.items.forEach((item, index) => { item.itemIndex = index; });
    expect(adaptInmetroPdf(input)).toMatchObject({ classification: 'unsupported_layout', candidates: [] });
  });
  it.each(['value', 'array', 'field'])('rejects integrity mutation: %s', (kind) => {
    const f = fixture(), input = f.seal();
    if (kind === 'value') f.page.items[0].str += ' ';
    if (kind === 'array') [f.page.items[0], f.page.items[1]] = [f.page.items[1], f.page.items[0]];
    if (kind === 'field') delete f.page.items[0].fontName;
    if (kind === 'value') expect(adaptInmetroPdf(input)).toMatchObject({ classification: 'unsupported_layout', candidates: [] });
    else expect(() => adaptInmetroPdf(input)).toThrow('PARSER_INVALID_RESULT');
  });
  it.each(['hash', 'source', 'artifact', 'header', 'rotation', 'userUnit', 'view', 'viewport'])('retains raw references without positional mapping for unsupported %s', (kind) => {
    const f = fixture(), input = f.seal();
    if (kind === 'hash') f.layout.canonicalResultSha256 = '0'.repeat(64);
    if (kind === 'source') { input.provenance.sourceSha256 = '1'.repeat(64); input.result.input.sha256 = input.provenance.sourceSha256; }
    if (kind === 'artifact') input.provenance.originalArtifactId = '11111111-1111-1111-1111-111111111111';
    if (kind === 'header') f.page.items[f.layout.columns[0].headerItems[0]].str = 'unknown column';
    if (kind === 'rotation') { f.page.rotate = 90; f.page.viewport.rotation = 90; }
    if (kind === 'userUnit') f.page.userUnit = 2;
    if (kind === 'view') f.page.view[2] += 1;
    if (kind === 'viewport') f.page.viewport.transform[4] = 1;
    if (!['hash', 'source', 'artifact'].includes(kind)) f.seal();
    const out = adaptInmetroPdf(input);
    expect(out).toMatchObject({ classification: 'unsupported_layout', candidates: [], diagnostics: ['unsupported_layout'] });
    expect(out.pages[0].items).toHaveLength(f.page.items.length);
    expect(out.pages[0].items.some((item) => item.disposition === 'candidate_field')).toBe(false);
  });
  it('does not recognize a source outside the trusted layout allowlist', () => {
    const f = fixture(), input = f.seal(); delete input.layout;
    input.provenance.sourceSha256 = input.result.input.sha256 = '0'.repeat(64);
    expect(adaptInmetroPdf(input).classification).toBe('unsupported_layout');
  });

  it('uses half-open center intervals and a 0.1 ink allowance without nearest-column fallback', () => {
    const f = fixture();
    const atBoundary = f.add('brandLabel', 'edge'); atBoundary.transform[4] = 233; atBoundary.width = 0;
    const crossing = f.add('versionLabel', 'cross'); crossing.transform[4] = 266.8; crossing.width = 2;
    const gap = f.add('conpetLabel', '-'); gap.transform[4] = 659.14;
    const inkTolerance = f.add('engineLabel', 'fits'); inkTolerance.transform[4] = 298.95; inkTolerance.width = 1;
    const out = adaptInmetroPdf(f.seal()), c = out.candidates[0];
    expect(c.fields.modelLabel.evidence.itemIndexes).toContain(atBoundary.itemIndex);
    for (const item of [crossing, gap]) expect(out.pages[0].items[item.itemIndex].disposition).toBe('unclassified_body');
    expect(c.fields.engineLabel.evidence.itemIndexes).toContain(inkTolerance.itemIndex);
  });
  it('orders multiline fragments by y/x/index, isolates adjacent rows and normalizes labels separately', () => {
    const f = fixture([{ y: 300, brandLabel: 'FIAT', modelLabel: 'Uno' }, { y: 290, brandLabel: 'FIAT', modelLabel: 'Uno' }]);
    f.add('versionLabel', ' third ', 298.8); f.add('versionLabel', 'é', 301.32); f.add('versionLabel', 'first', 301.32);
    f.add('versionLabel', 'next', 290);
    const out = adaptInmetroPdf(f.seal());
    expect(out.candidates).toHaveLength(2);
    expect(out.candidates[0].fields.versionLabel).toMatchObject({ text: 'é first\n third ', normalizedLabel: 'é first third' });
    expect(out.candidates[1].fields.versionLabel.value).toBe('next');
    expect(out.candidates[0].id).not.toBe(out.candidates[1].id);
  });
  it('does not assign a field with tied nearest baselines, including ties within epsilon', () => {
    const f = fixture([{ y: 300, brandLabel: 'FIAT', modelLabel: 'One' }, { y: 299.2, brandLabel: 'FIAT', modelLabel: 'Two' }]);
    const tie = f.add('energyConsumption', '1,23', 299.6), epsilonTie = f.add('ethanolCity', '2', 299.605);
    const out = adaptInmetroPdf(f.seal());
    expect(out.candidates).toHaveLength(2);
    for (const item of [tie, epsilonTie]) expect(out.pages[0].items[item.itemIndex].disposition).toBe('unclassified_body');
  });
  it('uses the body epsilon and preserves rows with missing identity as unclassified', () => {
    const f = fixture([{ y: 400.01, brandLabel: 'FIAT', modelLabel: 'edge' }, { y: 280, brandLabel: 'FIAT' }, { y: 260, modelLabel: 'orphan' }]);
    const outside = f.add('modelLabel', 'outside', 400.03);
    const out = adaptInmetroPdf(f.seal());
    expect(out.candidates).toHaveLength(1);
    expect(out.reconciliation).toMatchObject({ rows: 3, candidates: 1, unclassifiedRows: 2 });
    expect(out.pages[0].rows.filter((row) => row.classification === 'unclassified')).toHaveLength(2);
    expect(out.pages[0].items[outside.itemIndex].disposition).toBe('unclassified_outside_body');
  });
  it('keeps a page continuation without brand/model unclassified and never carries identity or fuel', () => {
    const f = fixture([{ y: 300, brandLabel: 'FIAT', modelLabel: 'Uno', fuelCode: 'D', gasolineOrDieselCity: '9' }, { y: 280, brandLabel: 'FIAT', modelLabel: 'Duo', gasolineOrDieselCity: '10' }]);
    const next = structuredClone(f.page); next.pageNumber = 2;
    next.items = next.items.filter((item) => item.transform[5] === 500);
    next.items.unshift({ ...structuredClone(f.page.items[0]), str: 'continuation', transform: [1, 0, 0, 1, 270, 300] });
    next.items.forEach((item, i) => { item.itemIndex = i; });
    const firstHeader = f.layout.columns[0].headerItems[0];
    for (const col of f.layout.columns) col.headerItemsByPage.push(col.headerItems.map((i) => i - firstHeader + 1));
    f.layout.bodyYBaselineRanges.push([100, 400]); f.input.result.pages.push(next);
    const out = adaptInmetroPdf(f.seal());
    expect(out.classification).toBe('supported_layout');
    expect(out.candidates).toHaveLength(2);
    expect(out.candidates[0].fields.gasolineOrDieselCity.context.fuel).toBe('diesel');
    expect(out.candidates[1].fields.gasolineOrDieselCity.context.fuel).toBeNull();
    expect(out.pages[1].items[0].disposition).toBe('unclassified_body');
  });
  it('distinguishes absence, empty items, whitespace, markers, zero and labels containing marker characters', () => {
    const f = fixture();
    f.add('versionLabel', '  '); f.add('engineLabel', 'V-8'); f.add('ethanolCity', '0,00'); f.add('energyConsumption', 'ND');
    f.add('electricRange', '\\'); f.add('conpetLabel', '-');
    const out = adaptInmetroPdf(f.seal()), fields = out.candidates[0].fields;
    expect(fields.versionLabel.readingState).toBe('empty_text');
    expect(fields.modelLabel.readingState).toBe('parsed');
    expect(fields.propulsionLabel.readingState).toBe('absent_text');
    expect(fields.engineLabel.value).toBe('V-8');
    expect(fields.ethanolCity).toMatchObject({ readingState: 'parsed', value: '0.00', diagnostics: ['zero_measurement_requires_review'] });
    for (const field of ['energyConsumption', 'electricRange', 'conpetLabel']) expect(fields[field]).toMatchObject({ readingState: 'marker_unresolved', value: null });
    expect(out.pages[0].items[fields.versionLabel.evidence.itemIndexes[0]].disposition).toBe('whitespace');
  });
  it.each(['-1', '-0.01', '#####', '1e2', '1 2', '2 km/l', '1,234.5', '.5', '1.', 'NaN'])('retains invalid numeric token %s without dropping its vehicle', (value) => {
    const c = candidate([{ y: 300, brandLabel: 'FIAT', modelLabel: 'Uno', ethanolCity: value }]);
    expect(c.fields.ethanolCity).toMatchObject({ readingState: 'invalid_value', value: null, text: value });
  });
  it('rejects multiple numeric value items even if their concatenation might look plausible', () => {
    const f = fixture(); f.add('ethanolCity', '11'); f.add('ethanolCity', '0');
    expect(adaptInmetroPdf(f.seal()).candidates[0].fields.ethanolCity.readingState).toBe('invalid_value');
  });
  it('preserves 2013 asterisks and does not infer a cycle or model year from document metadata', () => {
    const c = candidate([{ y: 300, brandLabel: 'FIAT', modelLabel: 'Uno', relativeReductionLabel: '***', fuelCode: 'F', nmhc: '0,025' }], 1);
    expect(c.fields.relativeReductionLabel.value).toBe('***');
    expect(c.fields.fuelCode.normalizedDeclaredLabel).toBe('flex');
    expect(c.fields.nmhc.context).toMatchObject({ unit: 'g/km', cycle: null });
    expect(c.modelYear).toBeNull();
  });
  it.each(['toString', '__proto__', 'constructor'])('keeps unknown declared tokens null even for prototype-looking label %s', (value) => {
    const c = candidate([{ y: 300, brandLabel: 'FIAT', modelLabel: 'Uno', fuelCode: value, propulsionLabel: value, gasolineOrDieselCity: '11' }]);
    expect(c.fields.propulsionLabel.normalizedDeclaredLabel).toBeNull();
    expect(c.fields.fuelCode.normalizedDeclaredLabel).toBeNull();
    expect(c.fields.gasolineOrDieselCity.context.fuel).toBeNull();
    expect(JSON.parse(JSON.stringify(c))).toEqual(c);
  });
  it('reconciles every item exactly once and every row as candidate or unclassified', () => {
    const f = fixture([{ y: 300, brandLabel: 'FIAT', modelLabel: 'Uno' }, { y: 280, brandLabel: 'FIAT' }]);
    f.add('conpetLabel', 'stray', 80);
    const out = adaptInmetroPdf(f.seal());
    expect(new Set(out.pages[0].items.map((item) => item.itemIndex)).size).toBe(f.page.items.length);
    expect(Object.values(out.reconciliation.dispositions).reduce((a, b) => a + b, 0)).toBe(f.page.items.length);
    expect(out.reconciliation.rows).toBe(out.reconciliation.candidates + out.reconciliation.unclassifiedRows);
  });
  it.each(['rawBytes', 'pages', 'items', 'candidates', 'outputBytes'])('fails the entire result at limit %s', (key) => {
    const f = fixture([{ y: 300, brandLabel: 'FIAT', modelLabel: 'Uno' }, { y: 280, brandLabel: 'FIAT', modelLabel: 'Duo' }]);
    const input = f.seal();
    if (key === 'pages') {
      input.result.pages.push({ ...structuredClone(f.page), pageNumber: 2 }); f.layout.bodyYBaselineRanges.push([100, 400]); f.seal();
    }
    input.limits = { [key]: 1 };
    expect(() => adaptInmetroPdf(input)).toThrow(/LIMIT/u);
  });
  it.each([0, -1, 1.5, Infinity, null, INMETRO_PDF_LIMITS.items + 1])('rejects invalid limit configuration %s', (items) => {
    const f = fixture(); expect(() => adaptInmetroPdf({ ...f.seal(), limits: { items } })).toThrow('INMETRO_PDF_LIMIT_CONFIGURATION');
  });
  it('rejects malformed raw/provenance and unreviewed additional columns', () => {
    const f = fixture(), input = f.seal();
    expect(() => adaptInmetroPdf({ ...input, provenance: {} })).toThrow('INMETRO_PDF_PROVENANCE');
    f.layout.columns.push(structuredClone(f.layout.columns[0]));
    expect(() => adaptInmetroPdf(input)).toThrow('INMETRO_PDF_LAYOUT_DESCRIPTOR');
  });
  it.each([new Date(), NaN, () => {}, Object.create({ inherited: true })])('rejects non-JSON provenance extra value %s', (extra) => {
    const f = fixture(), input = f.seal(); input.provenance.extra = extra;
    expect(() => adaptInmetroPdf(input)).toThrow('INVALID_EXTRACTION_JSON');
  });
  it('rejects cyclic provenance', () => {
    const f = fixture(), input = f.seal(); input.provenance.extra = input.provenance;
    expect(() => adaptInmetroPdf(input)).toThrow('INVALID_EXTRACTION_JSON');
  });
});
