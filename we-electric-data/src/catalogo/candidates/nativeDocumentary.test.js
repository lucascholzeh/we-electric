import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { nativeSourceFixture } from '../../../scripts/fixtures/nativeSource.mjs';
import { candidateHash, canonicalJson, validateDocumentaryManifest, DOCUMENTARY_POLICY_VERSION } from './contract.js';
import { prepareDocumentaryManifest } from './documentary.js';
import { prepareCandidateBatch, persistCandidateBatch } from './persist.js';
import { prepareSilverReview, applySilverReview } from './review.js';
import { createCandidateRuntime } from './runtime.js';
import { CandidateRepository } from '../candidateRepository.js';
import { SilverReviewRepository } from '../silverReviewRepository.js';
import { verifyNativeSource } from './nativeSource.js';
vi.mock('./nativeSource.js', () => ({ verifyNativeSource: vi.fn() }));
const hash = (value) => candidateHash(canonicalJson(value));

async function host() {
  const f = await nativeSourceFixture(), { lineage } = f;
  // Routing/unit boundary only. The actual verifier has independent metadata
  // rejection tests and the private integration checks original PDF bytes.
  verifyNativeSource.mockResolvedValue(f.result);
  const repository = { getExtractionLineage: vi.fn(async () => lineage), getNativePdfLineage: vi.fn(async () => lineage),
    getManufacturerPdfLineage: vi.fn(), getApprovedDocumentaryManifest: vi.fn(async () => null),
    persistBatch: vi.fn(async () => ({ batchId: 'persisted' })), registerDocumentaryManifest: vi.fn(async () => ({ reused: false })),
    applyReview: vi.fn(async () => ({ applied: true })), getReviewByKey: vi.fn(async () => null), getEvidence: vi.fn(async () => []) };
  const args = { extractionArtifactId: lineage.extraction.id, repository, storage: { get: vi.fn() }, extractorDescriptor: f.extractorDescriptor };
  const prepared = await prepareDocumentaryManifest(args), { candidates, ...report } = prepared.output;
  const batch = { id: randomUUID(), run_id: randomUUID(), extraction_artifact_id: lineage.extraction.id, identity: prepared.identity,
    batch_key: prepared.batchKey, output_sha256: hash(prepared.output), canonical_result_sha256: prepared.identity.canonicalResultSha256,
    staging_contract_version: 1, adapter_descriptor: prepared.identity.adapterDescriptor, layout_descriptor_sha256: prepared.identity.layoutDescriptorSha256,
    candidate_count: 1, report };
  const payload = candidates[0], candidate = { id: randomUUID(), batch_id: batch.id, ordinal: 0, payload, locator: payload.locator,
    source_candidate_key: payload.id, candidate_sha256: hash(payload) };
  const approval = { manifest: structuredClone(prepared.manifest), manifestSha256: prepared.manifestSha256 };
  repository.getApprovedDocumentaryManifest.mockResolvedValue(approval);
  repository.getDocumentaryManifestForBatch = vi.fn(async () => repository.getApprovedDocumentaryManifest(lineage.extraction.id));
  repository.getCandidate = vi.fn(async () => ({ candidate, batch, latestReview: null, reviewFields: [] }));
  repository.getCreationRuns = vi.fn(async () => [...lineage.runs, { id: batch.run_id, operation: 'normalize', status: 'succeeded' }]);
  const proposal = { reviewKey: 'native-documentary-review', candidateId: candidate.id, candidateSha256: candidate.candidate_sha256,
    policyVersion: DOCUMENTARY_POLICY_VERSION, expectedPreviousReviewId: null, action: 'defer', reason: 'Private documentary data', identity: null,
    fields: Object.keys(payload.fields).map((sourceFieldKey) => ({ sourceFieldKey, decision: 'defer', reason: 'Canonical identity unknown' })) };
  return { ...f, ...args, prepared, batch, candidate, approval, proposal };
}

describe('native documentary registration and existing flows', () => {
  it('reproduces native13key source and the unchanged ten-key manifest without writes', async () => {
    const f = await host();
    expect(f.prepared.output).toEqual(f.output);
    expect(f.prepared.manifest.source).toEqual(f.contract.source);
    expect(Object.keys(f.prepared.manifest.source)).toHaveLength(13);
    expect(Object.keys(f.prepared.manifest)).toHaveLength(10);
    expect(f.prepared.manifest.candidateSha256).toEqual([hash(f.output.candidates[0])]);
    expect(f.prepared.manifest.batchKey).toBe(f.batch.batch_key);
    expect(f.prepared.manifest.reportSha256).toBe(hash(f.batch.report));
    expect(validateDocumentaryManifest(f.prepared.manifest)).toBe(f.prepared.manifest);
    expect(f.repository.persistBatch).not.toHaveBeenCalled();
    expect(f.repository.registerDocumentaryManifest).not.toHaveBeenCalled();
    expect(f.repository.getManufacturerPdfLineage).not.toHaveBeenCalled();
    expect(verifyNativeSource).toHaveBeenLastCalledWith(expect.objectContaining({ lineage: f.lineage, contract: f.contract }));
  });
  it.each(['provider', 'grantId', 'derivedArtifactId', 'responseArtifactId', 'originalBytes'])('rejects mixed native/Firecrawl source %s', async (key) => {
    const f = await host(), manifest = structuredClone(f.prepared.manifest);
    manifest.source[key] = 'forged';
    expect(() => validateDocumentaryManifest(manifest)).toThrow('DOCUMENTARY_MANIFEST_INVALID');
  });
  it('chooses proof from actual parent kind and cannot masquerade derived VW as native', async () => {
    const f = await host(); verifyNativeSource.mockClear();
    f.lineage.original.kind = 'derived';
    await expect(prepareDocumentaryManifest(f)).rejects.toThrow('FIAT_UNSUPPORTED_LAYOUT');
    expect(verifyNativeSource).not.toHaveBeenCalled();
    expect(f.repository.getNativePdfLineage).toHaveBeenCalledTimes(1);
  });
  it('requires approval before normal enqueue, persistence, show or review', async () => {
    const f = await host(); f.repository.getApprovedDocumentaryManifest.mockResolvedValue(null);
    const queue = { createRun: vi.fn(), enqueue: vi.fn() };
    const runtime = createCandidateRuntime({ ...f, candidateRepository: f.repository, silverReviewRepository: f.repository, queue });
    for (const run of [() => prepareCandidateBatch(f), () => runtime.enqueueCandidates({ extractionArtifactId: f.extractionArtifactId, runKey: 'run' }),
      () => runtime.candidateShow({ candidateId: f.candidate.id }), () => prepareSilverReview({ ...f, proposal: f.proposal }),
      () => persistCandidateBatch({ ...f, payload: { batchKey: f.batch.batch_key, identity: f.batch.identity } })]) await expect(run()).rejects.toThrow('DOCUMENTARY_MANIFEST_REQUIRED');
    expect(queue.createRun).not.toHaveBeenCalled(); expect(f.repository.persistBatch).not.toHaveBeenCalled(); expect(f.repository.applyReview).not.toHaveBeenCalled();
  });
  it('uses the common policy for64 fields through normal persistence, inspection and review', async () => {
    const f = await host(), runtime = createCandidateRuntime({ ...f, candidateRepository: f.repository, silverReviewRepository: f.repository });
    expect((await prepareCandidateBatch(f)).manifest).toEqual(f.prepared.manifest);
    await persistCandidateBatch({ ...f, payload: { batchKey: f.batch.batch_key, identity: f.batch.identity } });
    expect(f.repository.persistBatch).toHaveBeenCalledWith(expect.objectContaining({ output: f.output }));
    expect(await runtime.candidateShow({ candidateId: f.candidate.id })).toMatchObject({ fieldCount: 64, promotableFieldCount: 0, policyVersions: [DOCUMENTARY_POLICY_VERSION] });
    expect((await prepareSilverReview({ ...f, proposal: f.proposal })).pendingEvidence).toEqual([]);
    expect(f.repository.applyReview).not.toHaveBeenCalled();
    await applySilverReview({ ...f, proposal: f.proposal }); expect(f.repository.applyReview).toHaveBeenCalledOnce();
    await runtime.documentaryRegister({ manifest: f.prepared.manifest, reviewReference: 'reviewed VW sheet' });
    expect(f.repository.registerDocumentaryManifest).toHaveBeenCalledOnce();
  });
  it.each(['ordinal', 'hash', 'cancelled', 'missingField', 'promotion', 'identity', 'sourceHash'])('blocks altered %s without Silver writes', async (kind) => {
    const f = await host();
    if (kind === 'ordinal') f.candidate.ordinal = 1;
    if (kind === 'hash') f.approval.manifestSha256 = 'a'.repeat(64);
    if (kind === 'cancelled') f.repository.getCreationRuns.mockResolvedValue(f.lineage.runs);
    if (kind === 'missingField') f.proposal.fields.pop();
    if (kind === 'promotion') f.proposal.fields[0].decision = 'approve';
    if (kind === 'identity') f.proposal.identity = {};
    if (kind === 'sourceHash') f.approval.manifest.source.originalSha256 = 'b'.repeat(64);
    await expect(applySilverReview({ ...f, proposal: f.proposal })).rejects.toThrow();
    expect(f.repository.applyReview).not.toHaveBeenCalled();
  });
  it('reads native lineage identically under reviewer and ingest with no UPDATE-dependent locks', async () => {
    const f = await host(), query = vi.fn(async () => ({ rows: [f.lineage] }));
    const pool = { query };
    expect(await CandidateRepository.prototype.getNativePdfLineage.call({ pool }, f.extractionArtifactId)).toEqual(f.lineage);
    expect(await SilverReviewRepository.prototype.getNativePdfLineage.call({ pool }, f.extractionArtifactId)).toEqual(f.lineage);
    expect(query).toHaveBeenCalledTimes(2);
    for (const [sql, params] of query.mock.calls) { expect(sql).not.toMatch(/FOR SHARE|FOR UPDATE|lock_acquisition_source/); expect(params).toEqual([f.extractionArtifactId]); }
  });
});
