import { AsyncLocalStorage } from 'node:async_hooks';
import { assertCatalogPool } from './operations.js';
import { canonicalJson, extractionError, validateExtractionOriginal, UUID } from './extraction/persist.js';

export class ExtractionRepository {
  #pool;
  #context = new AsyncLocalStorage();
  constructor(pool) {
    assertCatalogPool(pool);
    if (new URL(pool.options.connectionString).username !== 'catalogo_ingest_local'
      || pool.options.options !== '-c role=catalogo_ingest') throw extractionError('INVALID_LOCAL_CONFIG');
    this.#pool = pool;
  }

  async getOriginal(id) {
    if (!UUID.test(id)) throw extractionError('INVALID_ORIGINAL');
    const { rows: [original] } = await this.#pool.query('SELECT * FROM bronze.artifacts WHERE id=$1', [id]);
    return original;
  }

  async withExtractionLock(key, callback) {
    if (!/^[a-f0-9]{64}$/.test(key)) throw extractionError('INVALID_EXTRACTION_TASK');
    const client = await this.#pool.connect();
    let discard;
    try {
      await client.query("SET lock_timeout='10s'");
      await client.query('SELECT pg_advisory_lock(hashtextextended($1,743922))', [key]);
      return await this.#context.run({ client, key, authorized: null }, callback);
    } finally {
      try {
        await client.query('SELECT pg_advisory_unlock(hashtextextended($1,743922))', [key]);
        await client.query('RESET lock_timeout');
      }
      catch (error) { discard = error; }
      client.release(discard);
    }
  }

  #state() {
    const state = this.#context.getStore();
    if (!state?.authorized) throw extractionError('EXTRACTION_AUTHORIZATION_REQUIRED');
    return state;
  }

  async #guard(client, lease, payload) {
    if (!UUID.test(lease?.task?.id) || !UUID.test(lease?.task?.run_id) || !UUID.test(lease?.attempt?.id) || !UUID.test(lease?.token)) throw extractionError('INVALID_EXTRACTION_TASK');
    const { rows: [task] } = await client.query(`SELECT *,leased_until>clock_timestamp() AS live
      FROM catalogo_ops.tasks WHERE id=$1 FOR UPDATE`, [lease.task.id]);
    const { rows: [attempt] } = await client.query('SELECT * FROM catalogo_ops.attempts WHERE id=$1 FOR UPDATE', [lease.attempt.id]);
    const { rows: [run] } = await client.query('SELECT * FROM catalogo_ops.runs WHERE id=$1 FOR SHARE', [lease.task.run_id]);
    if (!task || task.operation !== 'extract' || task.run_id !== lease.task.run_id || task.status !== 'running'
      || task.lease_token !== lease.token || task.live !== true || task.idempotency_key !== payload.extractionKey
      || canonicalJson(task.payload) !== canonicalJson(payload) || !attempt || attempt.task_id !== task.id
      || attempt.attempt_number !== task.attempt_count || attempt.status !== 'running' || !run || run.operation !== 'extract'
      || run.status === 'cancelled') throw extractionError('EXTRACTION_LEASE_REJECTED');
  }

  async withAuthorizedExtraction({ lease, payload }, callback) {
    const state = this.#context.getStore();
    if (!state || state.authorized || state.key !== payload.extractionKey) throw extractionError('EXTRACTION_AUTHORIZATION_REQUIRED');
    const { client } = state;
    try {
      await client.query('BEGIN');
      await this.#guard(client, lease, payload);
      const { rows: [original] } = await client.query('SELECT * FROM bronze.artifacts WHERE id=$1', [payload.originalArtifactId]);
      validateExtractionOriginal(original, payload);
      try { await client.query('SELECT catalogo_ops.lock_acquisition_source($1,$2)', [original.source_id, original.usage_terms]); }
      catch { throw extractionError('SOURCE_UNAUTHORIZED'); }
      await this.#guard(client, lease, payload);
      state.authorized = { lease, payload, original };
      const result = await callback(original);
      await this.assertLiveLease();
      await client.query('COMMIT');
      return result;
    } catch (error) {
      try { await client.query('ROLLBACK'); } catch { /* Preserve the first failure. */ }
      throw error;
    } finally { state.authorized = null; }
  }

  async assertLiveLease() {
    const { client, authorized: { lease, payload } } = this.#state();
    await this.#guard(client, lease, payload);
  }

  async findExtraction(path) {
    const { rows: [child] } = await this.#state().client.query('SELECT * FROM bronze.artifacts WHERE storage_path=$1', [path]);
    return child ?? null;
  }

  async recordExtraction({ original, payload, sha256, byteLength }) {
    const { client, key, authorized } = this.#state();
    if (original.id !== authorized.original.id || payload.extractionKey !== key || canonicalJson(payload) !== canonicalJson(authorized.payload)) throw extractionError('EXTRACTION_CONFLICT');
    const path = `extractions/${original.id}/${key}.json`;
    await this.assertLiveLease();
    const { rows: [saved] } = await client.query(`INSERT INTO bronze.artifacts(source_id,run_id,kind,parent_id,sha256,storage_bucket,
      storage_path,source_url,media_type,byte_length,edition,document_date,published_at,usage_terms,provenance_status)
      VALUES($1,$2,'extraction',$3,$4,'catalogo-artifacts',$5,$6,'application/json',$7,$8,$9,$10,$11,$12)
      ON CONFLICT(storage_path) DO NOTHING RETURNING *`, [original.source_id,authorized.lease.task.run_id,original.id,sha256,path,
      original.source_url,byteLength,original.edition,original.document_date,original.published_at,original.usage_terms,original.provenance_status]);
    return saved ?? this.findExtraction(path);
  }

}
