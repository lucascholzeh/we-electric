import { describe, it, expect } from 'vitest';
import { mkdtemp, mkdir, writeFile, symlink, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadLocalWorkbookDescriptor, approvedWorkbook, readApprovedLocalFile, workbookPaths,
  workbookSubmissionManifest, workbookDepositPayload, validateWorkbookRaw, WORKBOOK_DESCRIPTOR_SHA256,
  validateWorkbookSubmission, WORKBOOK_TERMS, WORKBOOK_SOURCE_KEY, WORKBOOK_MEDIA } from './localWorkbookDeposit.js';
import { canonicalJson, candidateHash, validateReviewProposal, WORKBOOK_POLICY_VERSION } from './candidates/contract.js';

const sourceId = '1892ef62-5750-46fa-8030-28c552f68839';
const proposal = () => ({ reviewKey: 'local-review', candidateId: sourceId, candidateSha256: 'a'.repeat(64),
  policyVersion: WORKBOOK_POLICY_VERSION, expectedPreviousReviewId: null, action: 'defer', reason: 'Official parent pending', identity: null, fields: [] });
describe('closed local workbook retention', () => {
  it('pins four historical inputs, historical parser, exact outputs and unknown provenance', async () => {
    const descriptor = await loadLocalWorkbookDescriptor();
    expect(candidateHash(canonicalJson(descriptor))).toBe(WORKBOOK_DESCRIPTOR_SHA256);
    expect(descriptor.entries.map((e) => e.candidateCount)).toEqual([952, 1193, 893, 761]);
    expect(descriptor.parser.imageId).toBe('sha256:607456dc091ea0757713821dedd57d8787a8067c3f4f502a279679a67bf1b9ce');
    for (const entry of descriptor.entries) {
      expect(workbookSubmissionManifest(entry)).toMatchObject({ declaredKind: 'derived', officialParentArtifactId: null, provenanceStatus: 'incomplete' });
      expect(workbookPaths(sourceId, entry).input).toBe(`local-submissions/${sourceId}/${entry.manifest.sha256}/received.xlsx`);
      expect(workbookDepositPayload(sourceId, entry)).toEqual(workbookDepositPayload(sourceId, structuredClone(entry)));
      expect(() => validateWorkbookRaw(Buffer.from('{}'), entry, descriptor)).toThrow('LOCAL_WORKBOOK_INTEGRITY');
    }
  });
  it.each(['https://inmetro.gov.br/input', '../input.xlsx', 'C:\\input.xlsx', '', null, '0'.repeat(64)])('rejects arbitrary selector %s', async (selector) => {
    expect(() => approvedWorkbook(awaitedDescriptor, selector)).toThrow('LOCAL_WORKBOOK_NOT_APPROVED');
  });
  let awaitedDescriptor = { entries: [] };
  it('bounds file reads and refuses traversal and redirected files', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'catalogo-workbook-'));
    try {
      await mkdir(path.join(root, 'inputs'));
      await writeFile(path.join(root, 'inputs', 'approved'), 'approved');
      const sha = candidateHash('approved');
      expect((await readApprovedLocalFile(root, 'inputs/approved', 8, sha)).toString()).toBe('approved');
      for (const relative of ['../approved', 'inputs/../approved', 'https://example.com/input', 'C:\\input', '/tmp/input'])
        await expect(readApprovedLocalFile(root, relative, 8, sha)).rejects.toThrow('LOCAL_WORKBOOK_NOT_APPROVED');
      await expect(readApprovedLocalFile(root, 'inputs/approved', 7, sha)).rejects.toThrow('LOCAL_WORKBOOK_INTEGRITY');
      await expect(readApprovedLocalFile(root, 'inputs/approved', 8, 'a'.repeat(64))).rejects.toThrow('LOCAL_WORKBOOK_INTEGRITY');
      // Directory junctions work without Windows developer-mode symlink rights.
      await symlink(path.join(root, 'inputs'), path.join(root, 'redirect'), process.platform === 'win32' ? 'junction' : 'dir');
      await expect(readApprovedLocalFile(root, 'redirect/approved', 8, sha)).rejects.toThrow('LOCAL_WORKBOOK_INTEGRITY');
    } finally { await rm(root, { recursive: true, force: true }); }
  });
  it('requires the approved local source, honest terms and manifest', async () => {
    const descriptor = await loadLocalWorkbookDescriptor(), entry = descriptor.entries[0];
    awaitedDescriptor = descriptor;
    const source = { id: sourceId, kind: 'local', source_key: WORKBOOK_SOURCE_KEY, retention_allowed: true, terms: WORKBOOK_TERMS };
    const submission = { id: sourceId, source_id: sourceId, kind: 'local_submission', parent_id: null,
      sha256: entry.manifest.sha256, byte_length: entry.manifest.byteLength, media_type: WORKBOOK_MEDIA, provenance_status: 'incomplete',
      source_url: null, document_date: null, published_at: null, edition: entry.manifest.declaredEditionLabel,
      usage_terms: WORKBOOK_TERMS, storage_bucket: 'catalogo-artifacts', storage_path: workbookPaths(sourceId, entry).input };
    const manifest = workbookSubmissionManifest(entry);
    expect(() => validateWorkbookSubmission(submission, source, manifest, entry)).not.toThrow();
    for (const mutate of [() => ({ ...submission, kind: 'original' }), () => ({ ...submission, parent_id: sourceId }),
      () => ({ ...submission, provenance_status: 'documented' }), () => ({ ...submission, source_url: 'https://invalid.example/forged' }),
      () => ({ ...submission, edition: 'forged edition' }), () => ({ ...submission, document_date: '2026-01-01' })])
      expect(() => validateWorkbookSubmission(mutate(), source, manifest, entry)).toThrow('SOURCE_UNAUTHORIZED');
    expect(() => validateWorkbookSubmission(submission, { ...source, retention_allowed: false }, manifest, entry)).toThrow('SOURCE_UNAUTHORIZED');
    expect(() => validateWorkbookSubmission(submission, { ...source, terms: 'official license' }, manifest, entry)).toThrow('SOURCE_UNAUTHORIZED');
    expect(() => validateWorkbookSubmission(submission, source, { ...manifest, officialParentArtifactId: sourceId }, entry)).toThrow('SOURCE_UNAUTHORIZED');
  });
});
describe('local workbook review policy', () => {
  it('allows28 distinct defer/reject decisions and preserves the request', () => {
    const p = proposal(); p.fields = Array.from({ length: 28 }, (_, i) => ({ sourceFieldKey: `field${i}`, decision: i % 2 ? 'defer' : 'reject', reason: 'Pending provenance' }));
    expect(validateReviewProposal(p)).toBe(p);
  });
  it.each(['approve_fields', 'correct_fields', 'resolve_conflict'])('forbids %s', (action) => {
    expect(() => validateReviewProposal({ ...proposal(), action })).toThrow('INVALID_REVIEW_PROPOSAL');
  });
  it('forbids identity, extra/duplicate decisions and promotion fields', () => {
    const field = { sourceFieldKey: 'brandLabel', decision: 'defer', reason: 'Wait' };
    for (const change of [{ identity: {} }, { fields: [field, field] }, { fields: Array.from({ length: 29 }, (_, i) => ({ ...field, sourceFieldKey: `field${i}` })) },
      { fields: [{ ...field, decision: 'approve' }] }, { fields: [{ ...field, valueEvidenceIds: [sourceId] }] }, { reason: 'a'.repeat(1024 * 1024 + 1) }])
      expect(() => validateReviewProposal({ ...proposal(), ...change })).toThrow('INVALID_REVIEW_PROPOSAL');
  });
});
