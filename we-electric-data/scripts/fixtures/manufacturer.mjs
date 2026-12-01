import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { loadApprovedManufacturerAdapter, candidateIdentity, candidateHash, canonicalJson } from '../../src/catalogo/candidates/contract.js';
import { adaptManufacturerPdf } from '../../src/catalogo/extraction/manufacturerPdf.js';

// Preserved approved input, read offline. Synthetic identity is supplied separately
// only by tests in a disposable database; this helper never rewrites the evidence.
export async function manufacturerFixture(ordinal = 0) {
  const base = new URL('../../../.catalogo-local/manufacturer-first-sheet/', import.meta.url);
  const [verification, extractionBytes, originalBytes, descriptor] = await Promise.all([
    readFile(new URL('verification.json', base), 'utf8').then(JSON.parse), readFile(new URL('extract-envelope.json', base)),
    readFile(new URL('original.pdf', base)), loadApprovedManufacturerAdapter(),
  ]);
  const { original, child: extraction } = verification;
  const envelope = JSON.parse(extractionBytes), result = envelope.result, layout = descriptor.contract;
  const output = adaptManufacturerPdf({ result, contract: layout,
    provenance: { sourceSha256: original.sha256, originalArtifactId: original.id, byteLength: Number(original.byte_length) } });
  const source = { id: original.source_id, kind: 'manufacturer', source_key: 'chevrolet', retention_allowed: true, terms: original.usage_terms };
  const identity = candidateIdentity({ extraction, result, descriptor, layout });
  const batch = { id: randomUUID(), extraction_artifact_id: extraction.id, identity, batch_key: candidateHash(canonicalJson(identity)),
    output_sha256: candidateHash(canonicalJson(output)) };
  const candidate = { id: randomUUID(), batch_id: batch.id, ordinal, payload: output.candidates[ordinal], candidate_sha256: candidateHash(canonicalJson(output.candidates[ordinal])) };
  return { original, extraction, source, descriptor, extractorDescriptor: envelope.extractorDescriptor, output, result, layout, identity, batch, candidate,
    objects: new Map([[original.storage_path, originalBytes], [extraction.storage_path, extractionBytes]]) };
}
