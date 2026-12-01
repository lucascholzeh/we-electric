import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { adaptInmetroPdf } from '../../src/catalogo/extraction/inmetroPdf.js';
import { canonicalJson, extractionEnvelope, extractionPath, extractionPayload, loadApprovedExtractor } from '../../src/catalogo/extraction/persist.js';
import { candidateHash, candidateIdentity } from '../../src/catalogo/candidates/contract.js';

// Explicit synthetic host configuration for disposable tests. Product CLI cannot
// receive descriptors, artifact paths, or this fixture through a proposal.
export async function silverFixture({ layoutId = 'inmetro-pdf-2013-23-v1', numericValues = {} } = {}) {
  const contract = JSON.parse(await readFile(new URL('../../../docs/catalogo/fixtures/inmetro-pdf-layouts.json', import.meta.url), 'utf8'));
  const layout = contract.layouts.find((v) => v.layoutId === layoutId);
  contract.layouts = [layout];
  const originalBytes = Buffer.from('%PDF synthetic fixture, never parsed');
  const original = { id: randomUUID(), source_id: randomUUID(), kind: 'original', parent_id: null,
    sha256: candidateHash(originalBytes), byte_length: originalBytes.length, media_type: 'application/pdf',
    storage_bucket: 'catalogo-artifacts', storage_path: `fixtures/${randomUUID()}.pdf`, edition: layout.edition.value,
    usage_terms: 'Synthetic test only', provenance_status: 'documented', source_url: null, document_date: null, published_at: null };
  layout.sourceSha256 = original.sha256; layout.originalArtifactId = original.id;
  layout.bodyYBaselineRanges = [[100, 400]]; layout.headerFragmentOverrides = [];
  delete layout.headerItemIndexRangeInclusiveEveryPage; delete layout.firstPageMetadataItemIndexRangeInclusive;
  delete layout.lastPageFooterItems; delete layout.paginationPattern;
  const page = { pageNumber: 1, view: [...layout.pageView], rotate: 0, userUnit: 1,
    viewport: { width: layout.pageView[2], height: layout.pageView[3], transform: [1, 0, 0, -1, 0, layout.pageView[3]], scale: 1, rotation: 0 }, items: [] };
  const add = (field, str, y) => {
    const col = layout.columns.find((c) => c.field === field);
    const item = { itemIndex: page.items.length, str, dir: 'ltr', transform: [1, 0, 0, 1, col.x[0] + 1, y],
      width: 1, height: 1, fontName: 'fixture', hasEOL: false };
    page.items.push(item); return item.itemIndex;
  };
  const values = { brandLabel: 'SYNTHETIC', modelLabel: 'Fixture', versionLabel: 'Distinct Version',
    engineLabel: 'Engine 1.0', transmissionLabel: 'Manual 5', fuelCode: 'F',
    ethanolCity: '10,25', ethanolHighway: '12,75', gasolineCity: '14,25', gasolineHighway: '16,75', ...numericValues };
  for (const key of Object.keys(values)) if (!layout.columns.some((c) => c.field === key)) delete values[key];
  for (const [field, value] of Object.entries(values)) add(field, value, 300);
  for (const col of layout.columns) { col.headerItems = col.headerText.map((text) => add(col.field, text, 500)); col.headerItemsByPage = [col.headerItems]; }
  layout.edition = { value: original.edition, page: 1, itemIndexes: [add('brandLabel', original.edition, 50)] };
  layout.notes = original.edition === '2013' ? [{ page: 1, itemIndexes: [add('brandLabel', 'NBR7024', 40)], testProtocolLabel: 'NBR7024' }] : [];
  layout.declaredTotal = { value: 1, page: 1, itemIndexes: [add('brandLabel', '1', 30)] };
  const result = { schemaVersion: 1, parser: { name: 'pdfjs', version: '6.5.438' }, input: { sha256: original.sha256, byteLength: originalBytes.length }, pages: [page] };
  layout.canonicalResultSha256 = candidateHash(canonicalJson(result)); layout.rawSha256 = candidateHash(JSON.stringify(result));
  const descriptor = { name: 'inmetro-pdf-candidates', version: '1', contract }, extractorDescriptor = await loadApprovedExtractor();
  const payload = extractionPayload({ originalArtifactId: original.id, inputSha256: original.sha256, extractorDescriptor });
  const envelope = extractionEnvelope(payload, original, result);
  const extraction = { ...original, id: randomUUID(), kind: 'extraction', parent_id: original.id, media_type: 'application/json',
    sha256: envelope.sha256, byte_length: envelope.bytes.length, storage_path: extractionPath(payload) };
  const output = adaptInmetroPdf({ result, contract, layout, provenance: { originalArtifactId: original.id, sourceSha256: original.sha256, byteLength: originalBytes.length } });
  const identity = candidateIdentity({ extraction, result, descriptor, layout });
  const source = { id: original.source_id, source_key: `fixture-${randomUUID()}`, retention_allowed: true, terms: original.usage_terms };
  const candidate = { id: randomUUID(), batch_id: randomUUID(), ordinal: 0, payload: output.candidates[0], candidate_sha256: candidateHash(canonicalJson(output.candidates[0])) };
  const batch = { id: candidate.batch_id, extraction_artifact_id: extraction.id, batch_key: candidateHash(canonicalJson(identity)), identity,
    output_sha256: candidateHash(canonicalJson(output)) };
  const objects = new Map([[original.storage_path, originalBytes], [extraction.storage_path, envelope.bytes]]);
  return { original, extraction, source, descriptor, extractorDescriptor, output, result, layout, identity, candidate, batch, objects };
}
