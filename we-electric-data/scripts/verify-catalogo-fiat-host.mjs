import assert from 'node:assert/strict';
import { fiatHostFixture } from './fixtures/fiatHost.mjs';
import { prepareDocumentaryManifest } from '../src/catalogo/candidates/documentary.js';

// Offline integration over preserved private B bytes. No SQL, Storage API or parser.
const summaries = [];
for (const name of ['pulse', 'fastback']) {
  const f = await fiatHostFixture(name);
  const repository = { getExtractionLineage: async () => f.sourceChain, getManufacturerPdfLineage: async () => f.sourceChain };
  const storage = { get: async ({ path }) => f.objects.get(path) };
  const input = { extractionArtifactId: f.extraction.id, repository, storage, extractorDescriptor: f.extractorDescriptor };
  const prepared = await prepareDocumentaryManifest(input);
  assert.deepEqual(prepared.output, f.output);
  assert.deepEqual(prepared.identity, f.identity);
  f.grant.revoked_at = new Date().toISOString();
  await assert.rejects(prepareDocumentaryManifest(input), { code: 'FIAT_SOURCE_CHAIN_INVALID' });
  f.grant.revoked_at = null;
  f.objects.set(f.original.storage_path, Buffer.from('corrupt'));
  await assert.rejects(prepareDocumentaryManifest(input), { code: 'FIAT_SOURCE_CHAIN_INVALID' });
  summaries.push({ name, manifest: prepared.manifest, manifestSha256: prepared.manifestSha256 });
}
process.stdout.write(`${JSON.stringify({ passed: true, mode: 'offline_private_bytes_mocked_current_authority', summaries })}\n`);
