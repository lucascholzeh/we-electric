import { canonicalJson, extractionHash } from './persist.js';
import { validatePdfResult } from './pdfSchema.js';
import { manufacturerReference, normalizeManufacturerValue } from './manufacturerPdf.js';

export const FIAT_POLICY_VERSION = 'fiat-manufacturer-documentary-v1';
export const FIAT_CONTRACT_ID = 'fiat-firecrawl-pdf-text-candidates-v1';
export const FIAT_LAYOUT_HASHES = Object.freeze({
  'fiat-pulse-t200-hybrid-2p-v1': 'e4b8fdbcbe8b5ffe6db364580f6ab2fcb3b5ec8a4d2c86a4fa5b97fe52ec1aa9',
  'fiat-fastback-t200-hybrid-2p-v1': '9d0dbd944d6afaa52ac70f92cc8e6d0f7f5d1c4fdf0486be3819cb938eebfc43',
});
export const isFiatLayout = (layoutId) => Object.hasOwn(FIAT_LAYOUT_HASHES, layoutId);
const fail = (code = 'FIAT_UNSUPPORTED_LAYOUT') => { throw Object.assign(new Error(code), { code }); };
const same = (a, b) => canonicalJson(a) === canonicalJson(b);

export function validateFiatContract(contract) {
  if (!isFiatLayout(contract?.layoutId) || extractionHash(canonicalJson(contract)) !== FIAT_LAYOUT_HASHES[contract.layoutId]) fail('FIAT_DESCRIPTOR_NOT_APPROVED');
  return contract;
}

// Only the preserved derived PDF is evidenced. Native manufacturer bytes remain unknown.
export function adaptFiatPdf({ result, provenance, contract }) {
  validateFiatContract(contract);
  const source = contract.source;
  if (!provenance || provenance.derivedSha256 !== source.derivedSha256 || provenance.derivedArtifactId !== source.derivedArtifactId
    || provenance.derivedBytes !== source.derivedBytes
    || ['originalArtifactId', 'sourceSha256', 'byteLength'].some((key) => Object.hasOwn(provenance, key))) fail();
  validatePdfResult(result, { sha256: source.derivedSha256, byteLength: source.derivedBytes });
  if (extractionHash(canonicalJson(result)) !== source.canonicalResultSha256 || result.pages.length !== contract.pageFingerprints.length
    || result.pages.some((page, index) => page.pageNumber !== contract.pageFingerprints[index].pageNumber
      || page.items.length !== contract.pageFingerprints[index].itemCount || !same(page.view, contract.pageFingerprints[index].view)
      || extractionHash(canonicalJson(page)) !== contract.pageFingerprints[index].sha256
      || contract.pageFingerprints[index].anchors.some((anchor) => page.items[anchor.itemIndex]?.str !== anchor.text
        || !same(page.items[anchor.itemIndex].transform, anchor.transform)))) fail();

  // Check every pin, including whitespace that is not referenced by any field.
  let pinCount = 0;
  for (const page of result.pages) for (const item of page.items) {
    const pin = contract.items[`${page.pageNumber}/${item.itemIndex}`];
    if (!pin || pin.text !== item.str || !same(pin.transform, item.transform) || pin.width !== item.width) fail();
    pinCount++;
  }
  if (pinCount !== Object.keys(contract.items).length || pinCount !== contract.totals.items) fail();

  const allUsed = new Set();
  function classify(used) {
    return result.pages.map((page) => ({ pageNumber: page.pageNumber, items: page.items.map((item) => ({
      itemIndex: item.itemIndex, disposition: used.has(`${page.pageNumber}/${item.itemIndex}`) ? 'descriptor_reference'
        : !item.str.trim() ? 'whitespace' : 'unclassified',
    })) }));
  }
  const candidates = contract.blocks.map((block) => {
    const used = new Set();
    const read = (refs) => refs.flatMap((ref) => manufacturerReference(result, ref).map((item) => {
      const key = `${ref.pageNumber}/${item.itemIndex}`; used.add(key); allUsed.add(key); return item.str;
    })).join('\n');
    read([block.anchor]);
    for (const refs of Object.values(block.identityEvidence)) if (refs.length) read(refs);
    const fields = Object.fromEntries(Object.entries(block.fields).map(([key, field]) => {
      const text = read(field.evidence), headerText = read(field.header);
      if (text !== field.expectedText || headerText !== field.expectedHeaderText || field.promotion !== 'defer_only' || field.domain !== null) fail();
      const value = normalizeManufacturerValue(text, field.normalization);
      if (value !== field.normalization.expectedValue) fail('MANUFACTURER_NORMALIZATION_INVALID');
      for (const refs of [...Object.values(field.contextEvidence), ...Object.values(field.diagnosticEvidence)]) read(refs);
      return [key, { key, text, value, readingState: ['text', 'text_capture'].includes(field.normalization.kind) ? 'text_preserved' : 'parsed',
        diagnostics: [...field.diagnostics], header: structuredClone(field.header), evidence: structuredClone(field.evidence),
        context: { unit: field.unit, fuel: field.qualifiers.fuel ?? null, scenario: field.qualifiers.scenario ?? null,
          cycle: field.qualifiers.cycle ?? null, mode: field.qualifiers.mode ?? null, qualifiers: structuredClone(field.qualifiers) },
        contextEvidence: structuredClone(field.contextEvidence), diagnosticEvidence: structuredClone(field.diagnosticEvidence),
        promotion: 'defer_only', domain: null, publicationStatus: 'pending_review' }];
    }));
    if (Object.keys(fields).length !== contract.limits.fieldsPerCandidate
      || classify(used).some((page) => page.items.some((item) => item.disposition === 'unclassified'))) fail('FIAT_UNCLASSIFIED_ITEMS');
    return { id: extractionHash(canonicalJson([source.derivedSha256, block.id, contract.contractId])),
      locator: { blockId: block.id, pageNumbers: [...block.pages], anchor: structuredClone(block.anchor) }, fields,
      identityEvidence: structuredClone(block.identityEvidence), subjectId: null, canonicalIdentity: null, modelYear: null, canonicalPropulsion: null,
      identityStatus: 'pending_review', publicationStatus: 'pending_review', diagnostics: [...block.diagnostics] };
  });
  const pages = classify(allUsed), dispositions = {};
  for (const item of pages.flatMap((page) => page.items)) dispositions[item.disposition] = (dispositions[item.disposition] ?? 0) + 1;
  const output = { schemaVersion: 1, adapter: structuredClone(contract.adapter), contractId: contract.contractId, layoutId: contract.layoutId,
    policyVersion: contract.policyVersion, classification: 'supported_layout', publicationStatus: 'pending_review', diagnostics: [],
    extraction: structuredClone(source), candidates, pages,
    reconciliation: { items: pinCount, dispositions, candidates: candidates.length } };
  if (candidates.length !== contract.limits.candidates || Buffer.byteLength(canonicalJson(output)) > contract.limits.outputBytes) fail('MANUFACTURER_OUTPUT_LIMIT');
  return output;
}
