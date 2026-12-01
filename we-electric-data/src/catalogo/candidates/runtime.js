import * as operations from '../operations.js';
import { candidateError, candidateHash, canonicalJson, uuidSchema, POLICY_VERSION, NUMERIC_POLICY_VERSION, WORKBOOK_POLICY_VERSION, MANUFACTURER_POLICY_VERSION, MANUFACTURER_LAYOUT_ID, LAYOUT_ID, BYD_POLICY_VERSION, isBydLayout, TOYOTA_LAYOUT_ID, TOYOTA_POLICY_VERSION } from './contract.js';
import { prepareCandidateBatch, persistCandidateBatch } from './persist.js';
import { checkSilverReview, applySilverReview, suggestedContextEvidence, suggestedManufacturerIdentityEvidence, suggestedToyotaIdentityEvidence } from './review.js';
import { isDocumentaryPolicy, validateDocumentaryRegistration, validateDocumentarySupersession } from './contract.js';
import { prepareDocumentaryManifest, requireDocumentaryApproval, validateDocumentarySnapshot } from './documentary.js';

const validId = (id) => { if (!uuidSchema.safeParse(id).success) throw candidateError('INVALID_CANDIDATE_INPUT'); };
const validLimit = (limit) => { if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) throw candidateError('INVALID_LIMIT'); };
export function candidateReviewState(snapshot) {
  const decisions = new Map(snapshot.reviewFields.map((field) => [field.source_field_key, field.decision]));
  const pendingFields = Object.keys(snapshot.candidate.payload.fields).filter((key) => !decisions.has(key) || decisions.get(key) === 'defer');
  const action = snapshot.latestReview?.action;
  const state = !action ? 'pending_review' : action === 'reject' ? 'rejected' : action === 'defer' ? 'deferred'
    : pendingFields.length ? 'partially_reviewed' : 'reviewed';
  return { state, pendingFields };
}

export function createCandidateRuntime({ pool, storage, candidateRepository, silverReviewRepository,
  queue = operations, workerId = 'catalogo-local', candidateDescriptor, extractorDescriptor,
  prepareCandidates = prepareCandidateBatch, persistCandidates = persistCandidateBatch,
  checkReview = checkSilverReview, applyReview = applySilverReview }) {
  const host = () => ({ repository: candidateRepository, storage, descriptor: candidateDescriptor, extractorDescriptor });
  async function documentaryPrepare({ extractionArtifactId, descriptorSelection }) {
    const { manifest, manifestSha256 } = await prepareDocumentaryManifest({ extractionArtifactId, descriptorSelection, ...host() });
    return { manifest, manifestSha256 };
  }
  async function documentaryRegister(input) {
    validateDocumentaryRegistration(input);
    const prepared = await prepareDocumentaryManifest({ extractionArtifactId: input.manifest.source.extractionArtifactId,
      ...host(), repository: silverReviewRepository, descriptorSelection: input.manifest });
    requireDocumentaryApproval(prepared, { manifest: input.manifest, manifestSha256: candidateHash(canonicalJson(input.manifest)) });
    return silverReviewRepository.registerDocumentaryManifest(input);
  }
  async function documentarySupersede(input) {
    validateDocumentarySupersession(input);
    const prepared = await prepareDocumentaryManifest({ extractionArtifactId: input.manifest.source.extractionArtifactId,
      ...host(), repository: silverReviewRepository, descriptorSelection: input.manifest });
    requireDocumentaryApproval(prepared, { manifest: input.manifest, manifestSha256: candidateHash(canonicalJson(input.manifest)) });
    return silverReviewRepository.supersedeDocumentaryManifest(input);
  }
  async function enqueueCandidates({ extractionArtifactId, runKey }) {
    validId(extractionArtifactId);
    if (typeof runKey !== 'string' || !runKey.trim() || runKey.length > 250) throw candidateError('INVALID_RUN');
    const { batchKey, identity } = await prepareCandidates({ extractionArtifactId, ...host() });
    const run = await queue.createRun(pool, { operation: 'normalize', idempotencyKey: runKey });
    const task = await queue.enqueue(pool, { runId: run.id, operation: 'normalize', idempotencyKey: batchKey, payload: { batchKey, identity } });
    return { runId: run.id, taskId: task.id, batchKey };
  }
  async function assertRun(runId) {
    validId(runId);
    const { rows: [run] } = await pool.query('SELECT operation,status FROM catalogo_ops.runs WHERE id=$1', [runId]);
    if (!run || run.operation !== 'normalize' || run.status === 'cancelled') throw candidateError('INVALID_RUN');
  }
  async function candidatesNext({ runId }) {
    await assertRun(runId);
    const lease = await queue.claimTask(pool, { runId, workerId, leaseMs: 300_000 });
    if (!lease) return null;
    let result, errorCode;
    try {
      await assertRun(runId);
      if (lease.task.operation !== 'normalize' || lease.task.run_id !== runId) throw candidateError('INVALID_CANDIDATE_TASK');
      result = await persistCandidates({ lease, payload: lease.task.payload, ...host() });
    } catch (error) {
      const { diagnosticCode } = await import('../runtime.js');
      errorCode = diagnosticCode(error, 'CANDIDATE_FAILED');
    }
    try {
      const finished = await queue.finishTask(pool, { taskId: lease.task.id, attemptId: lease.attempt.id,
        token: lease.token, requiredRunOperation: 'normalize', ...(errorCode ? { errorCode, retryDelayMs: 60_000 } : {}) });
      return { taskId: lease.task.id, attemptId: lease.attempt.id, status: finished.status,
        ...(errorCode ? { errorCode } : result) };
    } catch { throw candidateError('LEASE_COMPLETION_FAILED'); }
  }
  async function candidatesAll({ runId, limit = 100 }) {
    validLimit(limit);
    await assertRun(runId);
    const results = [];
    while (results.length < limit) {
      const result = await candidatesNext({ runId });
      if (!result) break;
      results.push(result);
    }
    return { runId, processed: results.length, limit, results };
  }
  async function candidatesList(input) {
    const result = await candidateRepository.listCandidates(input);
    return { ...result, candidates: result.candidates.map(({ fieldKeys, ...row }) => {
      const pendingFields = fieldKeys.filter((key) => !row.decisions?.[key] || row.decisions[key] === 'defer');
      const state = !row.action ? 'pending_review' : row.action === 'reject' ? 'rejected' : row.action === 'defer' ? 'deferred'
        : pendingFields.length ? 'partially_reviewed' : 'reviewed';
      return { ...row, state, pendingFields };
    }) };
  }
  async function documentarySearch(input) {
    const result = await candidateRepository.searchDocumentaryCandidates(input);
    const documentedLabel = (field) => field && ['parsed', 'text_preserved'].includes(field.readingState)
      && typeof field.text === 'string' && typeof field.value === 'string' && field.value.trim()
      ? { text: field.text, value: field.value, readingState: field.readingState } : null;
    const candidates = [];
    for (const row of result.candidates) {
      // Search locates occurrences; the existing source/manifest guards authorize
      // each result again before any documentary label leaves the host.
      const shown = await candidateShow({ candidateId: row.id }), payload = shown.candidate.payload;
      if (shown.documentaryApproval?.superseded) continue;
      candidates.push({ ...row, modelLabel: documentedLabel(payload.fields.modelLabel), versionLabel: documentedLabel(payload.fields.versionLabel),
        modelYear: payload.modelYear ?? null, market: payload.market ?? null, state: shown.state, latestReviewId: shown.latestReview?.id ?? null });
    }
    return { ...result, candidates };
  }
  async function candidateShow({ candidateId }) {
    const snapshot = await candidateRepository.getCandidate(candidateId);
    const prepared = await prepareCandidates({ extractionArtifactId: snapshot.batch.extraction_artifact_id, batchId: snapshot.batch.id, ...host() });
    const byd = isBydLayout(prepared.layout.layoutId);
    const toyota = prepared.layout.layoutId === TOYOTA_LAYOUT_ID;
    const documentary = isDocumentaryPolicy(prepared.output.policyVersion);
    if (documentary) {
      validateDocumentarySnapshot(prepared, snapshot, candidateId);
      if (!uuidSchema.safeParse(snapshot.batch.run_id).success) throw candidateError('DOCUMENTARY_BATCH_RUN_INVALID');
      const runs = await candidateRepository.getCreationRuns([snapshot.batch.run_id]);
      if (!runs.some((run) => run.id === snapshot.batch.run_id && run.operation === 'normalize' && run.status !== 'cancelled')) throw candidateError('DOCUMENTARY_BATCH_RUN_INVALID');
    }
    if (toyota) {
      const { candidate, batch } = snapshot, trusted = prepared.output.candidates[candidate.ordinal];
      const { candidates, ...report } = prepared.output;
      const same = (a, b) => a !== undefined && canonicalJson(a) === canonicalJson(b);
      if (!Number.isSafeInteger(candidate.ordinal) || !trusted || candidate.id !== candidateId || candidate.batch_id !== batch.id
        || !same(candidate.payload, trusted) || candidate.candidate_sha256 !== candidateHash(canonicalJson(trusted))
        || !same(candidate.locator, trusted.locator) || candidate.source_candidate_key !== trusted.id
        || batch.extraction_artifact_id !== prepared.extraction.id || !same(batch.identity, prepared.identity)
        || batch.batch_key !== prepared.batchKey || batch.output_sha256 !== candidateHash(canonicalJson(prepared.output))
        || batch.canonical_result_sha256 !== prepared.identity.canonicalResultSha256 || batch.staging_contract_version !== 1
        || !same(batch.adapter_descriptor, prepared.identity.adapterDescriptor) || batch.layout_descriptor_sha256 !== prepared.identity.layoutDescriptorSha256
        || batch.candidate_count !== candidates.length || !same(batch.report, report)) throw candidateError('CANDIDATE_INTEGRITY');
      if (!uuidSchema.safeParse(batch.run_id).success) throw candidateError('TOYOTA_BATCH_RUN_INVALID');
      const runs = await candidateRepository.getCreationRuns([batch.run_id]);
      if (!runs.some((run) => run.id === batch.run_id && run.operation === 'normalize' && run.status !== 'cancelled')) throw candidateError('TOYOTA_BATCH_RUN_INVALID');
    }
    if (prepared.source?.kind === 'manufacturer') {
      const requiredRuns = [[prepared.original.run_id, prepared.original.kind === 'derived' ? 'extract' : 'acquire'],
        [prepared.extraction.run_id, 'extract'], [snapshot.batch.run_id, 'normalize']];
      if (requiredRuns.some(([id]) => !uuidSchema.safeParse(id).success)) throw candidateError('CANDIDATE_INTEGRITY');
      const runs = new Map((await candidateRepository.getCreationRuns([...new Set(requiredRuns.map(([id]) => id))]))
        .map((run) => [run.id, run]));
      if (requiredRuns.some(([id, operation]) => !runs.has(id) || runs.get(id).operation !== operation
        || runs.get(id).status === 'cancelled')) throw candidateError('CANDIDATE_INTEGRITY');
    }
    return { candidate: snapshot.candidate, latestReview: snapshot.latestReview, reviewFields: snapshot.reviewFields,
      ...(documentary ? { documentaryApproval: prepared.documentaryApproval } : {}),
      layoutId: prepared.layout.layoutId, policyVersions: documentary ? [prepared.output.policyVersion] : toyota ? [TOYOTA_POLICY_VERSION] : byd ? [BYD_POLICY_VERSION] : prepared.layout.layoutId === MANUFACTURER_LAYOUT_ID ? [MANUFACTURER_POLICY_VERSION]
        : prepared.original.kind === 'local_submission' ? [WORKBOOK_POLICY_VERSION] : prepared.layout.layoutId === LAYOUT_ID
        ? [POLICY_VERSION, NUMERIC_POLICY_VERSION] : [NUMERIC_POLICY_VERSION],
      ...candidateReviewState(snapshot), contextEvidenceSuggestions: suggestedContextEvidence(prepared, snapshot.candidate.payload,
        toyota ? TOYOTA_POLICY_VERSION : byd ? BYD_POLICY_VERSION : prepared.layout.layoutId === MANUFACTURER_LAYOUT_ID ? MANUFACTURER_POLICY_VERSION : NUMERIC_POLICY_VERSION),
      ...(toyota ? { proposedIdentity: snapshot.candidate.payload.proposedIdentity,
        identityEvidenceSuggestions: suggestedToyotaIdentityEvidence(prepared, snapshot.candidate.payload),
        fieldCount: Object.keys(snapshot.candidate.payload.fields).length,
        promotableFieldCount: Object.values(snapshot.candidate.payload.fields).filter((field) => field.promotion === 'numeric').length,
        documentNotes: prepared.output.documentNotes,
        evidenceNeeded: ['Review MY26 → 2026 and Brazilian market jointly with this exact variant, engine and transmission'] } : {}),
      ...(byd || documentary ? { fieldCount: Object.keys(snapshot.candidate.payload.fields).length, promotableFieldCount: 0 } : {}),
      ...(prepared.layout.layoutId === MANUFACTURER_LAYOUT_ID ? { identityEvidenceSuggestions: suggestedManufacturerIdentityEvidence(prepared, snapshot.candidate.payload),
        fieldCount: Object.keys(snapshot.candidate.payload.fields).length, promotableFieldCount: Object.values(snapshot.candidate.payload.fields).filter((f) => f.promotion === 'numeric').length,
        evidenceNeeded: ['Explicit model year and sales market jointly linked to this variant, engine and transmission',
          ...(snapshot.candidate.payload.fields.thermalTorqueAt ? ['AT/MT torque applicability remains unresolved; defer both values'] : [])] } : {}) };
  }
  const reviewHost = (proposal) => ({ proposal, repository: silverReviewRepository, storage,
    descriptor: candidateDescriptor, extractorDescriptor });
  return { enqueueCandidates, candidatesNext, candidatesAll, candidatesList, candidateShow, documentaryPrepare, documentaryRegister, documentarySupersede, documentarySearch,
    reviewCheck: ({ proposal }) => checkReview(reviewHost(proposal)),
    reviewApply: ({ proposal }) => applyReview(reviewHost(proposal)) };
}
