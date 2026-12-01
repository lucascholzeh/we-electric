import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { loadApprovedBydAdapter, candidateIdentity, candidateHash, canonicalJson } from '../../src/catalogo/candidates/contract.js';
import { adaptBydPdf } from '../../src/catalogo/extraction/bydPdf.js';

// Offline preserved bytes only; no DB, Storage API, parser or acquisition.
export async function bydFixture(name = 'dolphin', ordinal = 0) {
  if (!['dolphin', 'king'].includes(name)) throw new Error('INVALID_FIXTURE');
  const base = new URL('../../../.catalogo-local/byd-technical-sheets-network-recheck/', import.meta.url);
  const [verification, extractionBytes, originalBytes] = await Promise.all([
    readFile(new URL('verification.json', base), 'utf8').then(JSON.parse),
    readFile(new URL(`${name}-extract-envelope.json`, base)), readFile(new URL(`${name}-original.pdf`, base)),
  ]);
  const envelope = JSON.parse(extractionBytes), result = envelope.result;
  const descriptor = await loadApprovedBydAdapter(envelope.originalArtifactId), layout = descriptor.contract;
  const artifacts = verification.after.artifacts;
  const original = artifacts.find((artifact) => artifact.id === layout.source.originalArtifactId);
  const extraction = artifacts.find((artifact) => artifact.id === layout.source.extractionArtifactId);
  if (!original || !extraction) throw new Error('BYD_FIXTURE_LINEAGE_MISSING');
  const output = adaptBydPdf({ result, contract: layout,
    provenance: { sourceSha256: original.sha256, originalArtifactId: original.id, byteLength: Number(original.byte_length) } });
  const source = { id: original.source_id, kind: 'manufacturer', source_key: 'byd', retention_allowed: true, terms: original.usage_terms };
  const identity = candidateIdentity({ extraction, result, descriptor, layout });
  const batch = { id: randomUUID(), extraction_artifact_id: extraction.id, identity, batch_key: candidateHash(canonicalJson(identity)), output_sha256: candidateHash(canonicalJson(output)) };
  const candidate = { id: randomUUID(), batch_id: batch.id, ordinal, payload: output.candidates[ordinal], candidate_sha256: candidateHash(canonicalJson(output.candidates[ordinal])) };
  return { original, extraction, source, descriptor, extractorDescriptor: envelope.extractorDescriptor, output, result, layout, identity, batch, candidate,
    objects: new Map([[original.storage_path, originalBytes], [extraction.storage_path, extractionBytes]]) };
}
