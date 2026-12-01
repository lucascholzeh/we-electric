import { AsyncLocalStorage } from 'node:async_hooks';
import { assertCatalogPool } from './operations.js';
import { extractionError, UUID } from './extraction/persist.js';

export class FirecrawlPdfRepository {
  #pool;
  #context = new AsyncLocalStorage();
  constructor(pool) {
    assertCatalogPool(pool);
    if (new URL(pool.options.connectionString).username !== 'catalogo_ingest_local'
      || pool.options.options !== '-c role=catalogo_ingest') throw extractionError('INVALID_LOCAL_CONFIG');
    this.#pool = pool;
  }

  async getResponse(id) {
    if (!UUID.test(id)) throw extractionError('FIRECRAWL_PDF_INVALID');
    const { rows: [row] } = await this.#pool.query(`SELECT i.record,row_to_json(a) AS response
      FROM bronze.acquisition_intents i JOIN bronze.artifacts a ON a.id=i.artifact_id
      JOIN catalogo_ops.credit_reservations r ON r.id=i.response_reservation_id
      JOIN catalogo_ops.paid_requests p ON p.reservation_id=r.id AND p.context=i.record->'context'
      WHERE a.id=$1 AND i.status='completed' AND a.kind='response'
        AND r.unit_kind='request' AND r.request_contract_version=2`, [id]);
    if (!row) throw extractionError('FIRECRAWL_PDF_INVALID');
    return row;
  }

  async withExtractionLock(key, callback) {
    if (!/^[a-f0-9]{64}$/.test(key)) throw extractionError('INVALID_EXTRACTION_TASK');
    const client = await this.#pool.connect();
    let discard;
    try {
      await client.query("SET lock_timeout='10s'");
      await client.query('SELECT pg_advisory_lock(hashtextextended($1,743923))', [key]);
      return await this.#context.run({ client, key, authorized: null }, callback);
    } finally {
      try {
        await client.query('SELECT pg_advisory_unlock(hashtextextended($1,743923))', [key]);
        await client.query('RESET lock_timeout');
      } catch (error) { discard = error; }
      client.release(discard);
    }
  }

  async #record(mode, record = {}) {
    const state = this.#context.getStore();
    if (!state?.authorized) throw extractionError('EXTRACTION_AUTHORIZATION_REQUIRED');
    const { lease, payload } = state.authorized;
    const { rows: [row] } = await state.client.query('SELECT catalogo_ops.record_firecrawl_pdf($1,$2,$3,$4,$5,$6) AS result',
      [lease.task.id, lease.attempt.id, lease.token, payload, mode, record]);
    return row.result;
  }

  async withAuthorizedPdf({ lease, payload }, callback) {
    const state = this.#context.getStore();
    if (!state || state.authorized || state.key !== payload.extractionKey) throw extractionError('EXTRACTION_AUTHORIZATION_REQUIRED');
    try {
      await state.client.query('BEGIN');
      state.authorized = { lease, payload };
      const input = await this.#record('check');
      const result = await callback(input);
      await this.#record('check');
      await state.client.query('COMMIT');
      return result;
    } catch (error) {
      try { await state.client.query('ROLLBACK'); } catch { /* Preserve the first failure. */ }
      throw error;
    } finally { state.authorized = null; }
  }

  async recordDerived(manifest) { return (await this.#record('derive', manifest)).derived; }
  async recordExtraction(record) { return (await this.#record('extract', record)).child; }
}
