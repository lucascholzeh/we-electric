// Isolated host fixture. These descriptors are never entries in the production catalog.
import { randomUUID } from 'node:crypto';
import { canonicalJson, extractionHash as hashBytes } from '../../src/catalogo/extraction/persist.js';
const hash = (value) => hashBytes(canonicalJson(value));
export const fixtureExtractionId = '17171717-1717-4171-8171-171717171717';
const originalId = '18181818-1818-4181-8181-181818181818', sourceId = '19191919-1919-4191-8191-191919191919';
const result = { pages: [{ pageNumber: 1, items: [{ itemIndex: 0, str: 'Model ALPHA / model BETA' }] }] };
const originalBytes = Buffer.from('Isolated documentary bytes'), extractionBytes = Buffer.from(canonicalJson(result));
const source = { kind: 'manufacturer', sourceKey: 'fixture_manufacturer', sourceId, url: 'https://fixture.invalid/sheet.pdf',
  originalArtifactId: originalId, originalSha256: hashBytes(originalBytes), originalByteLength: originalBytes.length,
  extractionArtifactId: fixtureExtractionId, extractionSha256: hashBytes(extractionBytes), extractionByteLength: extractionBytes.length,
  extractorDescriptor: { name: 'fixture-extractor', version: '1' }, extractorDescriptorSha256: hash({ name: 'fixture-extractor', version: '1' }),
  canonicalResultSha256: hash(result) };
export const fixtureDescriptors = ['1', '2'].map((version) => ({ name: 'fixture-documentary', version,
  contract: { adapter: { name: 'fixture-documentary', version }, source, layoutId: 'fixture-documentary-map',
    policyVersion: 'manufacturer-documentary-v1', selectedModel: version === '1' ? 'ALPHA' : 'BETA' } }));
export function adaptFixtureDocumentary({ result: input, contract }) {
  if (hash(input) !== source.canonicalResultSha256) throw new Error('FIXTURE_INTEGRITY');
  const ref = { pageNumber: 1, itemIndexes: [0] }, model = contract.selectedModel;
  return { policyVersion: contract.policyVersion, layoutId: contract.layoutId, adapter: contract.adapter,
    candidates: [{ id: hash([model, source.originalSha256]), locator: { blockId: 'fixture-block', anchor: ref },
      identityEvidence: {}, diagnostics: [], fields: { modelLabel: { text: result.pages[0].items[0].str, value: model,
        readingState: 'text_preserved', header: [ref], evidence: [ref], contextEvidence: {}, diagnosticEvidence: {},
        diagnostics: [], promotion: 'defer_only', domain: null } } }] };
}
export function documentaryVersionFixture() {
  const acquireRun = randomUUID(), extractRun = randomUUID();
  return { result: structuredClone(result), originalBytes, extractionBytes, extractorDescriptor: source.extractorDescriptor,
    extractionArtifactId: fixtureExtractionId, original: { id: originalId, kind: 'original', sha256: source.originalSha256,
      byte_length: originalBytes.length, run_id: acquireRun },
    extraction: { id: fixtureExtractionId, kind: 'extraction', parent_id: originalId, sha256: source.extractionSha256,
      byte_length: extractionBytes.length, run_id: extractRun },
    source: { id: sourceId, kind: 'manufacturer', source_key: source.sourceKey }, revoked: false };
}
