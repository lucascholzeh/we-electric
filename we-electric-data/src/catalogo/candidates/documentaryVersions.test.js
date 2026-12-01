import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { documentaryVersionFixture, fixtureDescriptors, fixtureExtractionId, adaptFixtureDocumentary } from '../../../scripts/fixtures/documentaryVersions.mjs';
import { createDocumentaryDescriptorLoader, documentaryDescriptorToken, loadApprovedDocumentaryAdapter,
  candidateHash, canonicalJson, validateDocumentarySupersession } from './contract.js';
import { prepareDocumentaryManifest } from './documentary.js';
import { prepareCandidateBatch, persistCandidateBatch } from './persist.js';
import { createCandidateRuntime } from './runtime.js';
import { prepareSilverReview } from './review.js';
import { CandidateRepository } from '../candidateRepository.js';
import { SilverReviewRepository } from '../silverReviewRepository.js';
vi.mock('./contract.js', async (original) => {
  const actual = await original();
  return { ...actual, loadApprovedDocumentaryAdapter: vi.fn(),
    isVwExtraction: (id) => id === '17171717-1717-4171-8171-171717171717' || actual.isVwExtraction(id) };
});
vi.mock('../extraction/vwPdf.js', async (original) => ({ ...await original(), adaptVwPdf: vi.fn((args) => adaptFixtureDocumentary(args)) }));
vi.mock('./nativeSource.js', () => ({ verifyNativeSource: vi.fn(async ({ lineage }) => {
  if (lineage.revoked) throw new Error('DOCUMENTARY_SOURCE_CHAIN_INVALID');
  return lineage.result;
}) }));
const hash = (value) => candidateHash(canonicalJson(value));
const token = (version) => documentaryDescriptorToken(fixtureDescriptors[version - 1]);
async function host() {
  loadApprovedDocumentaryAdapter.mockImplementation(createDocumentaryDescriptorLoader(fixtureDescriptors));
  const chain = documentaryVersionFixture(), snapshots = new Map(), approvals = new Map();
  const repository = { getExtractionLineage: vi.fn(async () => chain), getNativePdfLineage: vi.fn(async () => chain),
    getApprovedDocumentaryManifest: vi.fn(), getDocumentaryManifestForBatch: vi.fn(async (id) => approvals.get(id) ?? null),
    getCandidateBatchByKey: vi.fn(async (key) => [...snapshots.values()].find((s) => s.batch.batch_key === key)?.batch ?? null),
    getCandidate: vi.fn(async (id) => snapshots.get(id)), persistBatch: vi.fn(async () => ({ reused: true })),
    supersedeDocumentaryManifest: vi.fn(async () => ({ reused: false })), getReviewByKey: vi.fn(async () => null),
    getEvidence: vi.fn(async () => []), getCreationRuns: vi.fn(async () => [
      { id: chain.original.run_id, operation: 'acquire' }, { id: chain.extraction.run_id, operation: 'extract' },
      ...[...snapshots.values()].map(({ batch }) => ({ id: batch.run_id, operation: 'normalize' }))]) };
  const args = { extractionArtifactId: fixtureExtractionId, repository, storage: {}, extractorDescriptor: chain.extractorDescriptor };
  const first = await prepareDocumentaryManifest({ ...args, descriptorSelection: token(1) });
  const second = await prepareDocumentaryManifest({ ...args, descriptorSelection: token(2) });
  const approval = (p, isActive) => ({ manifest: p.manifest, manifestSha256: p.manifestSha256, isActive });
  repository.getApprovedDocumentaryManifest.mockResolvedValue(approval(second, true));
  function store(prepared, isActive) {
    const id = randomUUID(), { candidates, ...report } = prepared.output;
    const batch = { id, run_id: randomUUID(), batch_key: prepared.batchKey, extraction_artifact_id: fixtureExtractionId,
      identity: prepared.identity, output_sha256: hash(prepared.output), canonical_result_sha256: prepared.identity.canonicalResultSha256,
      staging_contract_version: 1, adapter_descriptor: prepared.identity.adapterDescriptor,
      layout_descriptor_sha256: prepared.identity.layoutDescriptorSha256, candidate_count: candidates.length, report };
    const payload = candidates[0], candidate = { id: randomUUID(), batch_id: id, ordinal: 0, payload,
      candidate_sha256: hash(payload), locator: payload.locator, source_candidate_key: payload.id };
    const snapshot = { candidate, batch, latestReview: null, reviewFields: [] };
    snapshots.set(candidate.id, snapshot); approvals.set(id, approval(prepared, isActive));
    return snapshot;
  }
  const old = store(first, false), current = store(second, true);
  const runtime = createCandidateRuntime({ candidateRepository: repository, silverReviewRepository: repository, storage: {}, extractorDescriptor: chain.extractorDescriptor });
  return { chain, args, repository, first, second, old, current, approvals, runtime };
}

describe('versioned documentary host catalog and historic replay', () => {
  it('selects two isolated known interpretations of the same extraction and rejects unknown descriptors', async () => {
    const f = await host();
    expect(f.first.extraction).toBe(f.second.extraction);
    expect(f.first.original).toBe(f.second.original);
    expect(f.first.manifest.source).toEqual(f.second.manifest.source);
    expect(f.first.identity.canonicalResultSha256).toBe(f.second.identity.canonicalResultSha256);
    expect(f.first.batchKey).not.toBe(f.second.batchKey);
    expect(f.first.output.candidates[0].fields.modelLabel.value).toBe('ALPHA');
    expect(f.second.output.candidates[0].fields.modelLabel.value).toBe('BETA');
    for (const descriptorSelection of ['maps.json', `fixture-documentary@3:${'a'.repeat(64)}`, { ...f.first.manifest, layoutDescriptorSha256: 'a'.repeat(64) }]) {
      await expect(prepareDocumentaryManifest({ ...f.args, descriptorSelection })).rejects.toThrow('CANDIDATE_ADAPTER_NOT_APPROVED');
    }
    const loader = createDocumentaryDescriptorLoader(fixtureDescriptors);
    await expect(loader(randomUUID(), token(1))).rejects.toThrow('CANDIDATE_ADAPTER_NOT_APPROVED');
    const loaded = await loader(fixtureExtractionId, token(1)); loaded.contract.selectedModel = 'mutated';
    expect((await loader(fixtureExtractionId, token(1))).contract.selectedModel).toBe('ALPHA');
  });
  it('uses the active tip for new work and the persisted batch key for old task replay', async () => {
    const f = await host();
    expect((await prepareCandidateBatch(f.args)).batchKey).toBe(f.second.batchKey);
    await persistCandidateBatch({ ...f.args, payload: { batchKey: f.first.batchKey, identity: f.first.identity } });
    expect(f.repository.getCandidateBatchByKey).toHaveBeenCalledWith(f.first.batchKey);
    expect(f.repository.getDocumentaryManifestForBatch).toHaveBeenCalledWith(f.old.batch.id);
    expect(f.repository.persistBatch).toHaveBeenCalledWith(expect.objectContaining({ batchKey: f.first.batchKey }));
    f.repository.getCandidateBatchByKey.mockResolvedValue(null);
    await expect(persistCandidateBatch({ ...f.args, payload: { batchKey: f.first.batchKey, identity: f.first.identity } })).rejects.toThrow('CANDIDATE_CONFLICT');
    expect(f.repository.persistBatch).toHaveBeenCalledOnce();
  });
  it('inspects historical candidates with their approval and prevents old values entering current search', async () => {
    const f = await host();
    expect(await f.runtime.candidateShow({ candidateId: f.old.candidate.id })).toMatchObject({
      documentaryApproval: { manifestSha256: f.first.manifestSha256, superseded: true }, candidate: { payload: f.first.output.candidates[0] } });
    f.repository.searchDocumentaryCandidates = vi.fn(async () => ({ candidates: [{ id: f.old.candidate.id }, { id: f.current.candidate.id }], nextAfterId: null }));
    const searched = await f.runtime.documentarySearch({ text: 'model' });
    expect(searched.candidates.map(({ modelLabel }) => modelLabel.value)).toEqual(['BETA']);
    f.approvals.set(f.old.batch.id, { manifest: { ...f.first.manifest, layoutDescriptorSha256: 'a'.repeat(64) }, manifestSha256: 'b'.repeat(64), isActive: false });
    await expect(f.runtime.candidateShow({ candidateId: f.old.candidate.id })).rejects.toThrow('CANDIDATE_ADAPTER_NOT_APPROVED');
  });
  it('allows exact historical review replay, rejects new old-tip review, and rechecks current authority', async () => {
    const f = await host(), proposal = { reviewKey: 'fixture-historical-review', candidateId: f.old.candidate.id,
      candidateSha256: f.old.candidate.candidate_sha256, policyVersion: 'manufacturer-documentary-v1', expectedPreviousReviewId: null,
      action: 'defer', reason: 'Preserve isolated historical evidence', identity: null,
      fields: [{ sourceFieldKey: 'modelLabel', decision: 'defer', reason: 'No canonical identity' }] };
    await expect(prepareSilverReview({ ...f.args, proposal })).rejects.toThrow('DOCUMENTARY_MANIFEST_SUPERSEDED');
    f.repository.getReviewByKey.mockResolvedValue({ id: randomUUID(), candidate_id: proposal.candidateId, proposal_sha256: hash(proposal) });
    const replay = await prepareSilverReview({ ...f.args, proposal });
    expect(replay.summary).toMatchObject({ reused: true, documentaryApproval: { manifestSha256: f.first.manifestSha256, superseded: true } });
    f.chain.revoked = true;
    await expect(prepareSilverReview({ ...f.args, proposal })).rejects.toThrow('DOCUMENTARY_SOURCE_CHAIN_INVALID');
    await expect(persistCandidateBatch({ ...f.args, payload: { batchKey: f.first.batchKey, identity: f.first.identity } })).rejects.toThrow('DOCUMENTARY_SOURCE_CHAIN_INVALID');
  });
  it('reproduces the selected known descriptor before sending a supersession to the reviewer', async () => {
    const f = await host(), input = { manifest: f.second.manifest, reviewReference: 'fixture correction review', expectedManifestSha256: f.first.manifestSha256 };
    await f.runtime.documentarySupersede(input);
    expect(f.repository.supersedeDocumentaryManifest).toHaveBeenCalledExactlyOnceWith(input);
    await expect(f.runtime.documentarySupersede({ ...input, manifest: { ...input.manifest, outputSha256: 'a'.repeat(64) } })).rejects.toThrow('DOCUMENTARY_MANIFEST_MISMATCH');
    for (const bad of [{ ...input, expectedManifestSha256: 'bad' }, { ...input, arbitraryPath: 'map.json' }]) expect(() => validateDocumentarySupersession(bad)).toThrow('DOCUMENTARY_MANIFEST_INVALID');
    expect(f.repository.supersedeDocumentaryManifest).toHaveBeenCalledOnce();
  });
  it('reads active/historical views separately and sends the expected predecessor with reviewer RPC', async () => {
    const f = await host(), query = vi.fn(async () => ({ rows: [] })), context = { pool: { query } };
    await CandidateRepository.prototype.getApprovedDocumentaryManifest.call(context, fixtureExtractionId);
    await CandidateRepository.prototype.getDocumentaryManifestForBatch.call(context, f.old.batch.id);
    await CandidateRepository.prototype.getCandidateBatchByKey.call(context, f.first.batchKey);
    expect(query.mock.calls[0][0]).toContain('documentary_active_manifests');
    expect(query.mock.calls[1][0]).toContain('documentary_batch_manifests WHERE batch_id=$1');
    expect(query.mock.calls[1][0]).toContain('is_active AS "isActive"');
    expect(query.mock.calls[2][1]).toEqual([f.first.batchKey]);
    const client = { release: vi.fn(), query: vi.fn(async () => ({ rows: [{ result: { reused: true } }] })) };
    const input = { manifest: f.second.manifest, reviewReference: 'fixture correction review', expectedManifestSha256: f.first.manifestSha256 };
    const pool = { connect: async () => client, options: { connectionString: 'postgresql://catalogo_reviewer_local@127.0.0.1:15422/postgres', options: '-c role=catalogo_reviewer' } };
    expect(await SilverReviewRepository.prototype.supersedeDocumentaryManifest.call({ pool }, input)).toEqual({ reused: true });
    expect(client.query).toHaveBeenCalledWith('SELECT catalogo_ops.supersede_documentary_manifest($1,$2,$3) AS result', [canonicalJson(input.manifest), input.reviewReference, input.expectedManifestSha256]);
  });
});
