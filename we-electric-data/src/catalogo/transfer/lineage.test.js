import { it, expect, vi } from 'vitest';
import { inspectAsset, inspectText, sha256 } from './security.js';
import { inspectPreservedAssets, reviewedContacts, validatePreservedExtraction } from './lineage.js';

const approved = vi.hoisted(() => ({ imageId: 'approved-existing-image', buildInputsSha256: 'approved-existing-build' }));
vi.mock('../extraction/persist.js', async original => ({ ...await original(), loadApprovedExtractor: vi.fn(async () => approved) }));
// Tripwires: transfer must never load an original document parser, even when
// checking a PDF with a preserved extraction or a workbook with no extraction.
vi.mock('pdfjs-dist/legacy/build/pdf.mjs', () => { throw new Error('HOST_PDF_PARSER_FORBIDDEN'); });
vi.mock('xlsx', () => { throw new Error('HOST_WORKBOOK_PARSER_FORBIDDEN'); });

const originalId = '11111111-1111-4111-8111-111111111111';
const extractionId = '22222222-2222-4222-8222-222222222222';
const sourceId = '33333333-3333-4333-8333-333333333333';
const contact = 'clientes@sac.toyota.com.br';
const emptyPolicy = { entries: [] };
function fixture(text = 'public technical specification') {
  // Deliberately not a valid PDF: only its preserved extraction is interpreted.
  const originalBytes = Buffer.from('%PDF-opaque-original-for-lineage-unit-test');
  const original = { id: originalId, source_id: sourceId, kind: 'original', parent_id: null,
    media_type: 'application/pdf', sha256: sha256(originalBytes), byte_length: String(originalBytes.length) };
  const result = { schemaVersion: 1, parser: { name: 'pdfjs', version: '6.5.438' },
    input: { sha256: original.sha256, byteLength: originalBytes.length },
    pages: [{ pageNumber: 1, view: [0, 0, 100, 100], rotate: 0, userUnit: 1,
      viewport: { width: 100, height: 100, transform: [1, 0, 0, -1, 0, 100], scale: 1, rotation: 0 },
      items: [{ itemIndex: 0, str: text, dir: 'ltr', transform: [1, 0, 0, 1, 0, 0], width: 1, height: 1, fontName: 'f1', hasEOL: false }] }] };
  const envelope = { contractVersion: 1, originalArtifactId: original.id, inputSha256: original.sha256,
    extractorDescriptor: approved, result };
  const extractedBytes = Buffer.from(JSON.stringify(envelope));
  const extraction = { id: extractionId, source_id: sourceId, kind: 'extraction', parent_id: original.id,
    media_type: 'application/json', sha256: sha256(extractedBytes), byte_length: String(extractedBytes.length) };
  return { original, extraction, envelope, assets: [original, extraction],
    blobs: new Map([[original.sha256, originalBytes], [extraction.sha256, extractedBytes]]) };
}
function policy(original) {
  return { entries: [{ artifactId: original.id, artifactSha256: original.sha256, sourceId: original.source_id, contact,
    decision: 'retain_public_institutional_contact', purpose: 'manufacturer_support_contact',
    reviewedBy: 'fixture-reviewer', decisionReference: 'docs/catalogo/review.md', decisionSha256: 'a'.repeat(64) }] };
}

it('uses preserved PDF extraction JSON without importing or invoking a host parser', async () => {
  const input = fixture();
  await expect(inspectPreservedAssets(input.assets, input.blobs, [], emptyPolicy)).resolves.toEqual([{
    originalArtifactId: originalId, originalSha256: input.original.sha256, extractionArtifactId: extractionId,
    extractionSha256: input.extraction.sha256, sourceId,
  }]);
});
it.each(['application/pdf', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])('requires preserved extraction for %s without parsing the original', async mediaType => {
  const asset = { id: originalId, media_type: mediaType };
  await expect(inspectAsset(Buffer.from('opaque'), mediaType, [], { asset })).rejects.toMatchObject({
    code: 'TRANSFER_DOCUMENT_REVIEW_REQUIRED', diagnostic: { artifactId: originalId, mediaType, patternClass: 'isolated_extraction_missing' },
  });
});
it.each(['parent', 'source', 'input_hash', 'parser_descriptor'])('rejects changed preserved extraction %s', async field => {
  const input = fixture();
  if (field === 'parent') input.extraction.parent_id = extractionId;
  if (field === 'source') input.extraction.source_id = extractionId;
  if (field === 'input_hash') input.envelope.result.input.sha256 = 'b'.repeat(64);
  if (field === 'parser_descriptor') input.envelope.extractorDescriptor = { imageId: 'unexpected-image' };
  await expect(validatePreservedExtraction(input.original, input.extraction, input.envelope)).rejects.toMatchObject({
    code: 'TRANSFER_DOCUMENT_REVIEW_REQUIRED', diagnostic: { patternClass: 'isolated_extraction_lineage_invalid' },
  });
});
it('reports an unreviewed institutional contact by artifact/type/class, never its value', async () => {
  const input = fixture(contact);
  try { await inspectPreservedAssets(input.assets, input.blobs, [], emptyPolicy); throw new Error('expected rejection'); }
  catch (error) {
    expect(error).toMatchObject({ code: 'TRANSFER_DOCUMENT_REVIEW_REQUIRED', diagnostic: {
      artifactId: originalId, mediaType: 'application/pdf', patternClass: 'email_contact',
    } });
    expect(JSON.stringify(error)).not.toContain(contact);
  }
});
it('retains an exact reviewed public institutional contact and preserves all bytes', async () => {
  const input = fixture(contact); const before = [...input.blobs.values()].map(sha256);
  await expect(inspectPreservedAssets(input.assets, input.blobs, [], policy(input.original))).resolves.toHaveLength(1);
  expect([...input.blobs.values()].map(sha256)).toEqual(before);
});
it('does not apply contact decisions to another source, artifact or hash', () => {
  const input = fixture(contact); const review = policy(input.original);
  for (const changed of [{ ...input.original, id: extractionId }, { ...input.original, source_id: extractionId }, { ...input.original, sha256: 'b'.repeat(64) }]) {
    expect(reviewedContacts(changed, review)).toEqual([]);
  }
});
it.each(['123.456.789-09', '{"api_key":"credential"}', '{"customer_email":"' + contact + '"}', 'another.person@toyota.com.br'])('contact review never exempts another sensitive value: %s', value => {
  expect(() => inspectText(`${contact} ${value}`, [], { asset: { id: originalId, media_type: 'application/pdf' }, allowedContacts: [contact] })).toThrow();
});
it('refuses embedded response HTML with no preserved isolated derived extraction', async () => {
  const bytes = Buffer.from(JSON.stringify({ success: true, data: { rawHtml: '<html>official catalogue</html>' } }));
  const asset = { id: originalId, source_id: sourceId, parent_id: null, kind: 'response', media_type: 'application/json', sha256: sha256(bytes), byte_length: String(bytes.length) };
  await expect(inspectPreservedAssets([asset], new Map([[asset.sha256, bytes]]), [], emptyPolicy)).rejects.toMatchObject({
    code: 'TRANSFER_DOCUMENT_REVIEW_REQUIRED', diagnostic: { artifactId: originalId, patternClass: 'embedded_document_lineage_missing' },
  });
});
