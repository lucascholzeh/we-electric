import { assertCatalogPool } from './operations.js';
import { goldError, validateGoldInput } from './gold.js';

const ERRORS = new Set(['GOLD_INVALID_INPUT', 'GOLD_IDEMPOTENCY_CONFLICT', 'GOLD_CAS_CONFLICT',
  'GOLD_REVISION_UNAVAILABLE', 'GOLD_NO_ACTIVE_REVISION', 'GOLD_STALE_REVISION', 'GOLD_EMPTY_REVISION',
  'GOLD_AUTHORITY_REVOKED', 'GOLD_VALIDATION_FAILED', 'GOLD_ROLE_FORBIDDEN', 'GOLD_SERIALIZABLE_REQUIRED',
  'GOLD_TRANSACTION_RETRY_EXHAUSTED', 'GOLD_OPERATION_FAILED', 'INVALID_LOCAL_CONFIG', 'LOCAL_ONLY']);

export function goldDiagnosticCode(error) {
  if (ERRORS.has(error?.code)) return error.code;
  if (error?.code === 'P0001' && ERRORS.has(error.message)) return error.message;
  if (error?.code === '42501') return 'GOLD_ROLE_FORBIDDEN';
  if (['40001', '40P01'].includes(error?.code)) return 'GOLD_TRANSACTION_RETRY_EXHAUSTED';
  return 'GOLD_OPERATION_FAILED';
}

export class GoldRepository {
  constructor(pool, role = 'reviewer') {
    assertCatalogPool(pool);
    const url = new URL(pool.options.connectionString);
    if (!['reviewer', 'publisher'].includes(role) || url.pathname !== '/postgres' || url.search || url.hash
      || url.username !== `catalogo_${role}_local` || pool.options.options !== `-c role=catalogo_${role}`) throw goldError('INVALID_LOCAL_CONFIG');
    this.pool = pool;
    this.role = role;
  }

  async transaction(operation, readOnly = false) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const client = await this.pool.connect();
      try {
        await client.query(readOnly ? 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY' : 'BEGIN ISOLATION LEVEL SERIALIZABLE');
        await client.query("SET LOCAL lock_timeout='10s'; SET LOCAL statement_timeout='120s'");
        const result = await operation(client);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        try { await client.query('ROLLBACK'); } catch { /* Preserve the operation's error. */ }
        if (!['40001', '40P01'].includes(error.code) || attempt === 2) throw goldError(goldDiagnosticCode(error));
      } finally { client.release(); }
    }
  }

  async mutate(operation, input) {
    input = validateGoldInput(operation, input);
    const role = ['activate', 'rollback'].includes(operation) ? 'publisher' : 'reviewer';
    if (this.role !== role) throw goldError('GOLD_ROLE_FORBIDDEN');
    const calls = {
      build: ['build_gold_revision', [input.key, input.description]],
      validate: ['validate_revision', [input.revisionId, input.reason]],
      activate: ['activate_revision', [input.key, input.revisionId, input.expectedPublicationId, input.reason]],
      rollback: ['rollback_revision', [input.key, input.revisionId, input.expectedPublicationId, input.reason]],
    };
    const [name, values] = calls[operation];
    return this.transaction(async (client) => {
      const { rows: [row] } = await client.query(`SELECT catalogo_ops.${name}(${values.map((_, index) => `$${index + 1}`).join(',')}) AS result`, values);
      return operation === 'validate' ? { revisionId: input.revisionId, status: 'validated' } : row.result;
    });
  }

  build(input) { return this.mutate('build', input); }
  validate(input) { return this.mutate('validate', input); }
  activate(input) { return this.mutate('activate', input); }
  rollback(input) { return this.mutate('rollback', input); }

  async show(input) {
    const { revisionId } = validateGoldInput('show', input);
    if (this.role !== 'reviewer') throw goldError('GOLD_ROLE_FORBIDDEN');
    return this.transaction(async (client) => {
      const { rows: [revision] } = await client.query('SELECT * FROM gold.read_revision($1::uuid)', [revisionId]);
      if (!revision) throw goldError('GOLD_REVISION_UNAVAILABLE');
      const { rows: vehicles } = await client.query('SELECT * FROM gold.read_vehicles($1::uuid)', [revisionId]);
      const { rows: values } = await client.query('SELECT * FROM gold.read_values($1::uuid)', [revisionId]);
      const rows = [...vehicles, ...values];
      const expirations = [revision, ...rows].map((row) => row.expires_at).filter(Boolean).map((value) => new Date(value).getTime());
      const states = {};
      for (const value of values) {
        const state = value.effective_state;
        if (state) states[state] = (states[state] ?? 0) + 1;
      }
      return { revisionId: revision.revision_id, evaluatedAt: revision.evaluated_at,
        expiresAt: expirations.length ? new Date(Math.min(...expirations)).toISOString() : null,
        counts: { vehicles: vehicles.length, values: values.length, states }, vehicles, values };
    }, true);
  }
}
