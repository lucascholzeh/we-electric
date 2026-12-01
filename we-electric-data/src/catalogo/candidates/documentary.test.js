import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { fiatFixture } from '../../../scripts/fixtures/fiat.mjs';
import { candidateHash, canonicalJson, candidateIdentity, loadApprovedFiatAdapter, FIAT_POLICY_VERSION,
  DOCUMENTARY_POLICY_VERSION, validateReviewProposal } from './contract.js';
import { prepareDocumentaryManifest } from './documentary.js';
import { prepareCandidateBatch, persistCandidateBatch } from './persist.js';
import { prepareSilverReview, applySilverReview } from './review.js';
import { createCandidateRuntime } from './runtime.js';
import { CandidateRepository } from '../candidateRepository.js';
import { SilverReviewRepository } from '../silverReviewRepository.js';
import { verifyFiatSource } from './fiatSource.js';

vi.mock('./fiatSource.js', () => ({ verifyFiatSource: vi.fn() }));
const hash = (value) => candidateHash(canonicalJson(value));

async function host(name = 'pulse', ordinal = 0) {
  const f = await fiatFixture(name), layout = f.contract, s = layout.source;
  const descriptor = await loadApprovedFiatAdapter(s.extractionArtifactId);
  const original = { id: s.derivedArtifactId, sha256: s.derivedSha256, byte_length: s.derivedBytes,
    kind: 'derived', run_id: randomUUID() };
  const extraction = { id: s.extractionArtifactId, sha256: s.extractionSha256, byte_length: s.extractionBytes,
    kind: 'extraction', parent_id: original.id, run_id: original.run_id };
  const source = { id: s.targetSourceId, kind: 'manufacturer', source_key: 'fiat_stellantis' };
  const chain = { original, extraction, source, result: f.result, grant: { revoked_at: null } };
  // Unit boundary: Storage replay/current authority are tested over real private bytes
  // by verify-catalogo-fiat-host.mjs; routing tests run on clean checkouts.
  verifyFiatSource.mockImplementation(async ({ lineage }) => {
    if (lineage.grant.revoked_at) throw Object.assign(new Error('FIAT_SOURCE_CHAIN_INVALID'), { code: 'FIAT_SOURCE_CHAIN_INVALID' });
    return lineage.result;
  });
  const repository = { getExtractionLineage: vi.fn(async () => chain), getManufacturerPdfLineage: vi.fn(async () => chain),
    getApprovedDocumentaryManifest: vi.fn(async () => null), persistBatch: vi.fn(async () => ({ batchId: 'persisted' })),
    registerDocumentaryManifest: vi.fn(async () => ({ extractionArtifactId: extraction.id, reused: false })),
    getEvidence: vi.fn(async () => []), getReviewByKey: vi.fn(async () => null), applyReview: vi.fn(async () => ({ applied: true })) };
  const storage = { get: vi.fn() }, args = { repository, storage, extractorDescriptor: s.extractorDescriptor, extractionArtifactId: extraction.id };
  const prepared = await prepareDocumentaryManifest(args);
  const identity = candidateIdentity({ extraction, result: f.result, descriptor, layout });
  const { candidates, ...report } = f.output;
  const batch = { id: randomUUID(), run_id: randomUUID(), extraction_artifact_id: extraction.id, identity,
    batch_key: hash(identity), output_sha256: hash(f.output), canonical_result_sha256: identity.canonicalResultSha256,
    staging_contract_version: 1, adapter_descriptor: descriptor, layout_descriptor_sha256: hash(layout), candidate_count: candidates.length, report };
  const payload = candidates[ordinal], candidate = { id: randomUUID(), batch_id: batch.id, ordinal, payload,
    locator: payload.locator, source_candidate_key: payload.id, candidate_sha256: hash(payload) };
  repository.getCandidate = vi.fn(async () => ({ candidate, batch, latestReview: null, reviewFields: [] }));
  repository.getCreationRuns = vi.fn(async () => [{ id: original.run_id, operation: 'extract', status: 'succeeded' },
    { id: batch.run_id, operation: 'normalize', status: 'succeeded' }]);
  const approval = { manifest: structuredClone(prepared.manifest), manifestSha256: prepared.manifestSha256 };
  repository.getApprovedDocumentaryManifest.mockResolvedValue(approval);
  repository.getDocumentaryManifestForBatch = vi.fn(async () => repository.getApprovedDocumentaryManifest(extraction.id));
  const proposal = { reviewKey: 'documentary-review', candidateId: candidate.id, candidateSha256: candidate.candidate_sha256,
    policyVersion: FIAT_POLICY_VERSION, expectedPreviousReviewId: null, action: 'defer', reason: 'Preserve documentary evidence', identity: null,
    fields: Object.keys(payload.fields).map((sourceFieldKey) => ({ sourceFieldKey, decision: 'defer', reason: 'Unknown canonical identity' })) };
  return { ...f, ...args, chain, prepared, batch, candidate, approval, proposal };
}

describe('documentary manifest boundary and normal candidate flow', () => {
  it.each(['pulse', 'fastback'])('reproduces %s exact manifest before registration without Silver writes', async (name) => {
    const f = await host(name);
    f.repository.getApprovedDocumentaryManifest.mockResolvedValue(null);
    f.repository.getApprovedDocumentaryManifest.mockClear();
    const prepared = await prepareDocumentaryManifest(f);
    expect(prepared.output).toEqual(f.output);
    expect(prepared.manifest).toEqual({ version: 1, policyVersion: FIAT_POLICY_VERSION, source: f.contract.source,
      adapter: f.contract.adapter, layoutId: f.contract.layoutId, layoutDescriptorSha256: hash(f.contract), batchKey: f.batch.batch_key,
      reportSha256: hash(f.batch.report), outputSha256: hash(f.output), candidateSha256: f.output.candidates.map(hash) });
    expect(prepared.manifestSha256).toBe(name === 'pulse' ? 'd3f589da76e3bef9d9e2937876e41e17f6526cd43654dd815331d19c0679ccd0'
      : '439c42f1cf121fe742a70512661179d3a57a46d450ffba73c74c2ccf268718d4');
    expect(f.repository.getApprovedDocumentaryManifest).not.toHaveBeenCalled();
    expect(f.repository.persistBatch).not.toHaveBeenCalled();
    expect(f.repository.registerDocumentaryManifest).not.toHaveBeenCalled();
    expect(verifyFiatSource).toHaveBeenLastCalledWith(expect.objectContaining({ lineage: f.chain, storage: f.storage, contract: f.contract }));
  });

  it('requires matching approval before enqueue, batch write, show, and check/apply', async () => {
    const f = await host();
    f.repository.getApprovedDocumentaryManifest.mockResolvedValue(null);
    const queue = { createRun: vi.fn(), enqueue: vi.fn() };
    const runtime = createCandidateRuntime({ ...f, candidateRepository: f.repository, silverReviewRepository: f.repository, queue });
    for (const run of [() => prepareCandidateBatch(f), () => runtime.enqueueCandidates({ extractionArtifactId: f.extractionArtifactId, runKey: 'run' }),
      () => runtime.candidateShow({ candidateId: f.candidate.id }), () => prepareSilverReview({ ...f, proposal: f.proposal }),
      () => applySilverReview({ ...f, proposal: f.proposal }), () => persistCandidateBatch({ ...f, payload: { batchKey: f.batch.batch_key, identity: f.batch.identity } })]) {
      await expect(run()).rejects.toThrow('DOCUMENTARY_MANIFEST_REQUIRED');
    }
    expect(queue.createRun).not.toHaveBeenCalled();
    expect(f.repository.persistBatch).not.toHaveBeenCalled();
    expect(f.repository.applyReview).not.toHaveBeenCalled();
  });

  it.each(['manifestHash', 'outputHash', 'candidateOrder', 'source', 'policy', 'extra', 'sourceExtra'])('blocks altered approved %s without falling through to legacy', async (kind) => {
    const f = await host();
    if (kind === 'manifestHash') f.approval.manifestSha256 = 'a'.repeat(64);
    if (kind === 'outputHash') f.approval.manifest.outputSha256 = 'b'.repeat(64);
    if (kind === 'candidateOrder') f.approval.manifest.candidateSha256.reverse();
    if (kind === 'source') f.approval.manifest.source.targetSource = 'toyota';
    if (kind === 'policy') f.approval.manifest.policyVersion = DOCUMENTARY_POLICY_VERSION;
    if (kind === 'extra') f.approval.manifest.layout = f.contract;
    if (kind === 'sourceExtra') f.approval.manifest.source.originalArtifactId = f.chain.original.id;
    if (kind !== 'manifestHash') f.approval.manifestSha256 = hash(f.approval.manifest);
    await expect(persistCandidateBatch({ ...f, payload: { batchKey: f.batch.batch_key, identity: f.batch.identity } })).rejects.toThrow();
    expect(f.repository.persistBatch).not.toHaveBeenCalled();
    expect(f.repository.getManufacturerPdfLineage).toHaveBeenCalled();
  });

  it.each(['pulse', 'fastback'])('uses registered %s through enqueue, normalize, show and documentary review', async (name) => {
    const f = await host(name), runId = randomUUID(), taskId = randomUUID();
    const queue = { createRun: vi.fn(async () => ({ id: runId })), enqueue: vi.fn(async () => ({ id: taskId })),
      claimTask: vi.fn(async () => ({ task: { id: taskId, run_id: runId, operation: 'normalize',
        payload: { batchKey: f.batch.batch_key, identity: f.batch.identity } }, attempt: { id: randomUUID() }, token: randomUUID() })),
      finishTask: vi.fn(async () => ({ status: 'succeeded' })) };
    const pool = { query: vi.fn(async () => ({ rows: [{ operation: 'normalize', status: 'pending' }] })) };
    const runtime = createCandidateRuntime({ ...f, candidateRepository: f.repository, silverReviewRepository: f.repository, queue, pool });
    expect(await runtime.enqueueCandidates({ extractionArtifactId: f.extractionArtifactId, runKey: 'documentary' })).toMatchObject({ runId, taskId, batchKey: f.batch.batch_key });
    expect(await runtime.candidatesNext({ runId })).toMatchObject({ status: 'succeeded', batchId: 'persisted' });
    expect(f.repository.persistBatch).toHaveBeenCalledWith(expect.objectContaining({ output: f.output, identity: f.batch.identity }));
    expect(await runtime.candidateShow({ candidateId: f.candidate.id })).toMatchObject({ policyVersions: [FIAT_POLICY_VERSION], fieldCount: 67, promotableFieldCount: 0 });
    const checked = await prepareSilverReview({ ...f, proposal: f.proposal });
    expect(checked.pendingEvidence).toEqual([]);
    expect(checked.summary.fields).toHaveLength(67);
    expect(checked.summary.identity).toBeNull();
    expect(f.repository.applyReview).not.toHaveBeenCalled();
    await runtime.reviewApply({ proposal: f.proposal });
    expect(f.repository.applyReview).toHaveBeenCalledOnce();
  });

  it('rechecks current authority on registered replay and reviewer registration', async () => {
    const f = await host(), runtime = createCandidateRuntime({ ...f, candidateRepository: f.repository, silverReviewRepository: f.repository });
    f.chain.grant.revoked_at = 'revoked';
    await expect(prepareCandidateBatch(f)).rejects.toThrow('FIAT_SOURCE_CHAIN_INVALID');
    await expect(runtime.documentaryRegister({ manifest: f.prepared.manifest, reviewReference: 'approved review' })).rejects.toThrow('FIAT_SOURCE_CHAIN_INVALID');
    expect(f.repository.registerDocumentaryManifest).not.toHaveBeenCalled();
    expect(f.repository.persistBatch).not.toHaveBeenCalled();
  });

  it('registers only the host-reproduced manifest and rejects extra registration properties', async () => {
    const f = await host(), runtime = createCandidateRuntime({ ...f, candidateRepository: f.repository, silverReviewRepository: f.repository });
    const input = { manifest: f.prepared.manifest, reviewReference: 'docs/catalogo/etapa4-fiat-silver-qualidade.md' };
    expect(await runtime.documentaryPrepare({ extractionArtifactId: f.extractionArtifactId })).toEqual({ manifest: input.manifest, manifestSha256: f.prepared.manifestSha256 });
    await runtime.documentaryRegister(input);
    expect(f.repository.registerDocumentaryManifest).toHaveBeenCalledExactlyOnceWith(input);
    for (const bad of [{ ...input, contract: f.contract }, { ...input, reviewReference: ' ' },
      { ...input, manifest: { ...input.manifest, outputSha256: 'c'.repeat(64) } }]) await expect(runtime.documentaryRegister(bad)).rejects.toThrow();
    expect(f.repository.registerDocumentaryManifest).toHaveBeenCalledOnce();
  });

  it.each(['payload', 'ordinal', 'report', 'identityEvidence', 'run', 'fieldOmission', 'inheritedField', 'policy'])('rejects altered %s on check/apply without writes', async (kind) => {
    const f = await host();
    if (kind === 'payload') f.candidate.payload.fields.kerbWeight.value = '0';
    if (kind === 'ordinal') f.candidate.ordinal = 1;
    if (kind === 'report') f.batch.report.extraction.provenanceStatus = 'complete';
    if (kind === 'identityEvidence') f.candidate.payload.identityEvidence.market = [{ pageNumber: 1, itemIndexes: [4] }];
    if (kind === 'run') f.repository.getCreationRuns.mockResolvedValue([{ id: f.batch.run_id, operation: 'normalize', status: 'cancelled' }]);
    if (kind === 'fieldOmission') f.proposal.fields.pop();
    if (kind === 'inheritedField') f.proposal.fields[0].sourceFieldKey = 'constructor';
    if (kind === 'policy') f.proposal.policyVersion = DOCUMENTARY_POLICY_VERSION;
    await expect(applySilverReview({ ...f, proposal: f.proposal })).rejects.toThrow();
    expect(f.repository.applyReview).not.toHaveBeenCalled();
  });

  it.each([FIAT_POLICY_VERSION, DOCUMENTARY_POLICY_VERSION])('limits %s to defer/reject, null identity and at most100 fields', async (policyVersion) => {
    const f = await host(), p = { ...f.proposal, policyVersion };
    expect(validateReviewProposal(p)).toBe(p);
    expect(validateReviewProposal({ ...p, action: 'reject', fields: p.fields.map((field) => ({ ...field, decision: 'reject' })) }).action).toBe('reject');
    for (const bad of [{ ...p, action: 'approve_fields' }, { ...p, identity: {} },
      { ...p, fields: [{ ...p.fields[0], decision: 'approve' }] }, { ...p, fields: [{ ...p.fields[0], domain: 'power' }] },
      { ...p, fields: Array.from({ length: 101 }, (_, i) => ({ ...p.fields[0], sourceFieldKey: `f${i}` })) }]) expect(() => validateReviewProposal(bad)).toThrow('INVALID_REVIEW_PROPOSAL');
  });

  it('reads the exact extraction approval and sends canonical registration only after local timeouts', async () => {
    const f = await host(), query = vi.fn(async () => ({ rows: [f.approval] }));
    expect(await CandidateRepository.prototype.getApprovedDocumentaryManifest.call({ pool: { query } }, f.extractionArtifactId)).toEqual(f.approval);
    expect(query.mock.calls[0][1]).toEqual([f.extractionArtifactId]);
    expect(query.mock.calls[0][0]).toContain('WHERE extraction_artifact_id=$1');
    query.mockResolvedValue({ rows: [] });
    expect(await CandidateRepository.prototype.getApprovedDocumentaryManifest.call({ pool: { query } }, f.extractionArtifactId)).toBeNull();
    const client = { release: vi.fn(), query: vi.fn(async () => ({ rows: [{ result: { reused: true } }] })) };
    const pool = { connect: vi.fn(async () => client), options: { connectionString: 'postgresql://catalogo_reviewer_local@127.0.0.1:15422/postgres', options: '-c role=catalogo_reviewer' } };
    const repository = new SilverReviewRepository(pool), input = { manifest: f.prepared.manifest, reviewReference: 'reviewed' };
    expect(await repository.registerDocumentaryManifest(input)).toEqual({ reused: true });
    expect(client.query).toHaveBeenCalledWith('SELECT catalogo_ops.register_documentary_manifest($1,$2) AS result', [canonicalJson(input.manifest), 'reviewed']);
    expect(client.query.mock.calls[1][0]).toContain("statement_timeout='60s'");
    client.query.mockClear();
    await repository.applyReview({ proposal: f.proposal, pendingEvidence: [{ id: randomUUID() }] });
    expect(client.query.mock.calls.some(([sql]) => sql.includes('INSERT INTO bronze.evidence'))).toBe(false);
    expect(client.query.mock.calls.some(([sql]) => sql.includes('apply_silver_review'))).toBe(true);
  });
});
