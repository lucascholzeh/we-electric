import { assertCatalogPool, inTransaction } from './operations.js';
import { candidateError, canonicalJson, uuidSchema } from './candidates/contract.js';

export function assertCandidateRole(pool, role) {
  assertCatalogPool(pool);
  if (new URL(pool.options.connectionString).username !== `catalogo_${role}_local`
    || pool.options.options !== `-c role=catalogo_${role}`) throw candidateError('INVALID_LOCAL_CONFIG');
}

export class CandidateRepository {
  constructor(pool) { assertCandidateRole(pool, 'ingest'); this.pool = pool; }
  async getCreationRuns(ids) {
    if (!Array.isArray(ids) || ids.some((id) => !uuidSchema.safeParse(id).success)) throw candidateError('INVALID_CANDIDATE_INPUT');
    const { rows } = await this.pool.query('SELECT id,operation,status FROM catalogo_ops.runs WHERE id=ANY($1::uuid[])', [[...new Set(ids)]]);
    return rows;
  }
  async getExtractionLineage(id) {
    if (!uuidSchema.safeParse(id).success) throw candidateError('INVALID_CANDIDATE_INPUT');
    const { rows: [row] } = await this.pool.query(`SELECT to_jsonb(e) AS extraction,to_jsonb(o) AS original,to_jsonb(s) AS source,
      (SELECT manifest FROM bronze.local_submission_manifests WHERE artifact_id=o.id) AS "submissionManifest"
      FROM bronze.artifacts e LEFT JOIN bronze.artifacts o ON o.id=e.parent_id
      LEFT JOIN bronze.sources s ON s.id=o.source_id WHERE e.id=$1`, [id]);
    return row ?? {};
  }
  async getToyotaPdfLineage(id) {
    return CandidateRepository.prototype.getManufacturerPdfLineage.call(this, id, 'TOYOTA_SOURCE_CHAIN_INVALID');
  }
  async getManufacturerPdfLineage(id, errorCode = 'FIAT_SOURCE_CHAIN_INVALID') {
    if (!uuidSchema.safeParse(id).success) throw candidateError('INVALID_CANDIDATE_INPUT');
    return inTransaction(this.pool, async (client) => {
      const { rows: [initial] } = await client.query(`SELECT i.task_id,i.run_id,i.record->'context' AS context
        FROM bronze.artifacts e JOIN bronze.artifacts d ON d.id=e.parent_id
        JOIN bronze.firecrawl_pdf_derivations b ON b.derived_artifact_id=d.id
        JOIN bronze.acquisition_intents i ON i.artifact_id=b.response_artifact_id WHERE e.id=$1`, [id]);
      if (!initial) throw candidateError(errorCode);
      await client.query('SELECT catalogo_ops.lock_response_authorization($1,$2,$3)', [initial.task_id, initial.run_id, initial.context]);
      const { rows: [row] } = await client.query(`SELECT to_jsonb(e) AS extraction,to_jsonb(d) AS original,
        to_jsonb(s) AS source,to_jsonb(r) AS response,to_jsonb(p) AS provider,to_jsonb(b) AS derivation,
        to_jsonb(i) AS intent,to_jsonb(q) AS acquisition,to_jsonb(c) AS reservation,to_jsonb(pr) AS "paidRequest",
        to_jsonb(g) AS grant,to_jsonb(t) AS "responseTask",to_jsonb(a) AS "responseAttempt",
        (SELECT jsonb_agg(to_jsonb(run)) FROM catalogo_ops.runs run WHERE run.id IN (r.run_id,d.run_id,e.run_id)) AS runs
        FROM bronze.artifacts e JOIN bronze.artifacts d ON d.id=e.parent_id
        JOIN bronze.sources s ON s.id=d.source_id JOIN bronze.firecrawl_pdf_derivations b ON b.derived_artifact_id=d.id
        JOIN bronze.artifacts r ON r.id=b.response_artifact_id JOIN bronze.sources p ON p.id=r.source_id
        JOIN bronze.acquisition_intents i ON i.artifact_id=r.id
        JOIN bronze.acquisitions q ON q.idempotency_key=i.idempotency_key
        JOIN catalogo_ops.credit_reservations c ON c.id=i.response_reservation_id
        JOIN catalogo_ops.paid_requests pr ON pr.reservation_id=c.id
        JOIN catalogo_ops.response_authorizations g ON g.id=i.response_authorization_id
        JOIN catalogo_ops.tasks t ON t.id=i.task_id JOIN catalogo_ops.attempts a ON a.id=i.response_attempt_id
        WHERE e.id=$1`, [id]);
      if (!row || canonicalJson(row.intent.record.context) !== canonicalJson(initial.context)
        || row.intent.task_id !== initial.task_id || row.intent.run_id !== initial.run_id) throw candidateError(errorCode);
      return row;
    });
  }
  async getApprovedDocumentaryManifest(id) {
    if (!uuidSchema.safeParse(id).success) throw candidateError('INVALID_CANDIDATE_INPUT');
    const { rows: [row] } = await this.pool.query(`SELECT manifest,manifest_sha256 AS "manifestSha256"
      FROM catalogo_ops.documentary_active_manifests WHERE extraction_artifact_id=$1`, [id]);
    return row ?? null;
  }
  async getDocumentaryManifestForBatch(id) {
    if (!uuidSchema.safeParse(id).success) throw candidateError('INVALID_CANDIDATE_INPUT');
    const { rows: [row] } = await this.pool.query(`SELECT manifest,manifest_sha256 AS "manifestSha256",is_active AS "isActive"
      FROM catalogo_ops.documentary_batch_manifests WHERE batch_id=$1`, [id]);
    return row ?? null;
  }
  async getCandidateBatchByKey(key) {
    if (typeof key !== 'string' || !/^[a-f0-9]{64}$/u.test(key)) throw candidateError('INVALID_CANDIDATE_INPUT');
    const { rows: [row] } = await this.pool.query('SELECT id FROM silver.candidate_batches WHERE batch_key=$1', [key]);
    return row ?? null;
  }
  async getNativePdfLineage(id) {
    if (!uuidSchema.safeParse(id).success) throw candidateError('INVALID_CANDIDATE_INPUT');
    // One coherent read is available to ingest and reviewer; SQL re-locks authority on write.
    const { rows: [row] } = await this.pool.query(`SELECT to_jsonb(e) AS extraction,to_jsonb(o) AS original,to_jsonb(s) AS source,
        to_jsonb(i) AS intent,to_jsonb(a) AS acquisition,to_jsonb(at) AS "acquisitionTask",to_jsonb(xt) AS "extractionTask",
        (SELECT jsonb_agg(to_jsonb(r)) FROM catalogo_ops.runs r WHERE r.id IN (o.run_id,e.run_id)) AS runs
        FROM bronze.artifacts e JOIN bronze.artifacts o ON o.id=e.parent_id JOIN bronze.sources s ON s.id=o.source_id
        JOIN bronze.acquisition_intents i ON i.artifact_id=o.id JOIN bronze.acquisitions a ON a.idempotency_key=i.idempotency_key
        JOIN catalogo_ops.tasks at ON at.id=i.task_id JOIN catalogo_ops.tasks xt ON xt.run_id=e.run_id
          AND xt.operation='extract' AND xt.payload->>'originalArtifactId'=o.id::text
          AND e.storage_path='extractions/'||o.id::text||'/'||xt.idempotency_key||'.json'
        WHERE e.id=$1`, [id]);
    if (!row) throw candidateError('DOCUMENTARY_SOURCE_CHAIN_INVALID');
    return row;
  }
  async persistBatch({ lease, identity, output }) {
    return inTransaction(this.pool, async (client) => {
      await client.query("SET LOCAL lock_timeout='10s'; SET LOCAL statement_timeout='60s'");
      const { rows: [{ result }] } = await client.query(`SELECT catalogo_ops.persist_candidate_batch($1,$2,$3,$4,$5,$6::jsonb) AS result`,
        [lease.task.id, lease.attempt.id, lease.token, canonicalJson(identity), canonicalJson(output), JSON.stringify(output.candidates.map(canonicalJson))]);
      return result;
    });
  }
  async listCandidates({ batchId, limit = 100, afterOrdinal = -1 }) {
    if (!uuidSchema.safeParse(batchId).success || !Number.isSafeInteger(limit) || limit < 1 || limit > 100
      || !Number.isSafeInteger(afterOrdinal) || afterOrdinal < -1) throw candidateError('INVALID_CANDIDATE_INPUT');
    const { rows } = await this.pool.query(`SELECT c.id,c.ordinal,c.candidate_sha256 AS "candidateSha256",c.locator,
      c.payload->'diagnostics' AS diagnostics,ARRAY(SELECT jsonb_object_keys(c.payload->'fields')) AS "fieldKeys",r.id AS "latestReviewId",r.action,
      (SELECT jsonb_object_agg(f.source_field_key,f.decision) FROM
        (SELECT DISTINCT ON (source_field_key) source_field_key,decision FROM catalogo_ops.silver_review_fields f
          JOIN catalogo_ops.silver_reviews h ON h.id=f.review_id WHERE h.candidate_id=c.id ORDER BY source_field_key,h.sequence DESC) f) AS decisions
      FROM silver.candidates c LEFT JOIN LATERAL (SELECT id,action FROM catalogo_ops.silver_reviews
        WHERE candidate_id=c.id ORDER BY sequence DESC LIMIT 1) r ON true
      WHERE c.batch_id=$1 AND c.ordinal>$2 ORDER BY c.ordinal LIMIT $3`, [batchId, afterOrdinal, limit]);
    return { batchId, candidates: rows, nextAfterOrdinal: rows.length === limit ? rows.at(-1).ordinal : null };
  }
  async searchDocumentaryCandidates({ text, sourceKey = null, afterId = null, limit = 50 }) {
    if (typeof text !== 'string' || !text.trim() || text.length > 200
      || sourceKey !== null && (typeof sourceKey !== 'string' || !/^[a-z][a-z0-9_]{0,63}$/u.test(sourceKey))
      || afterId !== null && !uuidSchema.safeParse(afterId).success
      || !Number.isSafeInteger(limit) || limit < 1 || limit > 50) throw candidateError('INVALID_CANDIDATE_INPUT');
    if (sourceKey !== null) {
      const { rows: sources } = await this.pool.query("SELECT id FROM bronze.sources WHERE source_key=$1 AND kind='manufacturer'", [sourceKey]);
      if (!sources.length) throw candidateError('UNKNOWN_SOURCE');
    }
    const { rows } = await this.pool.query(`SELECT c.id,c.batch_id AS "batchId",c.ordinal,s.source_key AS "sourceKey"
      FROM silver.candidates c JOIN silver.candidate_batches b ON b.id=c.batch_id
      LEFT JOIN catalogo_ops.documentary_batch_manifests d ON d.batch_id=b.id
      JOIN bronze.artifacts e ON e.id=b.extraction_artifact_id JOIN bronze.artifacts o ON o.id=e.parent_id
      JOIN bronze.sources s ON s.id=o.source_id
      WHERE s.kind='manufacturer' AND s.retention_allowed=true AND s.terms IS NOT NULL AND btrim(s.terms)<>''
        AND (COALESCE(b.report->>'policyVersion','') NOT IN ('fiat-manufacturer-documentary-v1','manufacturer-documentary-v1') OR d.is_active)
        AND o.usage_terms=s.terms AND e.usage_terms=s.terms AND e.source_id=s.id
        AND ($2::text IS NULL OR s.source_key=$2) AND ($3::uuid IS NULL OR c.id>$3::uuid)
        AND EXISTS (SELECT 1 FROM jsonb_each(c.payload->'fields') field
          WHERE strpos(lower(COALESCE(field.value->>'text','')),lower($1::text))>0
            OR strpos(lower(COALESCE(field.value->>'value','')),lower($1::text))>0)
      ORDER BY c.id LIMIT $4`, [text, sourceKey, afterId, limit + 1]);
    const candidates = rows.slice(0, limit);
    return { text, sourceKey, candidates, nextAfterId: rows.length > limit ? candidates.at(-1).id : null };
  }
  async runSummary(runId) {
    const { rows } = await this.pool.query(`SELECT c.id,ARRAY(SELECT jsonb_object_keys(c.payload->'fields')) AS "fieldKeys",r.action,
      (SELECT jsonb_object_agg(f.source_field_key,f.decision) FROM
        (SELECT DISTINCT ON (source_field_key) source_field_key,decision FROM catalogo_ops.silver_review_fields f
          JOIN catalogo_ops.silver_reviews h ON h.id=f.review_id WHERE h.candidate_id=c.id ORDER BY source_field_key,h.sequence DESC) f) AS decisions
      FROM silver.candidates c JOIN silver.candidate_batches b ON b.id=c.batch_id
      LEFT JOIN LATERAL (SELECT action FROM catalogo_ops.silver_reviews WHERE candidate_id=c.id ORDER BY sequence DESC LIMIT 1) r ON true
      WHERE EXISTS(SELECT 1 FROM catalogo_ops.tasks t WHERE t.run_id=$1 AND t.operation='normalize' AND t.payload->>'batchKey'=b.batch_key)`, [runId]);
    const states = { pending_review: 0, deferred: 0, rejected: 0, partially_reviewed: 0, reviewed: 0 };
    let pendingFieldCount = 0;
    for (const row of rows) {
      const pending = row.fieldKeys.filter((key) => !row.decisions?.[key] || row.decisions[key] === 'defer');
      pendingFieldCount += pending.length;
      const state = !row.action ? 'pending_review' : row.action === 'reject' ? 'rejected' : row.action === 'defer' ? 'deferred'
        : pending.length ? 'partially_reviewed' : 'reviewed';
      states[state]++;
    }
    return { candidateCount: rows.length, pendingFieldCount, states };
  }
  async getCandidate(candidateId) {
    if (!uuidSchema.safeParse(candidateId).success) throw candidateError('INVALID_CANDIDATE_INPUT');
    const { rows: [row] } = await this.pool.query(`SELECT to_jsonb(c) AS candidate,to_jsonb(b) AS batch,
      (SELECT to_jsonb(r) FROM catalogo_ops.silver_reviews r WHERE candidate_id=c.id ORDER BY sequence DESC LIMIT 1) AS "latestReview",
      COALESCE((SELECT jsonb_agg(to_jsonb(f) ORDER BY r.sequence,f.source_field_key) FROM catalogo_ops.silver_reviews r
        JOIN catalogo_ops.silver_review_fields f ON f.review_id=r.id WHERE r.candidate_id=c.id),'[]') AS "reviewFields"
      FROM silver.candidates c JOIN silver.candidate_batches b ON b.id=c.batch_id WHERE c.id=$1`, [candidateId]);
    if (!row) throw candidateError('INVALID_CANDIDATE_INPUT');
    return row;
  }
}
