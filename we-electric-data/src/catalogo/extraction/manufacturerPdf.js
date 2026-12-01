import { canonicalJson, extractionHash } from './persist.js';
import { validatePdfResult } from './pdfSchema.js';

export const MANUFACTURER_DESCRIPTOR_SHA256 = 'ededb7313f999916ee77f8347c991f7bd7230e5cb4a64457df7c63206160c7e6';
export const MANUFACTURER_POLICY_VERSION = 'manufacturer-technical-pdf-v1';
export const MANUFACTURER_LAYOUT_ID = 'chevrolet-trailblazer-2013-6p-v1';
const fail = (code) => { throw Object.assign(new Error(code), { code }); };
const same = (a, b) => canonicalJson(a) === canonicalJson(b);

export function manufacturerReference(result, ref) {
  const page = result.pages[ref?.pageNumber - 1];
  if (!page || page.pageNumber !== ref.pageNumber || !Array.isArray(ref.itemIndexes) || !ref.itemIndexes.length
    || new Set(ref.itemIndexes).size !== ref.itemIndexes.length || ref.itemIndexes.some((i) => !Number.isSafeInteger(i)
      || i < 0 || page.items[i]?.itemIndex !== i)) fail('MANUFACTURER_LOCATOR_INVALID');
  return ref.itemIndexes.map((i) => page.items[i]);
}

// Lexical precision belongs to the document. No numeric coercion or unit conversion.
export function normalizeManufacturerValue(text, rule) {
  if (rule.kind === 'text') return text;
  if (typeof rule.pattern !== 'string' || !rule.pattern.startsWith('^') || !rule.pattern.endsWith('$')) fail('MANUFACTURER_NORMALIZATION_INVALID');
  const match = new RegExp(rule.pattern, 'u').exec(text);
  if (!match || match[0] !== text || typeof match[rule.capture] !== 'string') fail('MANUFACTURER_NORMALIZATION_INVALID');
  const value = match[rule.capture];
  if (rule.kind === 'text_capture') return value;
  if (rule.kind === 'seconds_infix_s') {
    if (!/^[0-9]+s[0-9]+$/u.test(value)) fail('MANUFACTURER_NORMALIZATION_INVALID');
    return value.replace('s', '.');
  }
  if (rule.kind !== 'decimal_pt_BR' || !/^(?:[0-9]+|[1-9][0-9]{0,2}(?:\.[0-9]{3})+)(?:,[0-9]+)?$/u.test(value)) fail('MANUFACTURER_NORMALIZATION_INVALID');
  return value.replaceAll('.', '').replace(',', '.');
}

export function adaptManufacturerPdf({ result, provenance, contract }) {
  if (extractionHash(canonicalJson(contract)) !== MANUFACTURER_DESCRIPTOR_SHA256) fail('MANUFACTURER_DESCRIPTOR_NOT_APPROVED');
  const source = contract.source;
  if (provenance.sourceSha256 !== source.originalSha256 || provenance.originalArtifactId !== source.originalArtifactId
    || provenance.byteLength !== source.originalByteLength) fail('MANUFACTURER_UNSUPPORTED_LAYOUT');
  validatePdfResult(result, { sha256: source.originalSha256, byteLength: source.originalByteLength });
  if (extractionHash(canonicalJson(result)) !== source.canonicalResultSha256 || result.pages.length !== contract.pageFingerprints.length
    || result.pages.some((page, i) => page.pageNumber !== contract.pageFingerprints[i].pageNumber
      || page.items.length !== contract.pageFingerprints[i].itemCount || !same(page.view, contract.pageFingerprints[i].view)
      || extractionHash(canonicalJson(page)) !== contract.pageFingerprints[i].sha256
      || contract.pageFingerprints[i].anchors.some((a) => page.items[a.itemIndex]?.str !== a.text
        || !same(page.items[a.itemIndex].transform, a.transform)))) fail('MANUFACTURER_UNSUPPORTED_LAYOUT');
  const used = new Set();
  const read = (refs) => refs.flatMap((ref) => manufacturerReference(result, ref).map((item) => {
    used.add(`${ref.pageNumber}/${item.itemIndex}`); return item.str;
  })).join('\n');
  const candidates = contract.blocks.map((block) => {
    read([block.anchor]);
    const fields = Object.fromEntries(Object.entries(block.fields).map(([key, descriptor]) => {
      const text = read(descriptor.evidence), headerText = read(descriptor.header);
      if (text !== descriptor.expectedText || headerText !== descriptor.expectedHeaderText) fail('MANUFACTURER_UNSUPPORTED_LAYOUT');
      const value = normalizeManufacturerValue(text, descriptor.normalization);
      if (value !== descriptor.normalization.expectedValue) fail('MANUFACTURER_NORMALIZATION_INVALID');
      for (const refs of [...Object.values(descriptor.contextEvidence), ...Object.values(descriptor.diagnosticEvidence)]) read(refs);
      return [key, { key, text, value, readingState: ['text', 'text_capture'].includes(descriptor.normalization.kind) ? 'text_preserved' : 'parsed',
        diagnostics: [...descriptor.diagnostics], header: structuredClone(descriptor.header), evidence: structuredClone(descriptor.evidence),
        context: { unit: descriptor.unit, fuel: null, scenario: null, cycle: null, mode: null, qualifiers: structuredClone(descriptor.qualifiers) },
        contextEvidence: structuredClone(descriptor.contextEvidence), diagnosticEvidence: structuredClone(descriptor.diagnosticEvidence),
        promotion: descriptor.promotion, domain: descriptor.domain, publicationStatus: 'pending_review' }];
    }));
    return { id: extractionHash(canonicalJson([source.originalSha256, block.id, contract.contractId])),
      locator: { blockId: block.id, pageNumbers: [...block.pages], anchor: structuredClone(block.anchor) }, fields,
      subjectId: null, canonicalIdentity: null, modelYear: null, canonicalPropulsion: null,
      identityStatus: 'pending_review', publicationStatus: 'pending_review', diagnostics: [...block.diagnostics] };
  });
  const dispositions = {};
  const pages = result.pages.map((page) => ({ pageNumber: page.pageNumber, items: page.items.map((item) => {
    const disposition = used.has(`${page.pageNumber}/${item.itemIndex}`) ? 'descriptor_reference' : !item.str.trim() ? 'whitespace'
      : contract.pageFingerprints[page.pageNumber - 1].anchors.some((a) => a.itemIndex === item.itemIndex) ? 'page_furniture' : 'unclassified';
    dispositions[disposition] = (dispositions[disposition] ?? 0) + 1;
    return { itemIndex: item.itemIndex, disposition };
  }) }));
  const output = { schemaVersion: 1, adapter: structuredClone(contract.adapter), contractId: contract.contractId, layoutId: contract.layoutId,
    policyVersion: contract.policyVersion, classification: 'supported_layout', publicationStatus: 'pending_review', diagnostics: [],
    extraction: { ...provenance, canonicalResultSha256: source.canonicalResultSha256, extractionSha256: source.extractionSha256 },
    candidates, pages, reconciliation: { items: result.pages.reduce((n, p) => n + p.items.length, 0), dispositions, candidates: candidates.length } };
  if (Buffer.byteLength(canonicalJson(output)) > contract.limits.outputBytes) fail('MANUFACTURER_OUTPUT_LIMIT');
  return output;
}
