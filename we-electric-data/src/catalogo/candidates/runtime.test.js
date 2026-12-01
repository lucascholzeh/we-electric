import { randomUUID } from 'node:crypto';
import { describe, it, expect, vi } from 'vitest';
import { createCandidateRuntime, candidateReviewState } from './runtime.js';
import { CandidateRepository } from '../candidateRepository.js';
import { manufacturerFixture } from '../../../scripts/fixtures/manufacturer.mjs';

describe('candidate runtime technical completion and semantic inspection', () => {
  it('shows manufacturer policy, 60 fields and descriptor evidence without offering INMETRO', async () => {
    const f = await manufacturerFixture();
    f.batch.run_id = randomUUID();
    const runtime = createCandidateRuntime({ candidateRepository: { getCandidate: async () => ({ candidate: f.candidate, batch: f.batch, reviewFields: [], latestReview: null }),
      getCreationRuns: async () => [{ id: f.original.run_id, operation: 'acquire', status: 'succeeded' },
        { id: f.extraction.run_id, operation: 'extract', status: 'succeeded' }, { id: f.batch.run_id, operation: 'normalize', status: 'succeeded' }] },
      prepareCandidates: async () => f });
    const shown = await runtime.candidateShow({ candidateId: f.candidate.id });
    expect(shown.policyVersions).toEqual(['manufacturer-technical-pdf-v1']);
    expect(shown.fieldCount).toBe(60); expect(shown.promotableFieldCount).toBe(22);
    expect(shown.identityEvidenceSuggestions.brandName).toHaveLength(1); expect(shown.identityEvidenceSuggestions.modelYear).toBeUndefined();
    expect(shown.contextEvidenceSuggestions.thermalPower.engineSpeedRpm).toHaveLength(1);
    expect(shown.evidenceNeeded).toHaveLength(2);
  });
  it.each([
    [null, {}, 'pending_review', ['a', 'b']],
    ['defer', {}, 'deferred', ['a', 'b']],
    ['reject', { a: 'reject', b: 'reject' }, 'rejected', []],
    ['approve_fields', { a: 'approve', b: 'defer' }, 'partially_reviewed', ['b']],
    ['approve_fields', { a: 'approve', b: 'reject' }, 'reviewed', []],
  ])('derives %s with field pending status', async (action, decisions, state, pendingFields) => {
    const snapshot = { candidate: { payload: { fields: { a: {}, b: {} } } }, latestReview: action ? { action } : null,
      reviewFields: Object.entries(decisions).map(([source_field_key, decision]) => ({ source_field_key, decision })) };
    expect(candidateReviewState(snapshot)).toEqual({ state, pendingFields });
    const repository = { listCandidates: vi.fn(async () => ({ candidates: [{ action, fieldKeys: ['a', 'b'], decisions }] })) };
    const runtime = createCandidateRuntime({ candidateRepository: repository });
    expect((await runtime.candidatesList({})).candidates[0]).toMatchObject({ state, pendingFields });
    expect((await runtime.candidatesList({})).candidates[0]).not.toHaveProperty('fieldKeys');
  });
  it('completes normalize independently of human review and returns durable batch identifiers', async () => {
    const runId = randomUUID(), taskId = randomUUID(), attemptId = randomUUID(), batchId = randomUUID();
    const pool = { query: vi.fn(async () => ({ rows: [{ operation: 'normalize', status: 'pending' }] })) };
    const queue = { claimTask: vi.fn(async () => ({ task: { id: taskId, run_id: runId, operation: 'normalize', payload: {} }, attempt: { id: attemptId }, token: 'live' })),
      finishTask: vi.fn(async () => ({ status: 'succeeded' })) };
    const persist = vi.fn(async () => ({ batchId, candidateCount: 448, reused: false }));
    const runtime = createCandidateRuntime({ pool, queue, persistCandidates: persist });
    expect(await runtime.candidatesNext({ runId })).toMatchObject({ batchId, candidateCount: 448, status: 'succeeded' });
    expect(queue.finishTask).toHaveBeenCalledWith(pool, { taskId, attemptId, token: 'live', requiredRunOperation: 'normalize' });
  });
  it('refuses dispatch of an extract task claimed under normalize and records diagnostic failure', async () => {
    const runId = randomUUID(), persist = vi.fn();
    const pool = { query: vi.fn(async () => ({ rows: [{ operation: 'normalize', status: 'pending' }] })) };
    const queue = { claimTask: vi.fn(async () => ({ task: { id: 't', run_id: runId, operation: 'extract' }, attempt: { id: 'a' }, token: 'live' })),
      finishTask: vi.fn(async () => ({ status: 'pending' })) };
    const runtime = createCandidateRuntime({ pool, queue, persistCandidates: persist });
    expect(await runtime.candidatesNext({ runId })).toMatchObject({ errorCode: 'INVALID_CANDIDATE_TASK' });
    expect(persist).not.toHaveBeenCalled();
    expect(queue.finishTask).toHaveBeenCalledWith(pool, expect.objectContaining({ requiredRunOperation: 'normalize', errorCode: 'INVALID_CANDIDATE_TASK' }));
  });
  it('run summary joins task batch keys so reused batches count for another run', async () => {
    const query = vi.fn(async () => ({ rows: [{ fieldKeys: ['a', 'b'], action: 'defer', decisions: { a: 'reject' } }] }));
    const summary = await CandidateRepository.prototype.runSummary.call({ pool: { query } }, 'run');
    expect(summary).toEqual({ candidateCount: 1, pendingFieldCount: 1, states: { pending_review: 0, deferred: 1, rejected: 0, partially_reviewed: 0, reviewed: 0 } });
    expect(query.mock.calls[0][0]).toContain("t.payload->>'batchKey'=b.batch_key");
  });
});

