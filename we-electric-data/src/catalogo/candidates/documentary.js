import { adaptFiatPdf } from '../extraction/fiatPdf.js';
import { adaptVwPdf } from '../extraction/vwPdf.js';
import { loadApprovedExtractor } from '../extraction/persist.js';
import { verifyFiatSource } from './fiatSource.js';
import { verifyNativeSource } from './nativeSource.js';
import { candidateError, candidateHash, candidateIdentity, canonicalJson, loadApprovedDocumentaryAdapter,
  uuidSchema, validateDocumentaryManifest } from './contract.js';
import { validateCandidateLocators } from './persist.js';

const hash = (value) => candidateHash(canonicalJson(value));

// Reproduce before approval, without creating a run, task, batch or review.
export async function prepareDocumentaryManifest({ extractionArtifactId, repository, storage, descriptor, extractorDescriptor, descriptorSelection }) {
  if (!uuidSchema.safeParse(extractionArtifactId).success) throw candidateError('INVALID_CANDIDATE_INPUT');
  const { original: parent } = await repository.getExtractionLineage(extractionArtifactId);
  if (!['original', 'derived'].includes(parent?.kind)) throw candidateError('DOCUMENTARY_SOURCE_CHAIN_INVALID');
  const native = parent.kind === 'original';
  const approved = await loadApprovedDocumentaryAdapter(extractionArtifactId, descriptorSelection);
  if (native !== Object.hasOwn(approved.contract.source, 'originalArtifactId')) throw candidateError(native ? 'VW_UNSUPPORTED_LAYOUT' : 'FIAT_UNSUPPORTED_LAYOUT');
  if (descriptor && canonicalJson(descriptor) !== canonicalJson(approved)) throw candidateError('CANDIDATE_ADAPTER_NOT_APPROVED');
  extractorDescriptor ??= await loadApprovedExtractor();
  const lineageMethod = native ? 'getNativePdfLineage' : 'getManufacturerPdfLineage';
  if (typeof repository[lineageMethod] !== 'function') throw candidateError('DOCUMENTARY_SOURCE_CHAIN_INVALID');
  const sourceChain = await repository[lineageMethod](extractionArtifactId);
  const result = await (native ? verifyNativeSource : verifyFiatSource)({ lineage: sourceChain, storage, contract: approved.contract, extractorDescriptor });
  const { extraction, original, source } = sourceChain, layout = approved.contract;
  const output = (native ? adaptVwPdf : adaptFiatPdf)({ result, contract: layout,
    provenance: native ? { originalArtifactId: original.id, sourceSha256: original.sha256, byteLength: Number(original.byte_length) }
      : { derivedArtifactId: original.id, derivedSha256: original.sha256, derivedBytes: Number(original.byte_length) } });
  validateCandidateLocators(output, result);
  const identity = candidateIdentity({ extraction, result, descriptor: approved, layout }), batchKey = hash(identity);
  const { candidates, ...report } = output;
  const manifest = validateDocumentaryManifest({ version: 1, policyVersion: output.policyVersion, source: structuredClone(layout.source),
    adapter: structuredClone(layout.adapter), layoutId: layout.layoutId, layoutDescriptorSha256: hash(layout), batchKey,
    reportSha256: hash(report), outputSha256: hash(output), candidateSha256: candidates.map(hash) });
  return { identity, batchKey, output, result, extraction, original, source, layout, sourceChain, manifest, manifestSha256: hash(manifest) };
}

export function requireDocumentaryApproval(prepared, approval) {
  if (!approval) throw candidateError('DOCUMENTARY_MANIFEST_REQUIRED');
  validateDocumentaryManifest(approval.manifest);
  if (approval.manifestSha256 !== hash(approval.manifest) || approval.manifestSha256 !== prepared.manifestSha256
    || canonicalJson(approval.manifest) !== canonicalJson(prepared.manifest)) throw candidateError('DOCUMENTARY_MANIFEST_MISMATCH');
  return { ...prepared, documentaryApproval: { manifestSha256: approval.manifestSha256, superseded: approval.isActive === false } };
}

// Used by show and review: the complete stored batch and ordinal must reproduce.
export function validateDocumentarySnapshot(prepared, { candidate, batch }, candidateId = candidate.id) {
  const trusted = prepared.output.candidates[candidate.ordinal], { candidates, ...report } = prepared.output;
  const same = (a, b) => a !== undefined && canonicalJson(a) === canonicalJson(b);
  if (!Number.isSafeInteger(candidate.ordinal) || !trusted || candidate.id !== candidateId || candidate.batch_id !== batch.id
    || !same(candidate.payload, trusted) || candidate.candidate_sha256 !== hash(trusted)
    || !same(candidate.locator, trusted.locator) || candidate.source_candidate_key !== trusted.id
    || batch.extraction_artifact_id !== prepared.extraction.id || !same(batch.identity, prepared.identity)
    || batch.batch_key !== prepared.batchKey || batch.output_sha256 !== hash(prepared.output)
    || batch.canonical_result_sha256 !== prepared.identity.canonicalResultSha256 || batch.staging_contract_version !== 1
    || !same(batch.adapter_descriptor, prepared.identity.adapterDescriptor) || batch.layout_descriptor_sha256 !== prepared.identity.layoutDescriptorSha256
    || batch.candidate_count !== candidates.length || !same(batch.report, report)) throw candidateError('CANDIDATE_INTEGRITY');
}
