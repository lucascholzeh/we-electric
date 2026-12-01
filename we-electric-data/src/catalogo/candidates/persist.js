import { adaptInmetroPdf } from '../extraction/inmetroPdf.js';
import { adaptManufacturerPdf } from '../extraction/manufacturerPdf.js';
import { adaptBydPdf } from '../extraction/bydPdf.js';
import { adaptToyotaPdf } from '../extraction/toyotaPdf.js';
import { verifyToyotaSource } from './toyotaSource.js';
import { prepareDocumentaryManifest, requireDocumentaryApproval } from './documentary.js';
import { canonicalJson, extractionEnvelope, extractionPayload, validateExtractionChild,
  validateExtractionOriginal, loadApprovedExtractor, UUID } from '../extraction/persist.js';
import { candidateHash, candidateError, candidateIdentity, loadApprovedCandidateAdapter, loadApprovedManufacturerAdapter,
  loadApprovedBydAdapter, loadApprovedToyotaAdapter, TOYOTA_LAYOUT_ID, isBydLayout, isFiatLayout, isFiatExtraction, isVwLayout, isVwExtraction, isDocumentaryPolicy, MANUFACTURER_LAYOUT_ID, SUPPORTED_LAYOUTS } from './contract.js';
import { loadLocalWorkbookDescriptor, approvedWorkbook, validateWorkbookSubmission, workbookExtractionPayload,
  workbookPaths, workbookEnvelope, validateWorkbookRaw, WORKBOOK_DESCRIPTOR_SHA256, WORKBOOK_SOURCE_KEY } from '../localWorkbookDeposit.js';

async function prepareWorkbookBatch({ extraction, original, source, submissionManifest, storage }) {
  const descriptor = await loadLocalWorkbookDescriptor(), entry = approvedWorkbook(descriptor, original.sha256);
  validateWorkbookSubmission(original, source, submissionManifest, entry);
  const payload = workbookExtractionPayload(original, entry);
  const [inputBytes, rawBytes, encodedBytes] = await Promise.all([
    storage.get({ bucket: original.storage_bucket, path: original.storage_path, sha256: original.sha256 }),
    storage.get({ bucket: 'catalogo-artifacts', path: workbookPaths(source.id, entry).raw, sha256: entry.rawJsonSha256 }),
    storage.get({ bucket: extraction.storage_bucket, path: extraction.storage_path, sha256: extraction.sha256 }),
  ]);
  if (!Buffer.isBuffer(inputBytes) || inputBytes.length !== entry.manifest.byteLength || candidateHash(inputBytes) !== original.sha256) throw candidateError('LOCAL_WORKBOOK_INTEGRITY');
  const { workbook, output } = validateWorkbookRaw(rawBytes, entry, descriptor), envelope = workbookEnvelope(payload, workbook);
  if (extraction.kind !== 'extraction' || extraction.source_id !== source.id || extraction.parent_id !== original.id
    || extraction.provenance_status !== 'incomplete' || extraction.usage_terms !== source.terms || extraction.source_url !== null
    || extraction.document_date !== null || extraction.published_at !== null || extraction.edition !== original.edition
    || extraction.media_type !== 'application/json' || extraction.storage_bucket !== 'catalogo-artifacts'
    || extraction.storage_path !== envelope.path || Number(extraction.byte_length) !== envelope.bytes.length
    || extraction.sha256 !== envelope.sha256 || !Buffer.isBuffer(encodedBytes) || !encodedBytes.equals(envelope.bytes)) throw candidateError('LOCAL_WORKBOOK_INTEGRITY');
  const adapter = { name: 'inmetro-row-candidates', version: '1.0.0', depositDescriptorSha256: WORKBOOK_DESCRIPTOR_SHA256 };
  const identity = candidateIdentity({ extraction, result: workbook, descriptor: adapter, layout: descriptor.layout });
  return { identity, batchKey: candidateHash(canonicalJson(identity)), output, result: workbook, extraction, original, source, layout: descriptor.layout };
}

export function resolvePdfReference(result, reference, { allowEmpty = false } = {}) {
  const page = result?.pages?.[reference?.pageNumber - 1];
  if (!page || page.pageNumber !== reference.pageNumber || !Array.isArray(reference.itemIndexes)
    || !allowEmpty && reference.itemIndexes.length === 0 || new Set(reference.itemIndexes).size !== reference.itemIndexes.length
    || reference.itemIndexes.some((i) => !Number.isSafeInteger(i) || i < 0 || page.items[i]?.itemIndex !== i)) throw candidateError('SILVER_LOCATOR_INVALID');
  return reference.itemIndexes.map((i) => ({ path: `result.pages[${reference.pageNumber - 1}].items[${i}]`, item: page.items[i] }));
}

export function validateCandidateLocators(output, result) {
  const ids = new Set();
  for (const candidate of output.candidates) {
    if (ids.has(candidate.id)) throw candidateError('CANDIDATE_CONFLICT');
    ids.add(candidate.id);
    if (isDocumentaryPolicy(output.policyVersion) || output.layoutId === MANUFACTURER_LAYOUT_ID || output.layoutId === TOYOTA_LAYOUT_ID || isBydLayout(output.layoutId) || isFiatLayout(output.layoutId) || isVwLayout(output.layoutId)) {
      resolvePdfReference(result, candidate.locator.anchor);
      for (const refs of Object.values(candidate.identityEvidence ?? {})) for (const ref of refs) resolvePdfReference(result, ref);
      for (const field of Object.values(candidate.fields)) {
        for (const ref of [...field.header, ...field.evidence,
          ...Object.values(field.contextEvidence).flat(), ...Object.values(field.diagnosticEvidence).flat()]) resolvePdfReference(result, ref);
      }
      continue;
    }
    resolvePdfReference(result, { pageNumber: candidate.locator.pageNumber, itemIndexes: [candidate.locator.brandAnchorItemIndex] });
    for (const field of Object.values(candidate.fields)) {
      resolvePdfReference(result, field.evidence, { allowEmpty: true });
      const header = resolvePdfReference(result, field.header);
      if (canonicalJson(header.map((v) => v.item.str)) !== canonicalJson(field.header.texts)) throw candidateError('SILVER_LOCATOR_INVALID');
      for (const refs of Object.values(field.contextEvidence)) for (const ref of refs ?? []) resolvePdfReference(result, ref);
    }
  }
}

// All Storage I/O happens before acquiring a SQL transaction. Descriptors come
// exclusively from trusted host code, never from the task or proposal.
export async function prepareCandidateBatch({ extractionArtifactId, repository, storage,
  descriptor, extractorDescriptor, batchId }) {
  if (!UUID.test(extractionArtifactId)) throw candidateError('INVALID_CANDIDATE_INPUT');
  const lineage = await repository.getExtractionLineage(extractionArtifactId);
  const { extraction, original, source } = lineage;
  const approval = batchId ? (typeof repository.getDocumentaryManifestForBatch === 'function'
    ? await repository.getDocumentaryManifestForBatch(batchId) : null) : typeof repository.getApprovedDocumentaryManifest === 'function'
    ? await repository.getApprovedDocumentaryManifest(extractionArtifactId) : null;
  if (approval || isFiatExtraction(extractionArtifactId) || isVwExtraction(extractionArtifactId) || source?.source_key === 'fiat_stellantis') {
    const prepared = await prepareDocumentaryManifest({ extractionArtifactId, repository, storage, descriptor, extractorDescriptor,
      descriptorSelection: approval?.manifest });
    return requireDocumentaryApproval(prepared, approval);
  }
  if (source?.source_key === 'toyota') {
    const approved = await loadApprovedToyotaAdapter();
    if (descriptor && canonicalJson(descriptor) !== canonicalJson(approved)) throw candidateError('CANDIDATE_ADAPTER_NOT_APPROVED');
    extractorDescriptor ??= await loadApprovedExtractor();
    if (typeof repository.getToyotaPdfLineage !== 'function') throw candidateError('TOYOTA_SOURCE_CHAIN_INVALID');
    const verifiedLineage = await repository.getToyotaPdfLineage(extractionArtifactId);
    const result = await verifyToyotaSource({ lineage: verifiedLineage, storage, contract: approved.contract, extractorDescriptor });
    const { extraction: child, original: derived, source: target } = verifiedLineage;
    const output = adaptToyotaPdf({ result, contract: approved.contract,
      provenance: { sourceSha256: derived.sha256, originalArtifactId: derived.id, byteLength: Number(derived.byte_length) } });
    validateCandidateLocators(output, result);
    const identity = candidateIdentity({ extraction: child, result, descriptor: approved, layout: approved.contract });
    return { identity, batchKey: candidateHash(canonicalJson(identity)), output, result, extraction: child, original: derived,
      source: target, layout: approved.contract, sourceChain: verifiedLineage };
  }
  if (original?.kind === 'local_submission') return prepareWorkbookBatch({ ...lineage, storage });
  if (source?.source_key === WORKBOOK_SOURCE_KEY) throw candidateError('LOCAL_WORKBOOK_PROVENANCE_PENDING');
  if (['chevrolet', 'byd'].includes(source?.source_key) && source.kind !== 'manufacturer') throw candidateError('SOURCE_UNAUTHORIZED');
  extractorDescriptor ??= await loadApprovedExtractor();
  if (!extraction || !original || extraction.parent_id !== original.id || source?.id !== original.source_id
    || source.retention_allowed !== true || !source.terms?.trim() || source.terms !== original.usage_terms) throw candidateError('SOURCE_UNAUTHORIZED');
  const payload = extractionPayload({ originalArtifactId: original.id, inputSha256: original.sha256, extractorDescriptor });
  validateExtractionOriginal(original, payload);
  validateExtractionChild(extraction, original, payload);
  const originalBytes = await storage.get({ bucket: original.storage_bucket, path: original.storage_path, sha256: original.sha256 });
  if (!Buffer.isBuffer(originalBytes) || originalBytes.length !== Number(original.byte_length)
    || candidateHash(originalBytes) !== original.sha256) throw candidateError('CANDIDATE_INTEGRITY');
  const bytes = await storage.get({ bucket: extraction.storage_bucket, path: extraction.storage_path, sha256: extraction.sha256 });
  if (!Buffer.isBuffer(bytes) || bytes.length !== Number(extraction.byte_length) || candidateHash(bytes) !== extraction.sha256) throw candidateError('CANDIDATE_INTEGRITY');
  let envelope;
  try { envelope = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); } catch { throw candidateError('CANDIDATE_INTEGRITY'); }
  const verified = extractionEnvelope(payload, original, envelope.result);
  if (!bytes.equals(verified.bytes)) throw candidateError('CANDIDATE_INTEGRITY');
  if (source.kind === 'manufacturer') {
    const byd = source.source_key === 'byd';
    const approved = byd ? await loadApprovedBydAdapter(original.id) : await loadApprovedManufacturerAdapter();
    if (descriptor && canonicalJson(descriptor) !== canonicalJson(approved)) throw candidateError('CANDIDATE_ADAPTER_NOT_APPROVED');
    descriptor = approved;
    const s = descriptor.contract.source;
    if (source.source_key !== s.sourceKey || source.id !== s.sourceId || original.id !== s.originalArtifactId
      || extraction.id !== s.extractionArtifactId || extraction.sha256 !== s.extractionSha256
      || Number(extraction.byte_length) !== s.extractionByteLength) throw candidateError(byd ? 'BYD_UNSUPPORTED_LAYOUT' : 'MANUFACTURER_UNSUPPORTED_LAYOUT');
    const layout = descriptor.contract;
    const output = (byd ? adaptBydPdf : adaptManufacturerPdf)({ result: envelope.result, contract: layout,
      provenance: { sourceSha256: original.sha256, originalArtifactId: original.id, byteLength: Number(original.byte_length) } });
    validateCandidateLocators(output, envelope.result);
    const identity = candidateIdentity({ extraction, result: envelope.result, descriptor, layout });
    return { identity, batchKey: candidateHash(canonicalJson(identity)), output, result: envelope.result, extraction, original, source, layout };
  }
  descriptor ??= await loadApprovedCandidateAdapter();
  const layout = descriptor.contract.layouts.find((v) => v.sourceSha256 === original.sha256 && v.originalArtifactId === original.id);
  if (!SUPPORTED_LAYOUTS.includes(layout?.layoutId)) throw candidateError('CANDIDATE_UNSUPPORTED_LAYOUT');
  const provenance = { sourceSha256: original.sha256, originalArtifactId: original.id, byteLength: Number(original.byte_length) };
  const output = adaptInmetroPdf({ result: envelope.result, provenance, contract: descriptor.contract, layout });
  if (output.classification !== 'supported_layout') throw candidateError('CANDIDATE_UNSUPPORTED_LAYOUT');
  validateCandidateLocators(output, envelope.result);
  const identity = candidateIdentity({ extraction, result: envelope.result, descriptor, layout });
  return { identity, batchKey: candidateHash(canonicalJson(identity)), output, result: envelope.result, extraction, original, source, layout };
}

export async function persistCandidateBatch({ lease, payload, repository, storage, descriptor, extractorDescriptor }) {
  if (!payload || Object.keys(payload).sort().join(',') !== 'batchKey,identity'
    || !UUID.test(payload.identity?.extractionArtifactId)) throw candidateError('INVALID_CANDIDATE_TASK');
  const existing = typeof repository.getCandidateBatchByKey === 'function' ? await repository.getCandidateBatchByKey(payload.batchKey) : null;
  const prepared = await prepareCandidateBatch({ extractionArtifactId: payload.identity.extractionArtifactId,
    repository, storage, descriptor, extractorDescriptor, batchId: existing?.id });
  if (payload.batchKey !== prepared.batchKey || canonicalJson(payload.identity) !== canonicalJson(prepared.identity)) throw candidateError('CANDIDATE_CONFLICT');
  return repository.persistBatch({ lease, ...prepared });
}
