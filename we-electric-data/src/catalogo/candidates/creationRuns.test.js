import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { createCandidateRuntime } from './runtime.js';

function inspection(sourceKey) {
  const candidateId = randomUUID(), batchId = randomUUID();
  const model = sourceKey === 'chevrolet' ? 'TRAILBLAZER' : 'DOLPHIN';
  const fields = { modelLabel: { text: model, value: model, readingState: 'text_preserved' } };
  const original = { kind: 'original', run_id: randomUUID() }, extraction = { id: randomUUID(), run_id: randomUUID() };
  const batch = { id: batchId, run_id: randomUUID(), extraction_artifact_id: extraction.id };
  const source = { kind: 'manufacturer', source_key: sourceKey, retention_allowed: true, terms: 'Active private authority' };
  const prepared = { source, original, extraction, layout: { layoutId: 'manufacturer-lineage-boundary-fixture', edition: { value: null } },
    output: { policyVersion: 'manufacturer-documentary-v1' } };
  // This boundary fixture does not claim an approved layout: preparation is
  // injected so tests isolate the shared read-only run guard for any manufacturer.
  prepared.output.policyVersion = 'legacy-inspection-fixture';
  const candidate = { id: candidateId, batch_id: batchId, payload: { fields, modelYear: null, canonicalIdentity: null, subjectId: null,
    locator: { blockId: 'manufacturer-lineage-boundary-fixture' } } };
  const runs = [{ id: original.run_id, operation: 'acquire', status: 'succeeded' },
    { id: extraction.run_id, operation: 'extract', status: 'succeeded' }, { id: batch.run_id, operation: 'normalize', status: 'succeeded' }];
  const repository = { getCandidate: vi.fn(async () => ({ candidate, batch, latestReview: null, reviewFields: [] })),
    getCreationRuns: vi.fn(async () => runs), searchDocumentaryCandidates: vi.fn(async () => ({ candidates: [{ id: candidateId, sourceKey }], nextAfterId: null })) };
  return { prepared, batch, runs, repository, candidateId, runtime: createCandidateRuntime({ candidateRepository: repository,
    prepareCandidates: vi.fn(async () => prepared) }) };
}

describe.each(['chevrolet', 'byd'])('current %s creation runs before inspection and search labels', (sourceKey) => {
  it('checks acquire/extract/normalize IDs on an active source with read-only repository calls', async () => {
    const f = inspection(sourceKey);
    expect(f.prepared.source.retention_allowed).toBe(true);
    const shown = await f.runtime.candidateShow({ candidateId: f.candidateId });
    expect(shown.candidate.payload.fields.modelLabel.value).toBe(sourceKey === 'chevrolet' ? 'TRAILBLAZER' : 'DOLPHIN');
    expect(f.repository.getCreationRuns).toHaveBeenCalledWith(f.runs.map((run) => run.id));
    expect((await f.runtime.documentarySearch({ text: shown.candidate.payload.fields.modelLabel.value })).candidates).toHaveLength(1);
    expect(Object.keys(f.repository).sort()).toEqual(['getCandidate', 'getCreationRuns', 'searchDocumentaryCandidates']);
  });
  it.each(['acquire', 'extract', 'normalize'])('preserves a valid artifact when its %s run failed partially', async (operation) => {
    const f = inspection(sourceKey); f.runs.find((run) => run.operation === operation).status = 'failed';
    await expect(f.runtime.documentarySearch({ text: 'document' })).resolves.toMatchObject({ candidates: [{ id: f.candidateId }] });
  });
  for (const operation of ['acquire', 'extract', 'normalize']) it.each(['cancelled', 'missing', 'operationMismatch', 'invalidId'])(
    'blocks %s before labels for the ' + operation + ' run even when source retention remains active', async (change) => {
      const f = inspection(sourceKey), run = f.runs.find((entry) => entry.operation === operation);
      if (change === 'cancelled') run.status = 'cancelled';
      if (change === 'missing') f.runs.splice(f.runs.indexOf(run), 1);
      if (change === 'operationMismatch') run.operation = 'discover';
      if (change === 'invalidId') {
        if (operation === 'acquire') f.prepared.original.run_id = 'invalid';
        else if (operation === 'extract') f.prepared.extraction.run_id = 'invalid';
        else f.batch.run_id = 'invalid';
      }
      expect(f.prepared.source.retention_allowed).toBe(true);
      await expect(f.runtime.candidateShow({ candidateId: f.candidateId })).rejects.toThrow('CANDIDATE_INTEGRITY');
      await expect(f.runtime.documentarySearch({ text: 'document' })).rejects.toThrow('CANDIDATE_INTEGRITY');
    });
});
