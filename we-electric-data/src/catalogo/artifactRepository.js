import { AsyncLocalStorage } from 'node:async_hooks';
import { assertCatalogPool } from './operations.js';
import { canonical } from './acquisition/persist.js';

export class ArtifactRepository {
  #pool;
  #context = new AsyncLocalStorage();
  constructor(pool) { assertCatalogPool(pool); this.#pool = pool; }

  async assertSourceAllowed(source) {
    const { rows: [stored] } = await this.#pool.query('SELECT retention_allowed,terms FROM bronze.sources WHERE id=$1', [source.id]);
    if (!stored?.retention_allowed || !source.retentionAllowed || !stored.terms?.trim() || stored.terms !== source.usageTerms) {
      throw new Error('Original retention is not authorized for this source');
    }
  }

  async withArtifactLock(key, callback) {
    if (!/^[a-f0-9]{64}$/.test(key)) throw new Error('Invalid acquisition key');
    const client = await this.#pool.connect();
    let discard;
    try {
      // A session lock spans the durable preparation commit and finalization.
      // This requires a dedicated/direct PostgreSQL connection, not a transaction pooler.
      await client.query('SELECT pg_advisory_lock(hashtextextended($1,743921))', [key]);
      return await this.#context.run({ client, key, authorized: null }, callback);
    } finally {
      try { await client.query('SELECT pg_advisory_unlock(hashtextextended($1,743921))', [key]); }
      catch (error) { discard = error; }
      client.release(discard);
    }
  }

  #client() {
    const state = this.#context.getStore();
    if (!state?.authorized) throw new Error('Artifact access requires an authorized acquisition transaction');
    return state.client;
  }

  async withAuthorizedAcquisition({ source, task, response }, callback) {
    const state = this.#context.getStore();
    if (!state || state.authorized) throw new Error('Acquisition lock required; nested transactions are forbidden');
    const { client } = state;
    try {
      await client.query('BEGIN');
      if (source.retentionAllowed !== true) throw new Error('Original retention is not authorized for this source');
      // Only the private function may lock sources: the ingest role must never
      // gain UPDATE on retention or terms just to acquire an authorization lock.
      if (response) {
        await client.query('SELECT catalogo_ops.lock_response_authorization($1,$2,$3)', [task.id,task.runId,response]);
      } else {
        const { rows: [storedTask] } = await client.query('SELECT run_id,status FROM catalogo_ops.tasks WHERE id=$1 FOR SHARE', [task.id]);
        if (!storedTask || storedTask.run_id !== task.runId || storedTask.status === 'cancelled') throw new Error('Acquisition task/run mismatch or cancelled task');
        const { rows: [run] } = await client.query('SELECT status FROM catalogo_ops.runs WHERE id=$1 FOR SHARE', [task.runId]);
        if (!run || run.status === 'cancelled') throw new Error('Acquisition run is unavailable or cancelled');
        await client.query('SELECT catalogo_ops.lock_acquisition_source($1,$2)', [source.id, source.usageTerms]);
      }
      state.authorized = { source, task, response };
      const result = await callback();
      await client.query('COMMIT');
      return result;
    } catch (error) {
      try { await client.query('ROLLBACK'); } catch { /* Preserve the original error. */ }
      throw error;
    } finally { state.authorized = null; }
  }

  #assertRecord(record) {
    this.#client();
    const { key, authorized: { source, task, response } } = this.#context.getStore();
    if (record.idempotencyKey !== key || record.taskId !== task.id || record.runId !== task.runId
      || record.artifact.runId !== task.runId || record.artifact.sourceId !== source.id || record.artifact.usageTerms !== source.usageTerms) {
      throw new Error('Acquisition record does not match locked authorization');
    }
    if (response ? record.artifact.kind !== 'response' || canonical(record.context) !== canonical(response)
      : record.artifact.kind !== 'original') throw new Error('Acquisition kind/context does not match locked authorization');
  }

  async readResponseIntent(key) {
    const state = this.#context.getStore();
    if (!state || state.key !== key) throw new Error('Response metadata requires its acquisition lock');
    const { rows: [row] } = await state.client.query(`SELECT record,status,artifact_id FROM bronze.acquisition_intents
      WHERE idempotency_key=$1 AND record->'artifact'->>'kind'='response'`, [key]);
    return row ?? null;
  }

  async findIntent(key) {
    const { rows: [row] } = await this.#client().query('SELECT record FROM bronze.acquisition_intents WHERE idempotency_key=$1', [key]);
    if (row) this.#assertRecord(row.record);
    return row?.record ?? null;
  }

  async prepareAcquisition(record) {
    this.#assertRecord(record);
    if (record.artifact.kind === 'response') {
      const c = record.context;
      await this.#client().query(`INSERT INTO bronze.acquisition_intents(idempotency_key,task_id,run_id,source_id,record,
        response_attempt_id,response_reservation_id,response_authorization_id,response_target_source_id)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [record.idempotencyKey,record.taskId,record.runId,record.artifact.sourceId,record,
        c.attemptId,c.reservationId,c.authorizationId,c.target.sourceId]);
    } else await this.#client().query(`INSERT INTO bronze.acquisition_intents(idempotency_key,task_id,run_id,source_id,record)
      VALUES($1,$2,$3,$4,$5)`, [record.idempotencyKey,record.taskId,record.runId,record.artifact.sourceId,record]);
    return record;
  }

  async findAcquisition(key) {
    const { rows: [row] } = await this.#client().query(`SELECT a.*,r.artifact_id FROM bronze.acquisitions r
      JOIN bronze.artifacts a ON a.id=r.artifact_id WHERE r.idempotency_key=$1`, [key]);
    if (row && this.#context.getStore().authorized.response) {
      const client = this.#client();
      const { rows: [intent] } = await client.query(`SELECT i.record,i.artifact_id,q.task_id,q.run_id,q.context,q.http
        FROM bronze.acquisition_intents i JOIN bronze.acquisitions q ON q.idempotency_key=i.idempotency_key
        WHERE i.idempotency_key=$1 AND i.status='completed' AND i.artifact_id=q.artifact_id`, [key]);
      if (!intent) throw new Error('Response acquisition requires a completed matching intent');
      this.#assertRecord(intent.record);
      const a = intent.record.artifact;
      const columns = { sourceId:'source_id',runId:'run_id',kind:'kind',sha256:'sha256',storageBucket:'storage_bucket',
        storagePath:'storage_path',sourceUrl:'source_url',mediaType:'media_type',usageTerms:'usage_terms',provenanceStatus:'provenance_status' };
      if (intent.artifact_id !== row.id || intent.task_id !== intent.record.taskId || intent.run_id !== intent.record.runId
        || canonical(intent.context) !== canonical(intent.record.context) || canonical(intent.http) !== canonical(intent.record.http)
        || Object.entries(columns).some(([field,column]) => a[field] !== row[column])
        || Number(row.byte_length) !== a.byteLength || new Date(row.acquired_at).getTime() !== Date.parse(a.acquiredAt)
        || row.edition !== null || row.document_date !== null || row.published_at !== null) {
        throw new Error('Response acquisition does not match its durable intent');
      }
    }
    return row ?? null;
  }

  async recordAcquisition(record) {
    this.#assertRecord(record);
    const { artifact: a, runId, taskId, idempotencyKey, context, http } = record;
    const client = this.#client();
    const { rows: [intent] } = await client.query(`SELECT idempotency_key FROM bronze.acquisition_intents
      WHERE idempotency_key=$1 AND record=$2::jsonb AND status='prepared' FOR UPDATE`, [idempotencyKey,record]);
    if (!intent) throw new Error('Durable acquisition intent is missing or differs');
    const { rows: [saved] } = await client.query(`INSERT INTO bronze.artifacts(source_id,run_id,kind,sha256,storage_bucket,storage_path,
      source_url,media_type,byte_length,edition,document_date,published_at,acquired_at,usage_terms,provenance_status)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *`, [a.sourceId,a.runId,a.kind,a.sha256,a.storageBucket,a.storagePath,
      a.sourceUrl,a.mediaType,a.byteLength,a.edition ?? null,a.documentDate ?? null,a.publishedAt ?? null,a.acquiredAt,a.usageTerms,a.provenanceStatus]);
    await client.query(`INSERT INTO bronze.acquisitions(idempotency_key,artifact_id,task_id,run_id,context,http)
      VALUES($1,$2,$3,$4,$5,$6)`, [idempotencyKey,saved.id,taskId,runId,context,http]);
    await client.query("UPDATE bronze.acquisition_intents SET status='completed',artifact_id=$2 WHERE idempotency_key=$1", [idempotencyKey,saved.id]);
    return { ...saved, artifact_id: saved.id };
  }
}
