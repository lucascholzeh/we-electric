import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { toyotaFixture } from '../../../scripts/fixtures/toyota.mjs';
import { canonicalJson, candidateHash, fieldMapping, validateReviewProposal, TOYOTA_POLICY_VERSION } from './contract.js';
import { adaptToyotaPdf, validateToyotaContract } from '../extraction/toyotaPdf.js';
import { validateExtractionOriginal } from '../extraction/persist.js';
import { prepareCandidateBatch, persistCandidateBatch } from './persist.js';
import { prepareSilverReview, applySilverReview, suggestedContextEvidence, suggestedToyotaIdentityEvidence } from './review.js';
import { createCandidateRuntime } from './runtime.js';
import { CandidateRepository } from '../candidateRepository.js';
import { SilverReviewRepository } from '../silverReviewRepository.js';
import { LOCAL_DATABASE_URL, LOCAL_SUPABASE_URL } from '../../localSafety.js';
import { main } from '../../../scripts/catalogo-local.mjs';

async function host(ordinal = 0, approve = false) {
  const f = await toyotaFixture(ordinal);
  const repository = { getExtractionLineage: vi.fn(async () => f), getToyotaPdfLineage: vi.fn(async () => f.sourceChain),
    getCandidate: vi.fn(async () => ({ candidate: f.candidate, batch: f.batch, latestReview: null, reviewFields: [] })),
    getReviewByKey: vi.fn(async () => null), getIdentitySnapshot: vi.fn(async () => ({ vehicle: null, family: null })),
    getObservations: vi.fn(async () => []), getEvidence: vi.fn(async () => []),
    getCreationRuns: vi.fn(async () => [...f.runs, { id: f.batch.run_id, operation: 'normalize', status: 'succeeded' }]),
    applyReview: vi.fn(async () => ({ reviewId: randomUUID() })), persistBatch: vi.fn(async () => ({ batchId: f.batch.id })) };
  const storage = { get: vi.fn(async ({ path }) => Buffer.from(f.objects.get(path))) };
  const c = f.candidate.payload;
  const proposal = { reviewKey: randomUUID(), candidateId: f.candidate.id, candidateSha256: f.candidate.candidate_sha256,
    policyVersion: TOYOTA_POLICY_VERSION, expectedPreviousReviewId: null, action: approve ? 'approve_fields' : 'defer',
    reason: 'Review the exact MY26 and Brazilian variant evidence together',
    identity: approve ? { vehicleId: randomUUID(), familyId: randomUUID(), expectedVehicle: null, expectedFamily: null,
      attributes: c.proposedIdentity, evidence: suggestedToyotaIdentityEvidence(f, c), reason: 'Joint identity accepted explicitly' } : null,
    fields: Object.entries(c.fields).map(([sourceFieldKey, source]) => approve && source.promotion === 'numeric'
      ? { sourceFieldKey, decision: 'approve', reason: 'Exact documentary numeric value and context', state: 'confirmed', value: source.value,
        context: structuredClone(source.context), contextEvidence: suggestedContextEvidence(f, c, TOYOTA_POLICY_VERSION)[sourceFieldKey], comparedObservationIds: [] }
      : { sourceFieldKey, decision: 'defer', reason: 'Documentary field retained' }) };
  return { ...f, repository, storage, proposal };
}

describe('Toyota pinned adapter and closed numeric contract', () => {
  it.each([[TOYOTA_POLICY_VERSION, 0], ['manufacturer-technical-pdf-v1', 1]])(
    'materializes proof in the correct transaction phase for %s', async (policyVersion, hostInserts) => {
      const proof = { id: randomUUID(), artifactId: randomUUID(), locator: '["result.pages[8].items[16]"]' };
      const client = { release: vi.fn(), query: vi.fn(async (sql) => ({ rows: sql.startsWith('SELECT artifact_id')
        ? [{ artifact_id: proof.artifactId, locator_kind: 'json_path', locator: proof.locator }] : [{ result: {} }] })) };
      const pool = { connect: vi.fn(async () => client), options: {
        connectionString: 'postgresql://catalogo_reviewer_local@127.0.0.1:15422/postgres', options: '-c role=catalogo_reviewer' } };
      await new SilverReviewRepository(pool).applyReview({ proposal: { policyVersion }, pendingEvidence: [proof] });
      const calls = client.query.mock.calls.map(([sql]) => sql);
      expect(calls.filter((sql) => sql.includes('INSERT INTO bronze.evidence'))).toHaveLength(hostInserts);
      expect(calls.some((sql) => sql.includes('catalogo_ops.apply_silver_review'))).toBe(true);
    });
  it('reproduces all four columns, 747 pins, 12 page fingerprints and 516 fields', async () => {
    const f = await host();
    expect(candidateHash(canonicalJson(f.layout))).toBe('b3f70ee815f5e5da9d0715a12e6878e0ddf782e2719e91ecf8840f0ebf0b2437');
    expect(f.layout.pageFingerprints).toHaveLength(12); expect(Object.keys(f.layout.items)).toHaveLength(747);
    expect(f.output.reconciliation).toEqual({ items: 4121, dispositions: { descriptor_reference: 747, whitespace: 1982, preserved_document_text: 1392 }, candidates: 4 });
    const numeric = [];
    for (const [ordinal, c] of f.output.candidates.entries()) {
      expect(Object.keys(c.fields)).toHaveLength(129);
      expect(Object.keys(c.fields).filter((key) => key.startsWith('equipment'))).toHaveLength(103);
      expect(c).toMatchObject({ subjectId: null, canonicalIdentity: null, modelYear: null, canonicalPropulsion: null, identityStatus: 'pending_review' });
      expect(c.proposedIdentity).toEqual(f.layout.blocks[ordinal].jointIdentity.attributes);
      expect(c.locator.anchor.itemIndexes).toEqual([25 + 2 * ordinal]);
      const fields = Object.values(c.fields).filter((field) => field.promotion === 'numeric');
      expect(fields).toHaveLength(8); numeric.push(...fields);
      expect(c.fields.kerbWeight.value).toBe(ordinal === 0 ? '1440' : '1420');
      expect(c.fields.fuelTankCapacity.value).toBe(ordinal === 0 ? '36' : '47');
      expect(c.fields.nominalEngineSize.value).toBe(ordinal === 0 ? '1.8' : '2.0');
      expect(c.fields.nominalEngineSize.sourceUnit).toBe('L');
      expect(c.fields.widthUnspecified).toMatchObject({ promotion: 'defer_only', domain: null, value: '1825' });
      expect(c.fields.electricPower).toMatchObject(ordinal ? { text: 'N/A', value: null, readingState: 'text_preserved' } : { text: '72 cv', value: '72' });
      expect(c.fields.thermalTorque.context).toMatchObject({ fuel: 'ethanol', qualifiers: { fuelCondition: '100%', component: 'thermal', engineSpeedRpm: ordinal ? '4400' : '3600', documentEdition: 'MY26' } });
      expect(c.fields.thermalPower.contextEvidence.fuel).not.toEqual(c.fields.compatibleFuelLabel.evidence);
      for (const [key, field] of Object.entries(c.fields)) expect(Boolean(fieldMapping(TOYOTA_POLICY_VERSION, f.layout.layoutId, key, c.locator.blockId))).toBe(field.promotion === 'numeric');
    }
    expect(numeric).toHaveLength(32);
    expect(new Set(numeric.map((field) => field.domain)).size).toBe(8);
    expect(f.output.documentNotes.historicalPbev).toMatchObject({ programYear: 2023, co2: { unit: null } });
    expect(f.output.documentNotes.historicalPbev.equivalentOccurrences).toHaveLength(7);
    expect(JSON.stringify(f.output.candidates)).not.toContain('XRV');
  });
  it.each(['column', 'kerb', 'power', 'fuel', 'year', 'coordinate', 'width'])('fails closed for mutated %s document or map', async (kind) => {
    const f = await host(), result = structuredClone(f.result), contract = structuredClone(f.layout);
    if (kind === 'column') contract.blocks[0].column = 1;
    if (kind === 'kerb') [result.pages[8].items[173], result.pages[8].items[175]] = [result.pages[8].items[175], result.pages[8].items[173]];
    if (kind === 'power') result.pages[8].items[45].str = '173 cv';
    if (kind === 'fuel') contract.blocks[0].thermalPowerFuel = ['9/57'];
    if (kind === 'year') result.pages[8].items[16].str = 'COROLLA CROSS MY23';
    if (kind === 'coordinate') result.pages[8].items[173].transform[4] += 1;
    if (kind === 'width') result.pages[8].items[173].width += 1;
    expect(() => adaptToyotaPdf({ result, contract, provenance: { sourceSha256: f.original.sha256, originalArtifactId: f.original.id, byteLength: Number(f.original.byte_length) } })).toThrow();
    if (kind === 'column' || kind === 'fuel') expect(() => validateToyotaContract(contract)).toThrow('TOYOTA_DESCRIPTOR_NOT_APPROVED');
  });
});

describe('Toyota source chain and candidate persistence', () => {
  it('replays the saved response, bridge, PDF and Firecrawl extraction without the original-kind bypass', async () => {
    const f = await host(), prepared = await prepareCandidateBatch({ ...f, extractionArtifactId: f.extraction.id });
    expect(prepared.output).toEqual(f.output); expect(prepared.batchKey).toBe(f.batch.batch_key);
    expect(f.storage.get).toHaveBeenCalledTimes(3);
    expect(() => validateExtractionOriginal(f.original, { originalArtifactId: f.original.id, inputSha256: f.original.sha256 })).toThrow('INVALID_ORIGINAL');
    const lease = { task: { id: randomUUID() } };
    await persistCandidateBatch({ ...f, lease, payload: { batchKey: prepared.batchKey, identity: prepared.identity } });
    expect(f.repository.persistBatch).toHaveBeenCalledWith(expect.objectContaining({ lease, output: f.output }));
  });
  it.each([
    ['grant', 'revoked_at', '2026-11-20T00:00:00Z'], ['source', 'retention_allowed', false], ['provider', 'terms', 'changed'],
    ['intent', 'status', 'prepared'], ['intent', 'response_authorization_id', randomUUID()], ['reservation', 'unit_kind', 'page'],
    ['reservation', 'request_contract_version', 1], ['reservation', 'status', 'released'], ['paidRequest', 'context', {}],
    ['acquisition', 'context', {}], ['response', 'storage_path', 'forged'], ['response', 'parent_id', randomUUID()],
    ['original', 'kind', 'original'], ['original', 'parent_id', randomUUID()], ['original', 'provenance_status', 'documented'],
    ['original', 'source_url', 'https://example.com/'], ['extraction', 'storage_path', 'forged'], ['extraction', 'parent_id', randomUUID()],
    ['derivation', 'bridge_key', 'f'.repeat(64)], ['derivation', 'manifest', {}], ['responseTask', 'status', 'cancelled'],
  ])('rejects forged %s.%s before persist', async (object, key, value) => {
    const f = await host(); f.sourceChain[object][key] = value;
    await expect(prepareCandidateBatch({ ...f, extractionArtifactId: f.extraction.id })).rejects.toBeDefined();
    expect(f.repository.persistBatch).not.toHaveBeenCalled();
  });
  it.each(['response', 'original', 'extraction'])('rejects corrupt %s bytes and cancelled creation runs', async (key) => {
    const f = await host(), path = f[key].storage_path;
    f.objects.set(path, Buffer.from('corrupt'));
    await expect(prepareCandidateBatch({ ...f, extractionArtifactId: f.extraction.id })).rejects.toBeDefined();
    const g = await host(); g.runs.find((run) => run.id === g[key].run_id).status = 'cancelled';
    await expect(prepareCandidateBatch({ ...g, extractionArtifactId: g.extraction.id })).rejects.toBeDefined();
  });
  it('locks the real B authorization before rereading the repository chain and rejects a changed post-lock context', async () => {
    const f = await host(), context = f.intent.record.context;
    const client = { release: vi.fn(), query: vi.fn(async (sql) => ({ rows: sql.includes('AS context')
      ? [{ task_id: f.intent.task_id, run_id: f.intent.run_id, context }]
      : sql.includes('AS "paidRequest"') ? [f.sourceChain] : [] })) };
    const pool = { options: { connectionString: LOCAL_DATABASE_URL }, connect: vi.fn(async () => client) };
    expect(await CandidateRepository.prototype.getToyotaPdfLineage.call({ pool }, f.extraction.id)).toEqual(f.sourceChain);
    expect(client.query.mock.calls.map(([sql]) => sql.trim().split('\n')[0])).toEqual([
      'BEGIN', "SELECT i.task_id,i.run_id,i.record->'context' AS context", 'SELECT catalogo_ops.lock_response_authorization($1,$2,$3)',
      'SELECT to_jsonb(e) AS extraction,to_jsonb(d) AS original,', 'COMMIT']);
    expect(client.query.mock.calls[2][1]).toEqual([f.intent.task_id, f.intent.run_id, context]);
    f.sourceChain.intent = { ...f.intent, record: { ...f.intent.record, context: {} } };
    await expect(CandidateRepository.prototype.getToyotaPdfLineage.call({ pool }, f.extraction.id)).rejects.toThrow('TOYOTA_SOURCE_CHAIN_INVALID');
    expect(client.query).toHaveBeenLastCalledWith('ROLLBACK');
  });
});

describe('Toyota joint identity and eight exact numeric approvals', () => {
  it.each([0, 1, 2, 3])('checks all 129 decisions for version %i read-only and applies only afterward', async (ordinal) => {
    const f = await host(ordinal, true), checked = await prepareSilverReview(f);
    expect(checked.summary.fields).toHaveLength(129);
    expect(checked.summary.fields.filter((field) => field.decision === 'approve')).toHaveLength(8);
    expect(checked.pendingEvidence.length).toBeGreaterThan(7);
    expect(f.repository.applyReview).not.toHaveBeenCalled();
    expect((await applySilverReview(f)).reviewId).toBeDefined();
    expect(f.repository.applyReview).toHaveBeenCalledOnce();
  });
  it.each(['market', 'modelYear', 'versionName', 'engineName', 'transmission', 'powertrain'])('rejects invented or detached identity %s', async (attribute) => {
    const f = await host(0, true);
    f.proposal.identity.attributes = { ...f.proposal.identity.attributes, [attribute]: attribute === 'modelYear' ? 2023 : attribute === 'versionName' ? 'XRV Hybrid' : 'forged' };
    await expect(prepareSilverReview(f)).rejects.toThrow('IDENTITY_EVIDENCE_REQUIRED');
  });
  it.each(['market', 'modelYear', 'versionName', 'engineName', 'transmission'])('requires the exact joint %s proof links', async (attribute) => {
    const f = await host(0, true); f.proposal.identity.evidence[attribute] = f.proposal.identity.evidence.familyName;
    if (attribute === 'modelYear') f.proposal.identity.evidence[attribute] = [randomUUID()];
    await expect(prepareSilverReview(f)).rejects.toThrow('IDENTITY_EVIDENCE_REQUIRED');
  });
  it.each(['value', 'fuel', 'rpm', 'fuelCondition', 'fuelEvidence', 'width', 'electric', 'historical', 'extraEvidence'])('rejects %s promotion forgery', async (kind) => {
    const f = await host(0, true), field = f.proposal.fields.find((entry) => entry.sourceFieldKey === 'thermalPower');
    if (kind === 'value') field.value = '173';
    if (kind === 'fuel') field.context.fuel = null;
    if (kind === 'rpm') field.context.qualifiers.engineSpeedRpm = '6600';
    if (kind === 'fuelCondition') field.context.qualifiers.fuelCondition = null;
    if (kind === 'fuelEvidence') field.contextEvidence.fuel = field.contextEvidence.unit;
    if (kind === 'extraEvidence') field.contextEvidence.unit.push(randomUUID());
    if (['width', 'electric', 'historical'].includes(kind)) field.sourceFieldKey = { width: 'widthUnspecified', electric: 'electricPower', historical: 'gasolineCity' }[kind];
    if (kind !== 'historical') f.proposal.fields = [field];
    await expect(prepareSilverReview(f)).rejects.toBeDefined();
  });
  it('permits defer/reject with null identity, enforces unique 129 decisions and forbids correction/conflict', async () => {
    const f = await host();
    await expect(prepareSilverReview(f)).resolves.toHaveProperty('summary.action', 'defer');
    f.proposal.action = 'reject'; f.proposal.fields.forEach((field) => { field.decision = 'reject'; });
    await expect(prepareSilverReview(f)).resolves.toHaveProperty('summary.action', 'reject');
    for (const proposal of [{ ...f.proposal, fields: [...f.proposal.fields, { ...f.proposal.fields[0], sourceFieldKey: '130th' }] },
      { ...f.proposal, fields: [f.proposal.fields[0], f.proposal.fields[0]] },
      ...['correct_fields', 'resolve_conflict'].map((action) => ({ ...f.proposal, action })),
      { ...f.proposal, reason: 'x'.repeat(1024 * 1024) }]) expect(() => validateReviewProposal(proposal)).toThrow('INVALID_REVIEW_PROPOSAL');
  });
  it('revalidates existing stored evidence against the exact incomplete three-artifact chain', async () => {
    const f = await host(0, true), checked = await prepareSilverReview(f), e = checked.pendingEvidence[0];
    const lineage = [f.extraction, f.original, f.response].map((a) => ({ artifactId: a.id, sourceId: a.source_id,
      sourceKey: a.source_id === f.source.id ? 'toyota' : 'firecrawl', artifactKind: a.kind, retentionAllowed: true,
      terms: a.usage_terms, usageTerms: a.usage_terms, provenanceStatus: 'incomplete' }));
    const row = { artifact: f.extraction, evidence: { id: e.id, artifact_id: e.artifactId, locator_kind: 'json_path', locator: e.locator }, lineage };
    f.repository.getEvidence.mockResolvedValue([row]);
    await expect(prepareSilverReview(f)).resolves.toHaveProperty('summary');
    row.lineage.pop(); await expect(prepareSilverReview(f)).rejects.toThrow('SOURCE_UNAUTHORIZED');
  });
  it('reports only Toyota policy, proposed joint identity, 129 fields, eight promotions and separate historical notes', async () => {
    const f = await host();
    const runtime = createCandidateRuntime({ candidateRepository: f.repository, prepareCandidates: async () => f });
    const shown = await runtime.candidateShow({ candidateId: f.candidate.id });
    expect(shown).toMatchObject({ policyVersions: [TOYOTA_POLICY_VERSION], proposedIdentity: f.layout.blocks[0].jointIdentity.attributes,
      fieldCount: 129, promotableFieldCount: 8, state: 'pending_review', documentNotes: f.output.documentNotes });
    expect(shown.identityEvidenceSuggestions.market).toHaveLength(1);
    expect(Object.keys(shown.contextEvidenceSuggestions)).toHaveLength(8);
  });
  it.each(['cancelled', 'missing', 'wrong-operation'])('refuses candidate-show evidence when the staging creation run is %s', async (state) => {
    const f = await host();
    f.repository.getCreationRuns.mockResolvedValue(state === 'missing' ? []
      : [{ id: f.batch.run_id, operation: state === 'wrong-operation' ? 'extract' : 'normalize', status: state === 'cancelled' ? 'cancelled' : 'succeeded' }]);
    const runtime = createCandidateRuntime({ candidateRepository: f.repository, prepareCandidates: async () => f });
    await expect(runtime.candidateShow({ candidateId: f.candidate.id })).rejects.toThrow('TOYOTA_BATCH_RUN_INVALID');
  });
  it.each(['payload', 'candidate-hash', 'ordinal', 'locator', 'source-key', 'batch-key', 'output-hash', 'identity', 'layout', 'report', 'extraction'])('refuses candidate-show for tampered %s', async (part) => {
    const f = await host();
    if (part === 'payload') f.candidate.payload.fields.thermalPower.value = '173';
    if (part === 'candidate-hash') f.candidate.candidate_sha256 = 'a'.repeat(64);
    if (part === 'ordinal') f.candidate.ordinal = 1;
    if (part === 'locator') f.candidate.locator = f.output.candidates[1].locator;
    if (part === 'source-key') f.candidate.source_candidate_key = 'forged';
    if (part === 'batch-key') f.batch.batch_key = 'a'.repeat(64);
    if (part === 'output-hash') f.batch.output_sha256 = 'a'.repeat(64);
    if (part === 'identity') f.batch.identity = { ...f.batch.identity, canonicalResultSha256: 'a'.repeat(64) };
    if (part === 'layout') f.batch.layout_descriptor_sha256 = 'a'.repeat(64);
    if (part === 'report') f.batch.report = {};
    if (part === 'extraction') f.batch.extraction_artifact_id = randomUUID();
    const runtime = createCandidateRuntime({ candidateRepository: f.repository, storage: f.storage, extractorDescriptor: f.extractorDescriptor });
    await expect(runtime.candidateShow({ candidateId: f.candidate.id })).rejects.toThrow('CANDIDATE_INTEGRITY');
  });
  it('executes enqueue, candidates, show, check and apply through the existing CLI with mocked DB and Storage', async () => {
    const f = await host(0, true), runId = randomUUID(), taskId = randomUUID(), attemptId = randomUUID();
    const queue = { createRun: vi.fn(async () => ({ id: runId })), enqueue: vi.fn(async () => ({ id: taskId })),
      claimTask: vi.fn(async () => ({ task: { id: taskId, run_id: runId, operation: 'normalize',
        payload: { batchKey: f.batch.batch_key, identity: f.identity } }, attempt: { id: attemptId }, token: randomUUID() })),
      finishTask: vi.fn(async () => ({ status: 'succeeded' })) };
    const end = vi.fn(), Pool = vi.fn(function (options) {
      this.options = options; this.end = end;
      this.query = vi.fn(async () => ({ rows: [{ operation: 'normalize', status: 'pending' }] }));
    });
    const deps = { environment: {}, loadLocalSettings: async () => ({ SUPABASE_SERVICE_ROLE_KEY: 'local-test' }),
      importConfig: async () => ({ config: { WE_ENV: 'local', DATABASE_URL: LOCAL_DATABASE_URL, SUPABASE_URL: LOCAL_SUPABASE_URL } }),
      loadLocalRoleOptions: vi.fn(async (role) => ({ connectionString: `postgresql://catalogo_${role}_local:local@127.0.0.1:15422/postgres`, options: `-c role=catalogo_${role}` })),
      importPg: async () => ({ default: { Pool } }), loadInventory: async () => ({}),
      importCandidates: async () => ({ CandidateRepository: function () { return f.repository; } }),
      importSilverReview: async () => ({ SilverReviewRepository: function () { return f.repository; } }),
      importAcquisition: async () => ({ ArtifactRepository: function () {}, PrivateLocalStorage: function () { return f.storage; } }),
      readProposal: async () => JSON.stringify(f.proposal),
      createRuntime: ({ pool }) => createCandidateRuntime({ pool, storage: f.storage, candidateRepository: f.repository,
        silverReviewRepository: f.repository, extractorDescriptor: f.extractorDescriptor, queue }) };
    expect(await main(['candidates-enqueue', f.extraction.id, 'toyota-offline'], deps)).toMatchObject({ runId, taskId, batchKey: f.batch.batch_key });
    expect((await main(['candidates', runId, '1'], deps)).results[0]).toMatchObject({ status: 'succeeded', batchId: f.batch.id });
    expect(await main(['candidate-show', f.candidate.id], deps)).toMatchObject({ fieldCount: 129, promotableFieldCount: 8 });
    expect(await main(['review-check', 'mock-proposal.json'], deps)).toMatchObject({ policyVersion: TOYOTA_POLICY_VERSION, action: 'approve_fields' });
    expect(f.repository.applyReview).not.toHaveBeenCalled();
    expect(await main(['review-apply', 'mock-proposal.json'], deps)).toHaveProperty('reviewId');
    expect(deps.loadLocalRoleOptions.mock.calls.map(([role]) => role)).toEqual(['ingest', 'ingest', 'ingest', 'reviewer', 'reviewer']);
    expect(end).toHaveBeenCalledTimes(5);
  });
});
