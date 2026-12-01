import { inTransaction } from './operations.js';
import { CandidateRepository, assertCandidateRole } from './candidateRepository.js';
import { canonicalJson, candidateError, TOYOTA_POLICY_VERSION, isDocumentaryPolicy, validateDocumentaryRegistration, validateDocumentarySupersession } from './candidates/contract.js';

export class SilverReviewRepository {
  constructor(pool) { assertCandidateRole(pool, 'reviewer'); this.pool = pool; }
  getExtractionLineage(id) { return CandidateRepository.prototype.getExtractionLineage.call(this, id); }
  getToyotaPdfLineage(id) { return CandidateRepository.prototype.getToyotaPdfLineage.call(this, id); }
  getManufacturerPdfLineage(id, errorCode) { return CandidateRepository.prototype.getManufacturerPdfLineage.call(this, id, errorCode); }
  getNativePdfLineage(id) { return CandidateRepository.prototype.getNativePdfLineage.call(this, id); }
  getApprovedDocumentaryManifest(id) { return CandidateRepository.prototype.getApprovedDocumentaryManifest.call(this, id); }
  getDocumentaryManifestForBatch(id) { return CandidateRepository.prototype.getDocumentaryManifestForBatch.call(this, id); }
  getCandidate(id) { return CandidateRepository.prototype.getCandidate.call(this, id); }
  getCreationRuns(ids) { return CandidateRepository.prototype.getCreationRuns.call(this, ids); }
  async registerDocumentaryManifest(input) {
    validateDocumentaryRegistration(input);
    return inTransaction(this.pool, async (client) => {
      await client.query("SET LOCAL lock_timeout='10s'; SET LOCAL statement_timeout='60s'");
      const { rows: [{ result }] } = await client.query('SELECT catalogo_ops.register_documentary_manifest($1,$2) AS result',
        [canonicalJson(input.manifest), input.reviewReference]);
      return result;
    });
  }
  async supersedeDocumentaryManifest(input) {
    validateDocumentarySupersession(input);
    return inTransaction(this.pool, async (client) => {
      await client.query("SET LOCAL lock_timeout='10s'; SET LOCAL statement_timeout='60s'");
      const { rows: [{ result }] } = await client.query('SELECT catalogo_ops.supersede_documentary_manifest($1,$2,$3) AS result',
        [canonicalJson(input.manifest), input.reviewReference, input.expectedManifestSha256]);
      return result;
    });
  }
  async getReviewByKey(key) {
    const { rows: [row] } = await this.pool.query('SELECT id,proposal_sha256,candidate_id FROM catalogo_ops.silver_reviews WHERE review_key=$1', [key]);
    return row ?? null;
  }
  async getIdentitySnapshot(identity) {
    const { rows: [row] } = await this.pool.query(`SELECT (SELECT to_jsonb(v) FROM silver.vehicles v WHERE id=$1) AS vehicle,
      (SELECT to_jsonb(f) FROM silver.families f WHERE id=$2) AS family`, [identity.vehicleId, identity.familyId]);
    return row;
  }
  async getEvidence(ids) {
    if (!ids.length) return [];
    const { rows } = await this.pool.query(`WITH RECURSIVE lineage AS (
      SELECT e.id AS evidence_id,a.id,a.parent_id,a.source_id FROM bronze.evidence e JOIN bronze.artifacts a ON a.id=e.artifact_id WHERE e.id=ANY($1::uuid[])
      UNION ALL SELECT l.evidence_id,a.id,a.parent_id,a.source_id FROM lineage l JOIN bronze.artifacts a ON a.id=l.parent_id)
      SELECT to_jsonb(e) AS evidence,to_jsonb(a) AS artifact,
        (SELECT jsonb_agg(jsonb_build_object('artifactId',l.id,'sourceId',s.id,'sourceKey',s.source_key,'artifactKind',b.kind,'retentionAllowed',s.retention_allowed,'terms',s.terms,'usageTerms',b.usage_terms,'provenanceStatus',b.provenance_status))
         FROM lineage l JOIN bronze.artifacts b ON b.id=l.id JOIN bronze.sources s ON s.id=l.source_id WHERE l.evidence_id=e.id) AS lineage
      FROM bronze.evidence e JOIN bronze.artifacts a ON a.id=e.artifact_id WHERE e.id=ANY($1::uuid[])`, [ids]);
    return rows;
  }
  async getObservations(subjectId) {
    const { rows } = await this.pool.query(`SELECT to_jsonb(o) AS observation,to_jsonb(c) AS context,
      EXISTS(SELECT 1 FROM silver.observations n WHERE n.supersedes_id=o.id) AS superseded,
      EXISTS(SELECT 1 FROM catalogo_ops.silver_review_fields f WHERE o.id=ANY(f.resolved_observation_ids)) AS resolved
      FROM silver.observations o JOIN silver.contexts c ON c.id=o.context_id WHERE o.subject_id=$1`, [subjectId]);
    return rows;
  }
  async applyReview({ proposal, pendingEvidence = [] }) {
    return inTransaction(this.pool, async (client) => {
      await client.query("SET LOCAL lock_timeout='10s'; SET LOCAL statement_timeout='60s'");
      // Toyota materializes pinned paths in SQL after locking the response authorization.
      const hostEvidence = proposal.policyVersion === TOYOTA_POLICY_VERSION || isDocumentaryPolicy(proposal.policyVersion) ? [] : pendingEvidence;
      for (const e of hostEvidence) {
        await client.query(`INSERT INTO bronze.evidence(id,artifact_id,locator_kind,locator) VALUES($1,$2,'json_path',$3)
          ON CONFLICT(id) DO NOTHING`, [e.id, e.artifactId, e.locator]);
        const { rows: [row] } = await client.query('SELECT artifact_id,locator_kind,locator FROM bronze.evidence WHERE id=$1', [e.id]);
        if (!row || row.artifact_id !== e.artifactId || row.locator_kind !== 'json_path'
          || row.locator !== e.locator) throw candidateError('SILVER_LOCATOR_INVALID');
      }
      const { rows: [{ result }] } = await client.query('SELECT catalogo_ops.apply_silver_review($1) AS result', [canonicalJson(proposal)]);
      return result;
    });
  }
}
