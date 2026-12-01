import { assertCandidateRole } from './candidateRepository.js';
import { inTransaction } from './operations.js';
import { canonicalJson, candidateError } from './candidates/contract.js';
import { WORKBOOK_SOURCE_KEY, WORKBOOK_TERMS } from './localWorkbookDeposit.js';

export class LocalWorkbookRepository {
  constructor(pool) { assertCandidateRole(pool, 'ingest'); this.pool = pool; }
  async getSource() {
    const { rows: [source] } = await this.pool.query('SELECT * FROM bronze.sources WHERE source_key=$1', [WORKBOOK_SOURCE_KEY]);
    if (source?.kind !== 'local' || source.retention_allowed !== true || source.terms !== WORKBOOK_TERMS) throw candidateError('SOURCE_UNAUTHORIZED');
    return source;
  }
  async getSubmission(id) {
    const { rows: [row] } = await this.pool.query(`SELECT to_jsonb(a) AS submission,to_jsonb(s) AS source,m.manifest
      FROM bronze.artifacts a JOIN bronze.sources s ON s.id=a.source_id
      JOIN bronze.local_submission_manifests m ON m.artifact_id=a.id WHERE a.id=$1`, [id]);
    return row ?? {};
  }
  async guard({ lease, payload }) {
    return inTransaction(this.pool, async (client) => {
      await client.query("SET LOCAL statement_timeout='60s'");
      await client.query("SELECT catalogo_ops.record_local_workbook($1,$2,$3,'check',$4,NULL)", [lease.task.id, lease.attempt.id, lease.token, canonicalJson(payload)]);
    });
  }
  async recordDeposit({ lease, payload }) {
    return this.#record('deposit', lease, payload, null);
  }
  async recordExtraction({ lease, payload, encoded }) {
    return this.#record('extraction', lease, payload, encoded.bytes.toString('utf8'));
  }
  async #record(mode, lease, payload, envelope) {
    return inTransaction(this.pool, async (client) => {
      await client.query("SET LOCAL statement_timeout='60s'");
      const { rows: [{ result }] } = await client.query('SELECT catalogo_ops.record_local_workbook($1,$2,$3,$4,$5,$6) AS result',
        [lease.task.id, lease.attempt.id, lease.token, mode, canonicalJson(payload), envelope]);
      return result;
    });
  }
}
