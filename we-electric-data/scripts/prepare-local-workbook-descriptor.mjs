// Authoring only: pin the already approved historical proof, never run a parser.
import { readFile, writeFile } from 'node:fs/promises';
import { canonicalJson, extractionHash as hash } from '../src/catalogo/extraction/persist.js';
import { adaptInmetroWorkbook } from '../src/catalogo/extraction/inmetro.js';
const base = new URL('../../', import.meta.url);
const manifests = JSON.parse(await readFile(new URL('.catalogo-local/raw-review/manifest.json', base)));
const proof = JSON.parse(await readFile(new URL('.catalogo-local/inmetro-candidates-review.json', base)));
const layoutBytes = await readFile(new URL('docs/catalogo/fixtures/inmetro-layouts.json', base));
const layout = JSON.parse(layoutBytes);
const entries = [];
for (const manifest of manifests) {
  const approved = proof.sources.find((v) => v.sha256 === manifest.sha256);
  const raw = await readFile(new URL(`.catalogo-local/raw-review/${manifest.rawFile}`, base));
  const input = await readFile(new URL(`we-electric-data/inmetro/${manifest.originalFilename}`, base));
  if (hash(raw) !== approved.rawJsonSha256 || hash(input) !== manifest.sha256 || input.length !== manifest.byteLength) throw new Error('Historical integrity');
  const workbook = JSON.parse(raw), output = adaptInmetroWorkbook({ workbook, manifest, layout });
  if (hash(JSON.stringify(output)) !== approved.adapterOutputSha256 || Buffer.byteLength(JSON.stringify(output)) !== approved.adapterOutputBytes
    || output.candidates.length !== approved.candidateCount) throw new Error('Historical output integrity');
  entries.push({ manifest, rawJsonSha256: approved.rawJsonSha256, rawJsonBytes: raw.length,
    canonicalResultSha256: hash(canonicalJson(workbook)), adapterOutputSha256: approved.adapterOutputSha256,
    adapterOutputBytes: approved.adapterOutputBytes, canonicalOutputSha256: hash(canonicalJson(output)), candidateCount: approved.candidateCount });
}
const descriptor = { schemaVersion: 1, id: 'inmetro-local-workbooks-v1', parser: { name: 'sheetjs', version: '0.20.3',
  imageId: manifests[0].imageId }, layoutFileSha256: hash(layoutBytes), layout, entries };
await writeFile(new URL('docs/catalogo/fixtures/inmetro-local-workbooks.json', base), `${JSON.stringify(descriptor, null, 2)}\n`);
process.stdout.write(`${hash(canonicalJson(descriptor))}\n`);
