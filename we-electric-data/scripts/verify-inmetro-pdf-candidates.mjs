import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { adaptInmetroPdf } from '../src/catalogo/extraction/inmetroPdf.js';
import { canonicalJson, descriptorFromManifest, extractionEnvelope, extractionPayload } from '../src/catalogo/extraction/persist.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const cache = path.join(root, '.catalogo-local/pdf-review');
const destination = path.join(root, '.catalogo-local/inmetro-pdf-candidates');
const sha = (value) => createHash('sha256').update(value).digest('hex');
const json = async (filename) => JSON.parse(await readFile(filename, 'utf8'));
const contract = await json(path.join(root, 'docs/catalogo/fixtures/inmetro-pdf-layouts.json'));
const verified = await json(path.join(cache, 'verification.json'));
const outputs = [];

function reverseKeys(value) {
  if (Array.isArray(value)) return value.map(reverseKeys);
  return value !== null && typeof value === 'object' ? Object.fromEntries(Object.keys(value).reverse().map((key) => [key, reverseKeys(value[key])])) : value;
}
function candidateWith(output, pageNumber, itemIndex) {
  return output.candidates.find((candidate) => candidate.locator.pageNumber === pageNumber
    && Object.values(candidate.fields).some((field) => field.evidence.itemIndexes.includes(itemIndex)));
}
function checkSentinels(result, output, layout) {
  const selected = new Map();
  const fixtures = contract.fixtures.filter((fixture) => fixture.layoutId === layout.layoutId);
  for (const fixture of fixtures) {
    const page = result.pages[fixture.page - 1], report = output.pages[fixture.page - 1], expected = fixture.expected;
    for (const item of fixture.items) {
      const actual = page.items[item.itemIndex];
      assert.equal(actual.str, item.str, `${fixture.id} raw text`);
      assert.equal(actual.transform[4], item.x, `${fixture.id} x`);
      assert.equal(actual.transform[5], item.y, `${fixture.id} y`);
    }
    const c = fixture.items.map((item) => candidateWith(output, fixture.page, item.itemIndex)).find(Boolean);
    if (c) selected.set(fixture.id, c);
    if (expected.classification === 'page_header') {
      for (const item of fixture.items) assert.equal(report.items[item.itemIndex].disposition, 'page_header', fixture.id);
      assert.equal(c, undefined, fixture.id);
      continue;
    }
    if (expected.declared !== undefined) {
      assert.ok(output.diagnostics.some((item) => item.code === 'declared_total_mismatch' && item.declared === expected.declared && item.observed === expected.observed), fixture.id);
      assert.equal(output.candidates.length, expected.observed);
      continue;
    }
    if (expected.testProtocolLabel) {
      assert.equal(c, undefined, fixture.id);
      assert.ok(output.candidates.every((candidate) => candidate.modelYear === null));
      assert.ok(output.candidates.every((candidate) => candidate.fields.ethanolCity.context.testProtocolLabel === expected.testProtocolLabel));
      assert.ok(output.candidates.every((candidate) => candidate.fields.ethanolCity.context.cycle === null));
      for (const item of fixture.items) assert.notEqual(report.items[item.itemIndex].disposition, 'candidate_field');
      continue;
    }
    assert.ok(c, `${fixture.id}: vehicle preserved`);
    for (const [key, value] of Object.entries(expected)) {
      if (Object.hasOwn(c.fields, key)) {
        const field = c.fields[key];
        assert.equal(['absent_text', 'empty_text', 'marker_unresolved', 'invalid_value'].includes(value) ? field.readingState : field.value, value, `${fixture.id}:${key}`);
      } else if (key === 'propulsion') assert.equal(c.fields.propulsionLabel.normalizedDeclaredLabel, value, fixture.id);
      else if (['canonicalPropulsion', 'modelYear', 'identityStatus'].includes(key)) assert.equal(c[key], value, fixture.id);
      else if (key === 'route') assert.equal(c.pilotRoute, value, fixture.id);
      else if (key === 'noxUnit') assert.equal(c.fields.nox.context.unit, value, fixture.id);
      else if (key === 'nmhcUnit') assert.equal(c.fields.nmhc.context.unit, value, fixture.id);
      else if (key === 'gasolineOrDieselCityFuel') assert.equal(c.fields.gasolineOrDieselCity.context.fuel, value, fixture.id);
      else if (key === 'rowFuel') assert.equal(c.fields.fuelCode.normalizedDeclaredLabel, value, fixture.id);
      else if (['unit', 'mode', 'fuel', 'cycle'].includes(key)) {
        for (const [fieldKey, field] of Object.entries(c.fields)) if (fieldKey.startsWith('equivalentElectric')) assert.equal(field.context[key], value, `${fixture.id}:${fieldKey}:${key}`);
      } else if (key === 'field') {
        assert.equal(c.fields[value].readingState, expected.state, fixture.id);
        assert.equal(c.fields[value].text, expected.raw, fixture.id);
        assert.equal(c.fields[value].value, expected.value, fixture.id);
      } else if (key === 'unclassifiedItem') assert.equal(report.items[value].disposition, 'unclassified_body', fixture.id);
      else if (key === 'separateFrom') assert.notEqual(c.id, selected.get(value)?.id, fixture.id);
      else if (key === 'doNotMergeAdjacentRows') {
        const owners = new Set(fixture.items.map((item) => candidateWith(output, fixture.page, item.itemIndex)?.id).filter(Boolean));
        assert.equal(owners.size, 2, fixture.id);
      } else if (key === 'footerIsNotCandidate') {
        for (const item of fixture.items.filter((item) => item.itemIndex >= 920)) assert.equal(report.items[item.itemIndex].disposition, 'note_or_footer', fixture.id);
      } else assert.ok(['candidate', 'finalRowIsCandidate', 'doNotCopyPreviousPage', 'noForcedAssignment', 'state', 'raw', 'value'].includes(key), `unchecked assertion ${fixture.id}:${key}`);
    }
  }
  return fixtures.map((fixture) => fixture.id);
}

for (const layout of contract.layouts) {
  const record = verified.records.find((entry) => entry.inputSha256 === layout.sourceSha256);
  assert.ok(record);
  const raw = await readFile(path.join(cache, record.rawFile));
  assert.equal(sha(raw), layout.rawSha256, 'historical raw bytes');
  const result = JSON.parse(raw), metadata = await json(path.join(cache, record.metadataFile));
  const provenance = { sourceSha256: layout.sourceSha256, originalArtifactId: layout.originalArtifactId,
    byteLength: metadata.original.byteLength, rawFile: record.rawFile, imageId: verified.imageId };
  assert.equal(metadata.original.artifactId, provenance.originalArtifactId);
  assert.equal(metadata.original.sha256, provenance.sourceSha256);
  assert.equal(sha(canonicalJson(result)), layout.canonicalResultSha256);
  const input = { result, contract, provenance }, output = adaptInmetroPdf(input);
  assert.equal(output.classification, 'supported_layout');
  assert.equal(output.candidates.length, layout.observedRows);
  assert.deepEqual(output.pages.map((page) => page.rows.length), layout.expectedRowsPerPage);
  assert.equal(new Set(output.candidates.map((candidate) => candidate.id)).size, output.candidates.length);
  assert.equal(output.reconciliation.items, record.items);
  assert.equal(Object.values(output.reconciliation.dispositions).reduce((sum, count) => sum + count, 0), record.items);
  assert.equal(output.reconciliation.rows, output.reconciliation.candidates + output.reconciliation.unclassifiedRows);
  const candidates = new Map(output.candidates.map((candidate) => [candidate.id, candidate]));
  const unclassified = [];
  for (const page of output.pages) {
    assert.equal(page.items.length, result.pages[page.pageNumber - 1].items.length);
    assert.equal(new Set(page.items.map((item) => item.itemIndex)).size, page.items.length);
    for (const item of page.items) {
      if (item.disposition === 'unclassified_body') unclassified.push({ page: page.pageNumber, itemIndex: item.itemIndex });
      if (item.disposition === 'candidate_field') assert.ok(candidates.get(item.candidateId)?.fields[item.field].evidence.itemIndexes.includes(item.itemIndex));
    }
  }
  assert.deepEqual(unclassified, layout.expectedUnclassifiedBodyItems.map(({ page, itemIndex }) => ({ page, itemIndex })));
  for (const [field, expected] of Object.entries(layout.expectedMissingTextCounts)) assert.equal(output.candidates.filter((candidate) => candidate.fields[field].readingState === 'absent_text').length, expected, field);
  for (const [field, expected] of Object.entries(layout.expectedMultilineRowCounts)) assert.equal(output.candidates.filter((candidate) => candidate.fields[field].text.includes('\n')).length, expected, field);
  for (const [brand, count] of Object.entries(layout.pilotObservedRows)) assert.equal(output.candidates.filter((candidate) => candidate.fields.brandLabel.value === brand).length, count, brand);
  for (const candidate of output.candidates) {
    assert.equal(candidate.modelYear, null);
    assert.equal(candidate.canonicalPropulsion, null);
    assert.equal(candidate.canonicalIdentity, null);
    for (const field of Object.values(candidate.fields)) {
      assert.equal(field.calculationEligible, false);
      assert.equal(field.publicationStatus, 'pending_review');
      const rawPage = result.pages[field.evidence.pageNumber - 1];
      for (const i of field.evidence.itemIndexes) assert.ok(rawPage.items[i]);
      assert.deepEqual(field.header.texts, field.header.itemIndexes.map((i) => rawPage.items[i].str));
      for (const [key, value] of Object.entries(field.context)) {
        if (value === null) assert.equal(field.contextEvidence[key], null);
        else {
          assert.ok(field.contextEvidence[key].length);
          for (const evidence of field.contextEvidence[key]) {
            assert.ok(evidence.itemIndexes.length);
            for (const i of evidence.itemIndexes) assert.ok(result.pages[evidence.pageNumber - 1].items[i]);
          }
        }
      }
    }
  }
  const sentinels = checkSentinels(result, output, layout);
  const outputText = JSON.stringify(output), outputSha256 = sha(outputText);
  assert.equal(sha(JSON.stringify(adaptInmetroPdf(input))), outputSha256, 'deterministic replay');
  assert.equal(sha(JSON.stringify(adaptInmetroPdf({ ...input, result: reverseKeys(result) }))), outputSha256, 'key reordering');
  const payload = extractionPayload({ originalArtifactId: layout.originalArtifactId, inputSha256: layout.sourceSha256,
    extractorDescriptor: descriptorFromManifest(metadata.image), options: {} });
  const bronze = extractionEnvelope(payload, { sha256: metadata.original.sha256, byte_length: metadata.original.byteLength }, result);
  const envelopeResult = JSON.parse(bronze.bytes.toString('utf8')).result;
  assert.equal(sha(JSON.stringify(adaptInmetroPdf({ ...input, result: envelopeResult }))), outputSha256, 'canonical envelope result roundtrip');
  outputs.push({ outputText, metadata: { schemaVersion: 1, contractId: contract.contractId, layoutId: layout.layoutId,
    sourceSha256: layout.sourceSha256, originalArtifactId: layout.originalArtifactId, rawSha256: layout.rawSha256,
    canonicalResultSha256: layout.canonicalResultSha256, outputSha256, outputByteLength: Buffer.byteLength(outputText),
    candidates: output.candidates.length, rowsPerPage: output.pages.map((page) => page.rows.length), reconciliation: output.reconciliation,
    diagnostics: output.diagnostics, sentinels, deterministicReplay: true, recursiveKeyReordering: true, bronzeResultRoundtrip: true,
    bronzeEnvelopeSha256: bronze.sha256,
    rawFile: record.rawFile, outputFile: `${layout.sourceSha256}.candidates.json` } });
}
assert.equal(outputs.reduce((sum, item) => sum + item.metadata.sentinels.length, 0), 17);
await mkdir(destination, { recursive: true });
for (const { outputText, metadata } of outputs) {
  await writeFile(path.join(destination, metadata.outputFile), outputText);
  assert.equal(sha(await readFile(path.join(destination, metadata.outputFile))), metadata.outputSha256);
  await writeFile(path.join(destination, `${metadata.sourceSha256}.metadata.json`), `${JSON.stringify(metadata, null, 2)}\n`);
}
const summary = { schemaVersion: 1, contractId: contract.contractId, source: 'existing_pdf_review_json_only',
  records: outputs.map(({ metadata }) => metadata) };
await writeFile(path.join(destination, 'verification.json'), `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify({ ok: true, candidates: outputs.reduce((sum, item) => sum + item.metadata.candidates, 0),
  items: outputs.reduce((sum, item) => sum + item.metadata.reconciliation.items, 0), sentinels: 17,
  records: outputs.map(({ metadata }) => ({ layoutId: metadata.layoutId, candidates: metadata.candidates,
    outputSha256: metadata.outputSha256, outputByteLength: metadata.outputByteLength, diagnostics: metadata.diagnostics })),
  verification: path.relative(root, path.join(destination, 'verification.json')) }, null, 2));
