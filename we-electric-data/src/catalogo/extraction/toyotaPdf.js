import { canonicalJson, extractionHash } from './persist.js';
import { validatePdfResult } from './pdfSchema.js';
import { manufacturerReference, normalizeManufacturerValue } from './manufacturerPdf.js';

export const TOYOTA_DESCRIPTOR_SHA256 = 'b3f70ee815f5e5da9d0715a12e6878e0ddf782e2719e91ecf8840f0ebf0b2437';
export const TOYOTA_LAYOUT_ID = 'toyota-corolla-cross-my26-12p-v1';
export const TOYOTA_POLICY_VERSION = 'toyota-technical-pdf-v1';
const fail = (code = 'TOYOTA_UNSUPPORTED_LAYOUT') => { throw Object.assign(new Error(code), { code }); };
const same = (a, b) => canonicalJson(a) === canonicalJson(b);

export function validateToyotaContract(contract) {
  if (extractionHash(canonicalJson(contract)) !== TOYOTA_DESCRIPTOR_SHA256) fail('TOYOTA_DESCRIPTOR_NOT_APPROVED');
  return contract;
}

export function toyotaReferences(refs) {
  return refs.map((ref) => {
    const match = /^([1-9][0-9]*)\/(0|[1-9][0-9]*)$/u.exec(ref);
    if (!match) fail('MANUFACTURER_LOCATOR_INVALID');
    return { pageNumber: Number(match[1]), itemIndexes: [Number(match[2])] };
  });
}

export function toyotaFieldContext(row, cell) {
  return { unit: row.unit ?? row.sourceUnit ?? null, fuel: row.fuel ?? null, scenario: null, cycle: null, mode: null,
    qualifiers: { component: row.component ?? null, measurement: null, engineSpeedRpm: cell.engineSpeedRpm ?? null,
      fuelCondition: row.fuelCondition ?? null, protocolLabel: null, transmissionCondition: null,
      capacityCondition: null, documentEdition: 'MY26' } };
}

function normalizedValue(text, row, cell) {
  if (!row.kind || row.kind === 'text') return { value: text, readingState: 'text_preserved' };
  if (row.kind === 'nominal_litre_label') {
    const match = /^(1\.8|2\.0)L(?: |$)/u.exec(text);
    if (!match || match[1] !== cell.expectedValue) fail('MANUFACTURER_NORMALIZATION_INVALID');
    return { value: match[1], readingState: 'parsed' };
  }
  if (text === 'N/A' && row.kind === 'documentary_decimal_or_marker' && cell.expectedValue === 'N/A') {
    return { value: null, readingState: 'text_preserved' };
  }
  const number = '((?:[0-9]+|[1-9][0-9]{0,2}(?:\\.[0-9]{3})+)(?:,[0-9]+)?)';
  const thermal = row.key === 'thermalPower' || row.key === 'thermalTorque';
  const pattern = `^${number}${thermal ? ` ${row.sourceUnit.replace('.', '\\.')} / ([0-9]{1,3}(?:\\.[0-9]{3})*) rpm`
    : row.kind === 'documentary_decimal_or_marker' ? ` ${row.sourceUnit.replace('.', '\\.')}` : ''}$`;
  const value = normalizeManufacturerValue(text, { kind: 'decimal_pt_BR', pattern, capture: 1 });
  const match = new RegExp(pattern, 'u').exec(text);
  if (value !== cell.expectedValue || thermal && match[2].replaceAll('.', '') !== cell.engineSpeedRpm) fail('MANUFACTURER_NORMALIZATION_INVALID');
  return { value, readingState: 'parsed' };
}

export function adaptToyotaPdf({ result, provenance, contract }) {
  validateToyotaContract(contract);
  const source = contract.source;
  if (provenance.sourceSha256 !== source.derivedSha256 || provenance.originalArtifactId !== source.derivedArtifactId
    || provenance.byteLength !== source.derivedBytes) fail();
  validatePdfResult(result, { sha256: source.derivedSha256, byteLength: source.derivedBytes });
  if (extractionHash(canonicalJson(result)) !== source.canonicalResultSha256 || result.pages.length !== 12
    || result.pages.some((page, i) => page.pageNumber !== contract.pageFingerprints[i].pageNumber
      || page.items.length !== contract.pageFingerprints[i].itemCount || !same(page.view, contract.pageFingerprints[i].view)
      || extractionHash(canonicalJson(page)) !== contract.pageFingerprints[i].sha256)) fail();
  const used = new Set();
  const read = (refs) => toyotaReferences(refs).flatMap((ref) => manufacturerReference(result, ref).map((item) => {
    const key = `${ref.pageNumber}/${item.itemIndex}`, pin = contract.items[key];
    if (!pin || pin.text !== item.str || !same(pin.transform, item.transform) || pin.width !== item.width) fail();
    used.add(key); return item.str;
  })).join('\n');
  for (const ref of Object.keys(contract.items)) read([ref]);
  const candidates = contract.blocks.map((block) => {
    const fields = Object.fromEntries([...contract.technicalRows, ...contract.equipmentRows].map((row) => {
      const cell = row.cells.find((entry) => entry.columns.includes(block.column));
      if (!cell) fail();
      const text = read(cell.refs), context = toyotaFieldContext(row, cell);
      const contextEvidence = { documentEdition: toyotaReferences(['9/16']) };
      if (context.unit) contextEvidence.unit = toyotaReferences([...row.header, ...cell.refs]);
      if (row.component) contextEvidence.component = toyotaReferences(row.section);
      if (cell.engineSpeedRpm) contextEvidence.engineSpeedRpm = toyotaReferences(cell.refs);
      if (row.fuelEvidenceKey) {
        contextEvidence.fuel = toyotaReferences(block[row.fuelEvidenceKey]);
        contextEvidence.fuelCondition = toyotaReferences(block[row.fuelEvidenceKey]);
      }
      return [row.key, { key: row.key, text, ...normalizedValue(text, row, cell), sourceUnit: row.sourceUnit ?? null,
        diagnostics: [], header: toyotaReferences(row.header), evidence: toyotaReferences(cell.refs), context,
        contextEvidence, diagnosticEvidence: {}, promotion: row.domain ? 'numeric' : 'defer_only', domain: row.domain ?? null,
        applicability: { column: block.column, columns: [...cell.columns], section: toyotaReferences(row.section),
          columnHeader: toyotaReferences(row.key.startsWith('equipment') ? block.equipmentColumnHeaders.filter((ref) => ref.startsWith(`${row.header[0].split('/')[0]}/`)) : block.anchor),
          span: toyotaReferences(cell.refs), componentLabel: row.componentColumns?.includes(block.column) ? toyotaReferences(row.componentLabelRefs) : [] },
        publicationStatus: 'pending_review' }];
    }));
    return { id: extractionHash(canonicalJson([source.derivedSha256, block.id, contract.contractId])),
      locator: { blockId: block.id, pageNumbers: [...block.pages], anchor: toyotaReferences(block.anchor)[0] }, fields,
      proposedIdentity: structuredClone(block.jointIdentity.attributes), subjectId: null, canonicalIdentity: null,
      modelYear: null, canonicalPropulsion: null, identityStatus: 'pending_review', publicationStatus: 'pending_review', diagnostics: [] };
  });
  const dispositions = {};
  const pages = result.pages.map((page) => ({ pageNumber: page.pageNumber, items: page.items.map((item) => {
    const disposition = used.has(`${page.pageNumber}/${item.itemIndex}`) ? 'descriptor_reference' : !item.str.trim() ? 'whitespace' : 'preserved_document_text';
    dispositions[disposition] = (dispositions[disposition] ?? 0) + 1;
    return { itemIndex: item.itemIndex, disposition };
  }) }));
  const output = { schemaVersion: 1, adapter: structuredClone(contract.adapter), contractId: contract.contractId, layoutId: contract.layoutId,
    policyVersion: contract.policyVersion, classification: 'supported_layout', publicationStatus: 'pending_review', diagnostics: [],
    extraction: { ...provenance, canonicalResultSha256: source.canonicalResultSha256, extractionSha256: source.extractionSha256 },
    documentNotes: structuredClone(contract.documentNotes), candidates, pages,
    reconciliation: { items: result.pages.reduce((n, page) => n + page.items.length, 0), dispositions, candidates: candidates.length } };
  if (Buffer.byteLength(canonicalJson(output)) > 16 * 1024 * 1024) fail('MANUFACTURER_OUTPUT_LIMIT');
  return output;
}
