import { describe, expect, it, vi } from 'vitest';
import { vwFixture } from '../../../scripts/fixtures/vw.mjs';
import { fiatFixture } from '../../../scripts/fixtures/fiat.mjs';
import { CandidateRepository } from '../candidateRepository.js';
import { createCandidateRuntime } from './runtime.js';
import { canonicalJson, candidateHash, candidateIdentity } from './contract.js';
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const hash = (value) => candidateHash(canonicalJson(value));
const search = (query, input) => CandidateRepository.prototype.searchDocumentaryCandidates.call({ pool: { query } }, input);

describe('private documentary search query', () => {
  it.each(['Fox', 'Pulse', "' OR true --", '%', '_', String.raw`a\b`])('binds literal text %s and returns only occurrence identifiers', async (text) => {
    const rows = [{ id: id(1), batchId: id(9), ordinal: 0, sourceKey: 'volkswagen' }];
    const query = vi.fn(async () => ({ rows }));
    expect(await search(query, { text })).toEqual({ text, sourceKey: null, candidates: rows, nextAfterId: null });
    const [sql, params] = query.mock.calls[0];
    expect(params).toEqual([text, null, null, 51]);
    expect(sql).toContain("strpos(lower(COALESCE(field.value->>'text','')),lower($1::text))>0");
    expect(sql).toContain("strpos(lower(COALESCE(field.value->>'value','')),lower($1::text))>0");
    expect(sql).not.toMatch(/\bILIKE\b|\bLIKE\b|storage_path/i);
    expect(sql).toContain("s.kind='manufacturer' AND s.retention_allowed=true");
    expect(sql).toContain('o.usage_terms=s.terms AND e.usage_terms=s.terms');
    expect(sql).toContain('LEFT JOIN catalogo_ops.documentary_batch_manifests d ON d.batch_id=b.id');
    expect(sql).toContain("COALESCE(b.report->>'policyVersion','') NOT IN ('fiat-manufacturer-documentary-v1','manufacturer-documentary-v1') OR d.is_active");
  });
  it('validates manufacturer source separately and binds the exact source filter', async () => {
    const query = vi.fn(async (sql) => ({ rows: sql.startsWith('SELECT id FROM bronze.sources') ? [{ id: id(3) }] : [] }));
    expect(await search(query, { text: 'Fox', sourceKey: 'volkswagen' })).toMatchObject({ candidates: [], nextAfterId: null });
    expect(query.mock.calls[0][1]).toEqual(['volkswagen']);
    expect(query.mock.calls[1][1]).toEqual(['Fox', 'volkswagen', null, 51]);
    query.mockResolvedValue({ rows: [] });
    await expect(search(query, { text: 'Fox', sourceKey: 'unknown_manufacturer' })).rejects.toThrow('UNKNOWN_SOURCE');
  });
  it.each([{ text: '' }, { text: ' ' }, { text: 'x'.repeat(201) }, { text: 'Fox', sourceKey: 'vw;DROP' },
    { text: 'Fox', sourceKey: '' }, { text: 'Fox', afterId: 'wrong' }, { text: 'Fox', limit: 0 },
    { text: 'Fox', limit: 51 }, { text: 'Fox', limit: 1.5 }])('rejects invalid input before SQL: %j', async (input) => {
    const query = vi.fn(); await expect(search(query, input)).rejects.toThrow('INVALID_CANDIDATE_INPUT'); expect(query).not.toHaveBeenCalled();
  });
  it('pages stably by UUID with a real next cursor and no duplicates', async () => {
    const rows = Array.from({ length: 5 }, (_, i) => ({ id: id(i + 1), sourceKey: 'fiat_stellantis' }));
    const query = vi.fn(async (_sql, params) => ({ rows: rows.filter((row) => !params[2] || row.id > params[2]).slice(0, params[3]) }));
    const first = await search(query, { text: 'Pulse', limit: 2 });
    expect(await search(query, { text: 'Pulse', limit: 2 })).toEqual(first);
    const second = await search(query, { text: 'Pulse', limit: 2, afterId: first.nextAfterId });
    const third = await search(query, { text: 'Pulse', limit: 2, afterId: second.nextAfterId });
    expect(first.nextAfterId).toBe(id(2)); expect(second.nextAfterId).toBe(id(4)); expect(third.nextAfterId).toBeNull();
    expect([...first.candidates, ...second.candidates, ...third.candidates].map((row) => row.id)).toEqual(rows.map((row) => row.id));
    expect(query.mock.calls.every(([sql]) => sql.includes('ORDER BY c.id LIMIT $4'))).toBe(true);
  });
});

async function inspectionHost() {
  const snapshots = new Map(), preparations = new Map(), records = [];
  for (const [name, f] of [['fox', await vwFixture()], ['pulse', await fiatFixture()]]) {
    const layout = f.contract, s = layout.source, extraction = { id: s.extractionArtifactId, sha256: s.extractionSha256, run_id: id(name === 'fox' ? 22 : 23) };
    const descriptor = { ...layout.adapter, contract: layout }, identity = candidateIdentity({ extraction, result: f.result, descriptor, layout });
    const { candidates, ...report } = f.output;
    const batch = { id: id(name === 'fox' ? 10 : 11), run_id: id(20), extraction_artifact_id: extraction.id, identity,
      batch_key: hash(identity), output_sha256: hash(f.output), canonical_result_sha256: identity.canonicalResultSha256,
      staging_contract_version: 1, adapter_descriptor: descriptor, layout_descriptor_sha256: hash(layout), candidate_count: candidates.length, report };
    preparations.set(extraction.id, { layout, extraction, identity, batchKey: batch.batch_key, output: f.output,
      source: { kind: 'manufacturer', source_key: name === 'fox' ? 'volkswagen' : 'fiat_stellantis', retention_allowed: true },
      original: { kind: name === 'fox' ? 'original' : 'derived', run_id: id(name === 'fox' ? 21 : 23) } });
    for (const [ordinal, payload] of candidates.entries()) {
      const candidate = { id: id(name === 'fox' ? 1 : ordinal + 2), batch_id: batch.id, ordinal, payload,
        locator: payload.locator, source_candidate_key: payload.id, candidate_sha256: hash(payload) };
      snapshots.set(candidate.id, { candidate, batch, latestReview: { id: id(30), action: 'defer' }, reviewFields: [] });
      records.push({ id: candidate.id, batchId: batch.id, ordinal, sourceKey: name === 'fox' ? 'volkswagen' : 'fiat_stellantis' });
    }
  }
  const repository = { searchDocumentaryCandidates: vi.fn(async ({ text }) => ({ text, sourceKey: null,
    candidates: text === 'Fox' ? records.slice(0, 1) : text === 'Pulse' ? records.slice(1) : [], nextAfterId: null })),
    getCandidate: vi.fn(async (candidateId) => snapshots.get(candidateId)),
    getCreationRuns: vi.fn(async (ids) => ids.map((runId) => ({ id: runId,
      operation: runId === id(20) ? 'normalize' : runId === id(21) ? 'acquire' : 'extract', status: 'succeeded' }))) };
  // Boundary: existing candidateShow invokes its preparation/authority guard for
  // every selected ID. We inject preparation, and separately assert fail-closed.
  const prepareCandidates = vi.fn(async ({ extractionArtifactId }) => preparations.get(extractionArtifactId));
  return { repository, prepareCandidates, runtime: createCandidateRuntime({ candidateRepository: repository, prepareCandidates }) };
}

describe('search reuses current candidate inspection before exposing labels', () => {
  it('finds Fox and distinct Pulse occurrences from documentary labels and preserves unknown identity', async () => {
    const f = await inspectionHost(), fox = await f.runtime.documentarySearch({ text: 'Fox' });
    expect(fox.candidates).toHaveLength(1);
    expect(fox.candidates[0]).toMatchObject({ id: id(1), sourceKey: 'volkswagen', modelLabel: { value: 'Fox 1.6l\nTotal Flex', readingState: 'text_preserved' },
      versionLabel: null, modelYear: null, market: null, state: 'deferred', latestReviewId: id(30) });
    const pulse = await f.runtime.documentarySearch({ text: 'Pulse' });
    expect(pulse.candidates.map((row) => row.versionLabel.value)).toEqual(['Audace', 'Impetus']);
    expect(new Set(pulse.candidates.map((row) => row.id)).size).toBe(2);
    expect(await f.runtime.documentarySearch({ text: 'Pulse' })).toEqual(pulse);
    expect(f.prepareCandidates).toHaveBeenCalledTimes(5);
    expect((await f.runtime.documentarySearch({ text: 'absent' })).candidates).toEqual([]);
  });
  it('returns no excerpts when current source approval or normalization run is unavailable', async () => {
    const f = await inspectionHost();
    f.prepareCandidates.mockRejectedValueOnce(Object.assign(new Error('SOURCE_UNAUTHORIZED'), { code: 'SOURCE_UNAUTHORIZED' }));
    await expect(f.runtime.documentarySearch({ text: 'Fox' })).rejects.toThrow('SOURCE_UNAUTHORIZED');
    f.repository.getCreationRuns.mockResolvedValue([{ id: id(20), operation: 'normalize', status: 'cancelled' }]);
    await expect(f.runtime.documentarySearch({ text: 'Fox' })).rejects.toThrow('DOCUMENTARY_BATCH_RUN_INVALID');
    expect(Object.keys(f.repository).sort()).toEqual(['getCandidate', 'getCreationRuns', 'searchDocumentaryCandidates']);
  });
});
