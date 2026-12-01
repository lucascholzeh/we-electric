import { canonicalJson, extractionHash } from './persist.js';
import { validatePdfResult } from './pdfSchema.js';
import { manufacturerReference, normalizeManufacturerValue } from './manufacturerPdf.js';

export const BYD_POLICY_VERSION = 'byd-manufacturer-documentary-v1';
export const BYD_CONTRACT_ID = 'byd-manufacturer-pdf-text-candidates-v1';
export const BYD_LAYOUT_HASHES = Object.freeze({
  'byd-dolphin-review20260709-6p-v1': '19c4b135b271d079f13a66e0ee766df607ce5c3947ac2a459e93fb66b78080bd',
  'byd-king-review20260709-6p-v1': '90e03bcb043489087f1fc3ece1857cdc7e76e55e18b0eba9ff5d539f21443053',
});
export const isBydLayout = (layoutId) => Object.hasOwn(BYD_LAYOUT_HASHES, layoutId);
const fail = (code = 'BYD_UNSUPPORTED_LAYOUT') => { throw Object.assign(new Error(code), { code }); };
const same = (a, b) => canonicalJson(a) === canonicalJson(b);

export function validateBydContract(contract) {
  if (!isBydLayout(contract?.layoutId) || extractionHash(canonicalJson(contract)) !== BYD_LAYOUT_HASHES[contract.layoutId]) fail('BYD_DESCRIPTOR_NOT_APPROVED');
  return contract;
}

export function adaptBydPdf({ result, provenance, contract }) {
  validateBydContract(contract);
  const source = contract.source;
  if (provenance.sourceSha256 !== source.originalSha256 || provenance.originalArtifactId !== source.originalArtifactId
    || provenance.byteLength !== source.originalByteLength) fail();
  validatePdfResult(result, { sha256: source.originalSha256, byteLength: source.originalByteLength });
  if (extractionHash(canonicalJson(result)) !== source.canonicalResultSha256 || result.pages.length !== contract.pageFingerprints.length
    || result.pages.some((page, index) => page.pageNumber !== contract.pageFingerprints[index].pageNumber
      || page.items.length !== contract.pageFingerprints[index].itemCount || !same(page.view, contract.pageFingerprints[index].view)
      || extractionHash(canonicalJson(page)) !== contract.pageFingerprints[index].sha256
      || contract.pageFingerprints[index].anchors.some((anchor) => page.items[anchor.itemIndex]?.str !== anchor.text
        || !same(page.items[anchor.itemIndex].transform, anchor.transform)))) fail();
  const allUsed = new Set();
  function classify(used) {
    return result.pages.map((page, index) => ({ pageNumber: page.pageNumber, items: page.items.map((item) => ({
      itemIndex: item.itemIndex, disposition: used.has(`${page.pageNumber}/${item.itemIndex}`) ? 'descriptor_reference'
        : !item.str.trim() ? 'whitespace' : contract.pageFingerprints[index].anchors.some((anchor) => anchor.itemIndex === item.itemIndex)
          ? 'page_furniture' : 'unclassified',
    })) }));
  }
  const candidates = contract.blocks.map((block) => {
    const used = new Set();
    const read = (refs) => refs.flatMap((ref) => manufacturerReference(result, ref).map((item) => {
      const key = `${ref.pageNumber}/${item.itemIndex}`; used.add(key); allUsed.add(key); return item.str;
    })).join('\n');
    read([block.anchor]);
    const fields = Object.fromEntries(Object.entries(block.fields).map(([key, field]) => {
      const text = read(field.evidence), headerText = read(field.header);
      if (text !== field.expectedText || headerText !== field.expectedHeaderText || field.promotion !== 'defer_only' || field.domain !== null) fail();
      const value = normalizeManufacturerValue(text, field.normalization);
      if (value !== field.normalization.expectedValue) fail('MANUFACTURER_NORMALIZATION_INVALID');
      for (const refs of [...Object.values(field.contextEvidence), ...Object.values(field.diagnosticEvidence)]) read(refs);
      return [key, { key, text, value, readingState: ['text', 'text_capture'].includes(field.normalization.kind) ? 'text_preserved' : 'parsed',
        diagnostics: [...field.diagnostics], header: structuredClone(field.header), evidence: structuredClone(field.evidence),
        context: { unit: field.unit, fuel: null, scenario: null, cycle: field.qualifiers.cycle ?? null, mode: null, qualifiers: structuredClone(field.qualifiers) },
        contextEvidence: structuredClone(field.contextEvidence), diagnosticEvidence: structuredClone(field.diagnosticEvidence),
        promotion: 'defer_only', domain: null, publicationStatus: 'pending_review' }];
    }));
    if (classify(used).some((page) => page.items.some((item) => item.disposition === 'unclassified'))) fail('BYD_UNCLASSIFIED_ITEMS');
    return { id: extractionHash(canonicalJson([source.originalSha256, block.id, contract.contractId])),
      locator: { blockId: block.id, pageNumbers: [...block.pages], anchor: structuredClone(block.anchor) }, fields,
      subjectId: null, canonicalIdentity: null, modelYear: null, canonicalPropulsion: null,
      identityStatus: 'pending_review', publicationStatus: 'pending_review', diagnostics: [...block.diagnostics] };
  });
  const pages = classify(allUsed), dispositions = {};
  for (const item of pages.flatMap((page) => page.items)) dispositions[item.disposition] = (dispositions[item.disposition] ?? 0) + 1;
  const output = { schemaVersion: 1, adapter: structuredClone(contract.adapter), contractId: contract.contractId, layoutId: contract.layoutId,
    policyVersion: contract.policyVersion, classification: 'supported_layout', publicationStatus: 'pending_review', diagnostics: [],
    extraction: { ...provenance, canonicalResultSha256: source.canonicalResultSha256, extractionSha256: source.extractionSha256 },
    candidates, pages, reconciliation: { items: result.pages.reduce((total, page) => total + page.items.length, 0), dispositions, candidates: candidates.length } };
  if (Buffer.byteLength(canonicalJson(output)) > contract.limits.outputBytes) fail('MANUFACTURER_OUTPUT_LIMIT');
  return output;
}
