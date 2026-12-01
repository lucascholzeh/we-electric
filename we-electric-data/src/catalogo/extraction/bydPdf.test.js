import { describe, it, expect, vi } from 'vitest';
import { bydFixture } from '../../../scripts/fixtures/byd.mjs';
import { adaptBydPdf, BYD_LAYOUT_HASHES, BYD_POLICY_VERSION } from './bydPdf.js';
import { canonicalJson, extractionHash } from './persist.js';
import { prepareCandidateBatch, persistCandidateBatch } from '../candidates/persist.js';
import { prepareSilverReview, applySilverReview } from '../candidates/review.js';
import { validateReviewProposal, MANUFACTURER_POLICY_VERSION } from '../candidates/contract.js';
import { createCandidateRuntime } from '../candidates/runtime.js';

function host(f) {
  f.batch.run_id ??= '00000000-0000-4000-8000-000000000001';
  const repository = { getExtractionLineage: vi.fn(async () => f), persistBatch: vi.fn(async () => ({ batchId: f.batch.id })),
    getCandidate: vi.fn(async () => ({ candidate: f.candidate, batch: f.batch, latestReview: null, reviewFields: [] })),
    getReviewByKey: vi.fn(async () => null), getEvidence: vi.fn(async () => []), applyReview: vi.fn(async () => ({ applied: true })),
    getCreationRuns: vi.fn(async (ids) => ids.map((id) => ({ id, operation: id === f.batch.run_id ? 'normalize' : id === f.original.run_id ? 'acquire' : 'extract', status: 'pending' }))) };
  const storage = { get: vi.fn(async ({ path }) => f.objects.get(path)) };
  return { repository, storage, extractorDescriptor: f.extractorDescriptor };
}
const provenance = (f) => ({ sourceSha256: f.original.sha256, originalArtifactId: f.original.id, byteLength: Number(f.original.byte_length) });
const proposal = (f) => ({ reviewKey: 'offline-byd-review', candidateId: f.candidate.id, candidateSha256: f.candidate.candidate_sha256,
  policyVersion: BYD_POLICY_VERSION, expectedPreviousReviewId: null, action: 'defer', reason: 'Documentary evidence; model year unknown', identity: null,
  fields: Object.keys(f.candidate.payload.fields).map((sourceFieldKey) => ({ sourceFieldKey, decision: 'defer', reason: 'Keep private pending review' })) });

describe('BYD closed documentary adapter', () => {
  it.each(['dolphin', 'king'])('pins %s maps, fingerprints, complete fields and unique item classifications', async (name) => {
    const f = await bydFixture(name), expected = name === 'dolphin' ? [90] : [110, 110];
    expect(extractionHash(canonicalJson(f.layout))).toBe(BYD_LAYOUT_HASHES[f.layout.layoutId]);
    expect(f.output.candidates.map((candidate) => Object.keys(candidate.fields).length)).toEqual(expected);
    expect(f.output.candidates.map((candidate) => Object.values(candidate.fields).filter((field) => field.readingState === 'parsed').length)).toEqual(name === 'dolphin' ? [17] : [18, 18]);
    expect(f.output.reconciliation.items).toBe(name === 'dolphin' ? 210 : 285);
    expect(f.output.reconciliation.dispositions.unclassified).toBeUndefined();
    expect(new Set(f.output.pages.flatMap((page) => page.items.map((item) => `${page.pageNumber}/${item.itemIndex}`))).size).toBe(f.output.reconciliation.items);
    for (const candidate of f.output.candidates) {
      expect(candidate).toMatchObject({ modelYear: null, canonicalIdentity: null, subjectId: null, canonicalPropulsion: null, identityStatus: 'pending_review' });
      expect(Object.values(candidate.fields).every((field) => field.promotion === 'defer_only' && field.domain === null)).toBe(true);
    }
    expect((await prepareCandidateBatch({ extractionArtifactId: f.extraction.id, ...host(f) })).output).toEqual(f.output);
  });
  it('preserves electric/combined power, AC/DC, cycles, lexical precision, bounds and version columns', async () => {
    const d = (await bydFixture()).output.candidates[0].fields;
    const [gl, gs] = (await bydFixture('king')).output.candidates.map((c) => c.fields);
    expect([d.electricVehiclePower.value, d.electricVehicleTorque.value, d.tractionBatteryCapacity.value]).toEqual(['95', '180', '44.9']);
    expect([d.acChargingPower.value, d.dcChargingPower.value]).toEqual(['6.6', '60']);
    expect(d.acChargingPower.text).toBe('6,6 kW (AC) | 60 kW (DC)\n');
    expect(d.dcChargingPower.context.qualifiers.chargingMode).toBe('DC');
    expect([gl.versionLabel.value, gs.versionLabel.value]).toEqual(['GL', 'GS']);
    expect([gl.combinedPower.value, gs.combinedPower.value, gl.combinedTorque.value, gs.combinedTorque.value]).toEqual(['209', '235', '316', '325']);
    expect([gl.electricRange.value, gs.electricRange.value, gl.combinedRange.value, gs.combinedRange.value]).toEqual(['35', '78', '1175', '1200']);
    expect(gl.electricRange.context).toMatchObject({ unit: 'km', cycle: 'PBEV', qualifiers: { bound: 'até', column: 'GL', scope: 'variant_column' } });
    expect(gs.combinedRange.context.cycle).toBe('NEDC');
    expect([gl.acChargingPower.value, gs.acChargingPower.value, gl.tractionBatteryCapacity.value, gs.tractionBatteryCapacity.value]).toEqual(['3.3', '6.6', '8.3', '18.3']);
    expect(d.wheelbase.value).toBe('2.70'); expect(gl.height.value).toBe('1.50');
    expect(d.energyConsumption.context.unit).toBe('Mj/km'); expect(gl.combinedTorque.context.unit).toBe('N.m'); expect(d.topSpeed.context.unit).toBe('Km/h');
    expect(d).not.toHaveProperty('versionLabel'); expect(d).not.toHaveProperty('combinedRange');
    for (const fields of [d, gl, gs]) for (const forbidden of ['modelYear', 'battery12vCapacity', 'thermalPower', 'equivalentElectricConsumption']) expect(fields).not.toHaveProperty(forbidden);
  });
  it('keeps equipment markers, multi-item USB/ADAS/VTOL, duplicate Isofix, guarantees and palette applicability', async () => {
    const d = (await bydFixture()).output.candidates[0].fields;
    const [gl, gs] = (await bydFixture('king')).output.candidates.map((c) => c.fields);
    expect(d.usbPorts.evidence[0].itemIndexes).toEqual([37, 38, 39]); expect(gl.usbPorts.evidence[0].itemIndexes).toEqual([36, 37, 38]);
    expect(gl.usbPorts.text).toContain('Traseira: 1 Tipo C + 1 Tipo A');
    expect(gl.vehicleDischarge.evidence[0].itemIndexes).toEqual([16, 17, 18]);
    expect(gl.childSeatFixingFirst.evidence).not.toEqual(gl.childSeatFixingSecond.evidence);
    expect(gl.childSeatFixingFirst.diagnostics).toContain('DUPLICATE_DOCUMENT_ROW');
    expect(gl.privateVehicleWarranty.value).toBe('6 anos ou 200.000km\n'); expect(gl.bladeWarranty.value).toBe('8 anos ou 200.000km');
    expect(gl.usbPorts.context.qualifiers.scope).toBe('shared_cell');
    expect(gs.exteriorPalette.context.qualifiers.scope).toBe('document_palette'); expect(gs.exteriorPalette.diagnostics).toContain('VARIANT_PALETTE_UNASSIGNED');
    expect(gs.manufacturingLocation.value).toContain('FABRICADO NO BRASIL');
    for (const key of ['adaptiveCruise', 'intelligentCruise', 'forwardCollision', 'laneChange', 'laneKeeping', 'blindSpot', 'emergencyBraking']) {
      expect([gl[key].value.trim(), gs[key].value.trim()]).toEqual(['-', '●']);
      expect(gl[key].text).toBe(gs[key].text);
      expect(gl[key].evidence[0].itemIndexes).toHaveLength(3);
    }
    expect(d.socket12v.promotion).toBe('defer_only');
  });
  it.each(['version', 'label', 'transform', 'order', 'hash', 'unit', 'scope', 'context', 'domain', 'equipment', 'source'])('rejects entire altered %s', async (kind) => {
    const f = await bydFixture('king');
    if (kind === 'version') f.layout.blocks[0].fields.versionLabel.normalization.expectedValue = 'GS';
    if (kind === 'label') f.result.pages[1].items[3].str = 'GS | GL';
    if (kind === 'transform') f.result.pages[1].items[50].transform[4] += 1;
    if (kind === 'order') [f.result.pages[1].items[50], f.result.pages[1].items[51]] = [f.result.pages[1].items[51], f.result.pages[1].items[50]];
    if (kind === 'hash') f.layout.pageFingerprints[0].sha256 = 'a'.repeat(64);
    if (kind === 'unit') f.layout.blocks[0].fields.combinedPower.unit = 'kW';
    if (kind === 'scope') f.layout.blocks[0].fields.usbPorts.qualifiers.scope = 'variant_column';
    if (kind === 'context') f.layout.blocks[0].fields.electricRange.qualifiers.cycle = 'NEDC';
    if (kind === 'domain') f.layout.blocks[0].fields.combinedPower.domain = 'power';
    if (kind === 'equipment') f.result.pages[4].items[39].str = '●';
    if (kind === 'source') f.original.sha256 = 'b'.repeat(64);
    expect(() => adaptBydPdf({ result: f.result, contract: f.layout, provenance: provenance(f) })).toThrow();
  });
  it.each(['source-kind', 'source-key', 'source-id', 'parent', 'child-id', 'original-bytes', 'utf8', 'descriptor'])('blocks changed host %s before persisting a batch', async (kind) => {
    const f = await bydFixture(); const args = host(f);
    if (kind === 'source-kind') f.source.kind = 'inmetro';
    if (kind === 'source-key') f.source.source_key = 'chevrolet';
    if (kind === 'source-id') f.source.id = f.extraction.id;
    if (kind === 'parent') f.extraction.parent_id = f.extraction.id;
    if (kind === 'child-id') f.extraction.id = f.original.id;
    if (kind === 'original-bytes') f.objects.set(f.original.storage_path, Buffer.from('corrupt'));
    if (kind === 'descriptor') args.descriptor = { ...f.descriptor, name: 'manufacturer-pdf-candidates' };
    if (kind === 'utf8') { const bytes = Buffer.from([0xff]); f.objects.set(f.extraction.storage_path, bytes); f.extraction.sha256 = extractionHash(bytes); f.extraction.byte_length = 1; }
    await expect(persistCandidateBatch({ ...args, lease: {}, payload: { batchKey: f.batch.batch_key, identity: f.identity } })).rejects.toThrow();
    expect(args.repository.persistBatch).not.toHaveBeenCalled();
  });
});

describe('BYD documentary review and existing CLI runtime', () => {
  it.each(['__proto__', 'constructor', 'toString', 'hasOwnProperty'])('rejects inherited field %s before check/apply can succeed', async (key) => {
    const f = await bydFixture(), args = host(f), request = proposal(f);
    request.fields = [{ sourceFieldKey: key, decision: 'defer', reason: 'Unknown own field' }];
    await expect(prepareSilverReview({ ...args, proposal: request })).rejects.toThrow('INVALID_REVIEW_PROPOSAL');
    await expect(applySilverReview({ ...args, proposal: request })).rejects.toThrow('INVALID_REVIEW_PROPOSAL');
    expect(args.repository.applyReview).not.toHaveBeenCalled();
  });
  it.each(['original', 'extraction', 'batch'])('rejects cancelled %s creation run before fresh and idempotent check/apply', async (kind) => {
    const f = await bydFixture(), args = host(f), request = proposal(f);
    const cancelled = kind === 'batch' ? f.batch.run_id : f[kind].run_id;
    args.repository.getCreationRuns.mockImplementation(async (ids) => ids.map((id) => ({ id, operation: id === f.batch.run_id ? 'normalize' : 'extract', status: id === cancelled ? 'cancelled' : 'pending' })));
    for (const reused of [false, true]) {
      args.repository.getReviewByKey.mockResolvedValue(reused ? { proposal_sha256: extractionHash(canonicalJson(request)), candidate_id: f.candidate.id } : null);
      await expect(prepareSilverReview({ ...args, proposal: request })).rejects.toThrow(kind === 'batch' ? 'BYD_BATCH_RUN_INVALID' : 'BYD_SOURCE_RUN_INVALID');
      await expect(applySilverReview({ ...args, proposal: request })).rejects.toThrow();
    }
    expect(args.repository.applyReview).not.toHaveBeenCalled();
  });
  it('uses existing enqueue/normalize entrypoints and persists only the complete host-verified batch', async () => {
    const f = await bydFixture('king'), args = host(f), runId = '00000000-0000-4000-8000-000000000001';
    const taskId = '00000000-0000-4000-8000-000000000002';
    const queue = { createRun: vi.fn(async () => ({ id: runId })), enqueue: vi.fn(async () => ({ id: taskId })),
      claimTask: vi.fn(async () => ({ task: { id: taskId, run_id: runId, operation: 'normalize', payload: { batchKey: f.batch.batch_key, identity: f.identity } },
        attempt: { id: taskId }, token: taskId })), finishTask: vi.fn(async () => ({ status: 'succeeded' })) };
    const pool = { query: vi.fn(async () => ({ rows: [{ operation: 'normalize', status: 'pending' }] })) };
    const runtime = createCandidateRuntime({ pool, queue, storage: args.storage, candidateRepository: args.repository, extractorDescriptor: f.extractorDescriptor });
    expect(await runtime.enqueueCandidates({ extractionArtifactId: f.extraction.id, runKey: 'offline-byd' })).toMatchObject({ runId, taskId, batchKey: f.batch.batch_key });
    expect(queue.enqueue).toHaveBeenCalledWith(pool, { runId, operation: 'normalize', idempotencyKey: f.batch.batch_key, payload: { batchKey: f.batch.batch_key, identity: f.identity } });
    expect(await runtime.candidatesNext({ runId })).toMatchObject({ status: 'succeeded', batchId: f.batch.id });
    expect(args.repository.persistBatch).toHaveBeenCalledWith(expect.objectContaining({ identity: f.identity, output: f.output }));
  });
  it.each([['dolphin', 0, 90], ['king', 0, 110], ['king', 1, 110]])('checks and applies all %s ordinal%i fields atomically (%i)', async (name, ordinal, count) => {
    const f = await bydFixture(name, ordinal), args = host(f), request = proposal(f);
    expect(validateReviewProposal(request)).toBe(request);
    const checked = await prepareSilverReview({ ...args, proposal: request });
    expect(checked.summary.fields).toHaveLength(count); expect(checked.summary.identity).toBeNull(); expect(checked.pendingEvidence).toEqual([]);
    await applySilverReview({ ...args, proposal: request }); expect(args.repository.applyReview).toHaveBeenCalledOnce();
    const runtime = createCandidateRuntime({ candidateRepository: args.repository, storage: args.storage, extractorDescriptor: f.extractorDescriptor });
    const shown = await runtime.candidateShow({ candidateId: f.candidate.id });
    expect(shown.policyVersions).toEqual([BYD_POLICY_VERSION]); expect(shown.fieldCount).toBe(count); expect(shown.promotableFieldCount).toBe(0);
    expect(shown.candidate.payload).toEqual(f.output.candidates[ordinal]);
  });
  it.each(['approve', 'identity', 'duplicate', 'extra', 'bad-field', 'wrong-policy', 'field111', 'late-invalid'])('rejects malformed %s without any apply', async (kind) => {
    const f = await bydFixture('king'), args = host(f), request = proposal(f);
    if (kind === 'approve') request.action = 'approve_fields';
    if (kind === 'identity') request.identity = {};
    if (kind === 'duplicate') request.fields[109] = request.fields[0];
    if (kind === 'extra') request.fields[109].domain = 'power';
    if (kind === 'bad-field') request.fields[109].sourceFieldKey = 'thermalPower';
    if (kind === 'wrong-policy') { request.policyVersion = MANUFACTURER_POLICY_VERSION; request.fields = request.fields.slice(0, 2); }
    if (kind === 'field111') request.fields.push({ sourceFieldKey: 'extra', decision: 'defer', reason: 'Extra' });
    if (kind === 'late-invalid') request.fields[109].reason = '';
    await expect(applySilverReview({ ...args, proposal: request })).rejects.toThrow(); expect(args.repository.applyReview).not.toHaveBeenCalled();
  });
  it('preserves Chevrolet policy limit64 and rejects stale or substituted BYD stored candidate', async () => {
    const f = await bydFixture('king'), args = host(f), request = proposal(f);
    expect(() => validateReviewProposal({ ...request, policyVersion: MANUFACTURER_POLICY_VERSION, fields: request.fields.slice(0, 65) })).toThrow('INVALID_REVIEW_PROPOSAL');
    args.repository.getCandidate.mockResolvedValueOnce({ candidate: f.candidate, batch: f.batch, latestReview: { id: f.original.id }, reviewFields: [] });
    await expect(applySilverReview({ ...args, proposal: request })).rejects.toThrow('SILVER_STALE_PROPOSAL');
    f.candidate.payload.fields.versionLabel.value = 'GS';
    await expect(applySilverReview({ ...args, proposal: request })).rejects.toThrow('CANDIDATE_INTEGRITY');
    expect(args.repository.applyReview).not.toHaveBeenCalled();
  });
});
