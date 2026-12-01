import { randomUUID } from 'node:crypto';
import { describe, it, expect, vi } from 'vitest';
import { silverFixture } from '../../../scripts/fixtures/silver.mjs';
import { manufacturerFixture } from '../../../scripts/fixtures/manufacturer.mjs';
import { canonicalJson, candidateHash, validateReviewProposal } from './contract.js';
import { prepareCandidateBatch, persistCandidateBatch } from './persist.js';
import { prepareSilverReview, applySilverReview, resolveStoredEvidence, suggestedContextEvidence, suggestedManufacturerIdentityEvidence, REVIEW_IO_LIMITS } from './review.js';

async function manufacturerHost(ordinal = 0) {
  const f = await manufacturerFixture(ordinal);
  const repository = { getExtractionLineage: vi.fn(async () => f), getCandidate: vi.fn(async () => ({ candidate: f.candidate, batch: f.batch, latestReview: null })),
    getReviewByKey: vi.fn(async () => null), getIdentitySnapshot: vi.fn(async () => ({ vehicle: null, family: null })),
    getObservations: vi.fn(async () => []), getEvidence: vi.fn(async () => []), applyReview: vi.fn() };
  const storage = { get: vi.fn(async ({ path }) => Buffer.from(f.objects.get(path))) };
  const proposal = { reviewKey: randomUUID(), candidateId: f.candidate.id, candidateSha256: f.candidate.candidate_sha256,
    policyVersion: 'manufacturer-technical-pdf-v1', expectedPreviousReviewId: null, action: 'defer', reason: 'Model year and market absent; torque applicability unresolved',
    identity: null, fields: Object.keys(f.candidate.payload.fields).map((sourceFieldKey) => ({ sourceFieldKey, decision: 'defer', reason: 'Preserved pending evidence' })) };
  return { ...f, repository, storage, proposal };
}

describe('manufacturer host dispatch and private defer', () => {
  it.each(['modelYear', 'market'])('binds external %s to its own label and the same variant', async (attribute) => {
    const f = await manufacturerHost(), c = f.candidate.payload;
    const attributes = { brandName: c.fields.brandLabel.value, familyName: c.fields.modelLabel.value, versionName: c.fields.versionLabel.value,
      engineName: c.fields.engineLabel.value, transmission: c.fields.transmissionLabel.value, modelYear: 2014, market: 'BR', manufactureYear: null, powertrain: null };
    const joint = `Modelo: ${attributes.brandName} ${attributes.familyName} ${attributes.versionName}; Motor: ${attributes.engineName}; Transmissão: ${attributes.transmission}; `;
    const artifactId = randomUUID(), proofId = randomUUID();
    const setProof = (text) => {
      const bytes = Buffer.from(text), artifact = { ...f.original, id: artifactId, source_id: randomUUID(), media_type: 'text/plain',
        sha256: candidateHash(bytes), byte_length: bytes.length, storage_path: 'synthetic-identity.txt' };
      f.objects.set(artifact.storage_path, bytes);
      f.repository.getEvidence.mockImplementation(async (ids) => ids.includes(proofId) ? [{ artifact,
        evidence: { id: proofId, artifact_id: artifactId, locator_kind: 'excerpt', locator: JSON.stringify({ startByte: 0, endByte: bytes.length }), excerpt: text },
        lineage: [{ artifactId, retentionAllowed: true, terms: artifact.usage_terms, usageTerms: artifact.usage_terms, provenanceStatus: 'documented' }] }] : []);
    };
    Object.assign(f.proposal, { action: 'approve_fields', identity: { vehicleId: randomUUID(), familyId: randomUUID(), expectedVehicle: null, expectedFamily: null,
      attributes, evidence: { ...suggestedManufacturerIdentityEvidence(f, c), modelYear: [proofId], market: [proofId] }, reason: 'SYNTHETIC external binding' },
    fields: [{ sourceFieldKey: 'thermalPower', decision: 'approve', reason: 'SYNTHETIC numeric gate', state: 'confirmed', value: '180',
      context: c.fields.thermalPower.context, contextEvidence: suggestedContextEvidence(f, c, 'manufacturer-technical-pdf-v1').thermalPower, comparedObservationIds: [] }] });
    setProof(`${joint}Ano-modelo: 2014; Mercado: BR`);
    await expect(prepareSilverReview(f)).resolves.toHaveProperty('summary');
    setProof(joint + (attribute === 'modelYear' ? 'Ano-modelo: 2015; fabricação: 2014; Mercado: BR' : 'Ano-modelo: 2014; Mercado: Chile; fábrica: BR'));
    await expect(prepareSilverReview(f)).rejects.toMatchObject({ code: 'IDENTITY_EVIDENCE_REQUIRED' });
    setProof('Ano-modelo: 2014; Mercado: BR; outro motor e transmissão sem associação à variante');
    await expect(prepareSilverReview(f)).rejects.toMatchObject({ code: 'IDENTITY_EVIDENCE_REQUIRED' });
  });
  it.each([0, 1])('prepares exact immutable block %i and checks all defer fields read-only', async (ordinal) => {
    const f = await manufacturerHost(ordinal);
    const prepared = await prepareCandidateBatch({ ...f, extractionArtifactId: f.extraction.id });
    expect(prepared.output).toEqual(f.output); expect(prepared.batchKey).toBe(f.batch.batch_key);
    const check = await prepareSilverReview(f);
    expect(check.summary.fields).toHaveLength(ordinal === 0 ? 60 : 59); expect(check.pendingEvidence).toEqual([]);
    expect(f.repository.applyReview).not.toHaveBeenCalled();
  });
  it.each(['kind', 'source_key', 'id', 'retention_allowed', 'terms'])('rejects modified source %s before staging', async (key) => {
    const f = await manufacturerHost(); f.source[key] = key === 'retention_allowed' ? false : key === 'id' ? randomUUID() : 'forged';
    await expect(prepareCandidateBatch({ ...f, extractionArtifactId: f.extraction.id })).rejects.toBeDefined();
  });
  it.each(['inmetro-liquid-2013-v1', 'inmetro-numeric-pdf-v1', 'inmetro-local-xlsx-review-v1'])('refuses unrelated review policy %s', async (policyVersion) => {
    const f = await manufacturerHost(); f.proposal.policyVersion = policyVersion; f.proposal.fields = [];
    await expect(prepareSilverReview(f)).rejects.toMatchObject({ code: 'SILVER_POLICY_LAYOUT_INCOMPATIBLE' });
  });
  it('refuses changed descriptor/foreign fields, policy injection, duplicate fields and 65 decisions', async () => {
    const f = await manufacturerHost(); f.descriptor.contract.source.sourceKey = 'fake';
    await expect(prepareCandidateBatch({ ...f, extractionArtifactId: f.extraction.id })).rejects.toMatchObject({ code: 'CANDIDATE_ADAPTER_NOT_APPROVED' });
    delete f.descriptor;
    for (const fields of [[{ sourceFieldKey: 'thermalTorque', decision: 'defer', reason: 'not in diesel' }],
      [{ ...f.proposal.fields[0], promotion: 'numeric' }], [f.proposal.fields[0], f.proposal.fields[0]],
      Array.from({ length: 65 }, (_, i) => ({ sourceFieldKey: `key${i}`, decision: 'defer', reason: 'wait' }))]) {
      await expect(prepareSilverReview({ ...f, proposal: { ...f.proposal, fields } })).rejects.toBeDefined();
    }
  });
});

async function fixture() {
  const f = await silverFixture();
  const repository = { getExtractionLineage: vi.fn(async () => f), persistBatch: vi.fn(async () => ({ batchId: f.batch.id })),
    getCandidate: vi.fn(async () => ({ candidate: f.candidate, batch: f.batch, latestReview: null, reviewFields: [] })),
    getReviewByKey: vi.fn(async () => null), getEvidence: vi.fn(async () => []),
    getIdentitySnapshot: vi.fn(async () => ({ vehicle: null, family: null })), getObservations: vi.fn(async () => []), applyReview: vi.fn(async () => ({ reviewId: randomUUID() })) };
  const storage = { get: vi.fn(async ({ path }) => Buffer.from(f.objects.get(path))) };
  const host = { repository, storage, descriptor: f.descriptor, extractorDescriptor: f.extractorDescriptor };
  const proposal = { reviewKey: 'test', candidateId: f.candidate.id, candidateSha256: f.candidate.candidate_sha256,
    policyVersion: 'inmetro-liquid-2013-v1', expectedPreviousReviewId: null, action: 'defer',
    reason: 'Identity evidence required', identity: null, fields: [] };
  return { ...f, ...host, host, proposal };
}

async function promotion() {
  const f = await fixture();
  const text = 'SYNTHETIC Fixture Distinct Version Engine 1.0 Manual 5 BR 2014 technical cycle controlled reference-fuel';
  const bytes = Buffer.from(text), artifact = { ...f.original, id: randomUUID(), sha256: candidateHash(bytes), storage_path: 'complement.txt',
    byte_length: bytes.length, media_type: 'text/plain' };
  f.objects.set(artifact.storage_path, bytes);
  const proof = { id: randomUUID(), artifact_id: artifact.id, locator_kind: 'excerpt', locator: JSON.stringify({ startByte: 0, endByte: bytes.length }), excerpt: text };
  f.repository.getEvidence.mockImplementation(async (ids) => ids.includes(proof.id) ? [{ evidence: proof, artifact, lineage: [{ artifactId: artifact.id,
    retentionAllowed: true, terms: artifact.usage_terms, usageTerms: artifact.usage_terms, provenanceStatus: 'documented' }] }] : []);
  f.proposal.action = 'approve_fields';
  const attributes = { brandName: 'SYNTHETIC', familyName: 'Fixture', versionName: 'Distinct Version', modelYear: 2014,
    manufactureYear: null, powertrain: null, engineName: 'Engine 1.0', transmission: 'Manual 5', market: 'BR' };
  f.proposal.identity = { vehicleId: randomUUID(), familyId: randomUUID(), expectedVehicle: null, expectedFamily: null,
    attributes, evidence: Object.fromEntries(Object.entries(attributes).filter(([, v]) => v !== null).map(([k]) => [k, [proof.id]])), reason: 'Explicit synthetic identity' };
  const prepared = await prepareCandidateBatch({ extractionArtifactId: f.extraction.id, ...f.host });
  const suggestions = suggestedContextEvidence(prepared, f.candidate.payload).ethanolCity;
  f.proposal.fields = [{ sourceFieldKey: 'ethanolCity', decision: 'approve', reason: 'Reviewed value', state: 'confirmed', value: '10.25',
    context: { unit: 'km/l', fuel: 'ethanol', scenario: 'city', cycle: null, mode: null,
      qualifiers: { testProtocolLabel: 'NBR7024', referenceFuelLabel: null, fuelGroup: null, applicabilityLabel: null, documentEdition: '2013' } },
    contextEvidence: suggestions, comparedObservationIds: [] }];
  return { ...f, proof, artifact };
}

describe('candidate host integrity and review boundary', () => {
  it('prepares canonical staging without parser, subjects or write calls', async () => {
    const f = await fixture(); const prepared = await prepareCandidateBatch({ extractionArtifactId: f.extraction.id, ...f.host });
    expect(prepared.output).toEqual(f.output); expect(prepared.batchKey).toBe(f.batch.batch_key);
    expect(prepared.identity.extractionArtifactSha256).not.toBe(prepared.output.extraction.rawSha256);
    expect(f.repository.persistBatch).not.toHaveBeenCalled();
  });
  it('rejects a task descriptor or batch key changed by the task', async () => {
    const f = await fixture();
    await expect(persistCandidateBatch({ ...f.host, lease: {}, payload: { identity: { ...f.identity, layoutDescriptorSha256: '0'.repeat(64) }, batchKey: f.batch.batch_key } })).rejects.toMatchObject({ code: 'CANDIDATE_CONFLICT' });
    expect(f.repository.persistBatch).not.toHaveBeenCalled();
  });
  it.each(['parent_id', 'source_id', 'sha256', 'byte_length'])('rejects altered extraction %s before staging', async (key) => {
    const f = await fixture(); f.extraction[key] = key === 'byte_length' ? 1 : key === 'sha256' ? '0'.repeat(64) : randomUUID();
    await expect(prepareCandidateBatch({ extractionArtifactId: f.extraction.id, ...f.host })).rejects.toBeDefined();
    expect(f.repository.persistBatch).not.toHaveBeenCalled();
  });
  it('refuses noncanonical/extra envelope members even with updated metadata hash', async () => {
    const f = await fixture(); const data = JSON.parse(f.objects.get(f.extraction.storage_path)); data.override = true;
    const bytes = Buffer.from(canonicalJson(data)); f.objects.set(f.extraction.storage_path, bytes);
    f.extraction.sha256 = candidateHash(bytes); f.extraction.byte_length = bytes.length;
    await expect(prepareCandidateBatch({ extractionArtifactId: f.extraction.id, ...f.host })).rejects.toMatchObject({ code: 'CANDIDATE_INTEGRITY' });
  });
  it('check is read only; apply repeats every Storage and snapshot validation', async () => {
    const f = await fixture(); await prepareSilverReview({ ...f.host, proposal: f.proposal });
    expect(f.repository.applyReview).not.toHaveBeenCalled();
    f.source.retention_allowed = false;
    await expect(applySilverReview({ ...f.host, proposal: f.proposal })).rejects.toMatchObject({ code: 'SOURCE_UNAUTHORIZED' });
    expect(f.repository.applyReview).not.toHaveBeenCalled();
  });
  it('prepares context evidence without writing; atomic apply gets exact explicit IDs', async () => {
    const f = await promotion(); const ready = await prepareSilverReview({ ...f.host, proposal: f.proposal });
    expect(ready.pendingEvidence.length).toBeGreaterThan(0); expect(f.repository.applyReview).not.toHaveBeenCalled();
    await applySilverReview({ ...f.host, proposal: f.proposal });
    expect(f.repository.applyReview).toHaveBeenCalledWith(expect.objectContaining({ proposal: f.proposal, pendingEvidence: ready.pendingEvidence }));
  });
  it.each([['brandName', 'FORGED'], ['modelYear', 2020], ['brandName', 'SYN']])('refuses evidence whose text does not attest %s=%s', async (key, value) => {
    const f = await promotion(); f.proposal.identity.attributes[key] = value;
    await expect(prepareSilverReview({ ...f.host, proposal: f.proposal })).rejects.toMatchObject({ code: 'SILVER_EVIDENCE_VALUE_MISMATCH' });
  });
  it('rejects oversized aggregated evidence before reading the complement', async () => {
    const f = await promotion(); const original = f.repository.getEvidence.getMockImplementation();
    f.repository.getEvidence.mockImplementation(async (ids) => { const rows = await original(ids); return [
      ...rows, ...Array.from({ length: 3 }, () => ({ ...rows[0], artifact: { ...rows[0].artifact, id: randomUUID(), byte_length: REVIEW_IO_LIMITS.bytes / 3 } })) ]; });
    f.storage.get.mockClear();
    await expect(prepareSilverReview({ ...f.host, proposal: f.proposal })).rejects.toMatchObject({ code: 'SILVER_EVIDENCE_LIMIT' });
    expect(f.storage.get.mock.calls.every(([{ path }]) => path !== 'complement.txt')).toBe(true);
  });
  it.each(['99.99', '110.25', '10.255'])('refuses correction %s when own PDF evidence says 10,25', async (value) => {
    const f = await promotion();
    const evidence = { id: randomUUID(), artifact_id: f.extraction.id, locator_kind: 'json_path',
      locator: JSON.stringify(f.candidate.payload.fields.ethanolCity.evidence.itemIndexes.map((i) => `result.pages[0].items[${i}]`)) };
    const previous = f.repository.getEvidence.getMockImplementation();
    f.repository.getEvidence.mockImplementation(async (ids) => [...await previous(ids), { evidence, artifact: f.extraction,
      lineage: [{ artifactId: f.original.id, retentionAllowed: true, terms: f.source.terms,
        usageTerms: f.original.usage_terms, provenanceStatus: 'documented' }] }]);
    f.proposal.action = 'correct_fields';
    Object.assign(f.proposal.fields[0], { decision: 'correct', supersedesId: randomUUID(), valueEvidenceIds: [evidence.id], value });
    await expect(prepareSilverReview({ ...f.host, proposal: f.proposal })).rejects.toMatchObject({ code: 'SILVER_EVIDENCE_VALUE_MISMATCH' });
    expect(f.repository.applyReview).not.toHaveBeenCalled();
  });
  it('accepts exact decimal claim 10.25 attested by own PDF 10,25', async () => {
    const f = await promotion();
    const evidence = { id: randomUUID(), artifact_id: f.extraction.id, locator_kind: 'json_path',
      locator: JSON.stringify(f.candidate.payload.fields.ethanolCity.evidence.itemIndexes.map((i) => `result.pages[0].items[${i}]`)) };
    const previous = f.repository.getEvidence.getMockImplementation();
    f.repository.getEvidence.mockImplementation(async (ids) => [...await previous(ids), { evidence, artifact: f.extraction,
      lineage: [{ artifactId: f.original.id, retentionAllowed: true, terms: f.source.terms,
        usageTerms: f.original.usage_terms, provenanceStatus: 'documented' }] }]);
    f.proposal.action = 'correct_fields';
    Object.assign(f.proposal.fields[0], { decision: 'correct', supersedesId: randomUUID(), valueEvidenceIds: [evidence.id] });
    await expect(prepareSilverReview({ ...f.host, proposal: f.proposal })).resolves.toMatchObject({ proposal: f.proposal });
  });
  it('rejects more than 32 artifacts before reading any complementary bytes', async () => {
    const f = await promotion(); const previous = f.repository.getEvidence.getMockImplementation();
    f.repository.getEvidence.mockImplementation(async (ids) => { const [row] = await previous(ids);
      return Array.from({ length: 31 }, () => ({ ...row, artifact: { ...row.artifact, id: randomUUID() } })); });
    await expect(prepareSilverReview({ ...f.host, proposal: f.proposal })).rejects.toMatchObject({ code: 'SILVER_EVIDENCE_LIMIT' });
    expect(f.storage.get.mock.calls.every(([{ path }]) => path !== 'complement.txt')).toBe(true);
  });
  it('rejects old head, malformed fields, policy override and duplicated field keys', async () => {
    const f = await fixture(); f.repository.getCandidate.mockResolvedValue({ candidate: f.candidate, batch: f.batch, latestReview: { id: randomUUID() } });
    await expect(prepareSilverReview({ ...f.host, proposal: f.proposal })).rejects.toMatchObject({ code: 'SILVER_STALE_PROPOSAL' });
    expect(() => validateReviewProposal({ ...f.proposal, actor: 'admin' })).toThrow();
    expect(() => validateReviewProposal({ ...f.proposal, policyVersion: 'other' })).toThrow();
    expect(() => validateReviewProposal({ ...f.proposal, fields: Array(2).fill({ sourceFieldKey: 'ethanolCity', decision: 'defer', reason: 'wait' }) })).toThrow();
  });
  it('does not accept malformed paths, whole pages or broken UTF-8 excerpt boundaries', () => {
    expect(() => resolveStoredEvidence(Buffer.from('{}'), { locator_kind: 'json_path', locator: '["result.pages[0]"]' })).toThrow();
    const bytes = Buffer.from([0xe2, 0x82, 0xac, 0x61]);
    expect(() => resolveStoredEvidence(bytes, { locator_kind: 'excerpt', locator: '{"startByte":1,"endByte":4}', excerpt: '��a' })).toThrow();
    expect(() => resolveStoredEvidence(Buffer.from('a\0b'), { locator_kind: 'excerpt', locator: '{"startByte":0,"endByte":3}', excerpt: 'a\0b' })).toThrow();
    const valid = Buffer.from('evidência');
    expect(resolveStoredEvidence(valid, { locator_kind: 'excerpt', locator: JSON.stringify({ startByte: 0, endByte: valid.length }), excerpt: 'evidência' }).text).toBe('evidência');
  });
});
