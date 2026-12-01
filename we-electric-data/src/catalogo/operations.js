import { randomUUID } from 'node:crypto';
import { assertLocalUrl } from '../localSafety.js';

export function assertCatalogPool(pool) {
  const value = pool?.options?.connectionString;
  assertLocalUrl(value, 'DATABASE_URL');
  if (new URL(value).port !== '15422') throw new Error('Catalog operations require local port 15422');
}

export async function inTransaction(pool, operation) {
  assertCatalogPool(pool);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await operation(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch { /* Preserve the original failure. */ }
    throw error;
  } finally { client.release(); }
}

export async function createRun(pool, { operation, idempotencyKey }) {
  if (typeof idempotencyKey !== 'string' || !idempotencyKey.trim() || idempotencyKey.length > 250) throw new Error('Invalid run key');
  return inTransaction(pool, async (client) => {
    await client.query(`INSERT INTO catalogo_ops.runs(operation,idempotency_key) VALUES ($1,$2) ON CONFLICT(idempotency_key) DO NOTHING`, [operation, idempotencyKey]);
    const { rows: [run] } = await client.query('SELECT * FROM catalogo_ops.runs WHERE idempotency_key=$1', [idempotencyKey]);
    if (run.operation !== operation) throw new Error('Run key already belongs to another operation');
    return run;
  });
}

export async function enqueue(pool, { runId, operation, idempotencyKey, payload = {}, maxAttempts = 3 }) {
  if (typeof idempotencyKey !== 'string' || !idempotencyKey.trim() || idempotencyKey.length > 250
    || !Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 10
    || !payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('Invalid task');
  return inTransaction(pool, async (client) => {
    await client.query(`INSERT INTO catalogo_ops.tasks(run_id,operation,idempotency_key,payload,max_attempts)
      VALUES ($1,$2,$3,$4,$5) ON CONFLICT(run_id,idempotency_key) DO NOTHING`, [runId, operation, idempotencyKey, payload, maxAttempts]);
    const { rows: [task] } = await client.query('SELECT * FROM catalogo_ops.tasks WHERE run_id=$1 AND idempotency_key=$2', [runId, idempotencyKey]);
    if (task.max_attempts !== maxAttempts) throw new Error('Task key already belongs to different retry policy');
    if (task.operation !== operation || JSON.stringify(task.payload) !== JSON.stringify(JSON.parse(JSON.stringify(payload)))) {
      // PostgreSQL jsonb canonical order differs from insertion order. Compare in SQL.
      const { rows: [{ same }] } = await client.query('SELECT operation=$2 AND payload=$3::jsonb AS same FROM catalogo_ops.tasks WHERE id=$1', [task.id, operation, payload]);
      if (!same) throw new Error('Task key already belongs to different work');
    }
    return task;
  });
}

export async function claimTask(pool, { workerId, leaseMs = 120_000, runId } = {}) {
  if (typeof workerId !== 'string' || !workerId.trim() || workerId.length > 100
    || !Number.isInteger(leaseMs) || leaseMs < 1000 || leaseMs > 300_000) throw new Error('Invalid worker lease');
  return inTransaction(pool, async (client) => {
    for (;;) {
      // Uncertain requests are deliberately excluded, including reservations whose
      // task lease expired before the worker could record the timeout.
      const { rows: [task] } = await client.query(`SELECT t.* FROM catalogo_ops.tasks t
        WHERE ($1::uuid IS NULL OR run_id=$1) AND available_at<=clock_timestamp()
          AND (status='pending' OR (status='running' AND leased_until<clock_timestamp()))
          AND NOT EXISTS (SELECT 1 FROM catalogo_ops.attempts a JOIN catalogo_ops.credit_reservations r ON r.attempt_id=a.id
            WHERE a.task_id=t.id)
        ORDER BY available_at,created_at,id FOR UPDATE SKIP LOCKED LIMIT 1`, [runId ?? null]);
      if (!task) return null;
      // A reservation can commit between the SELECT snapshot and taking the row
      // lock. Recheck under the lock using a fresh READ COMMITTED snapshot.
      const { rows: [{ paid }] } = await client.query(`SELECT EXISTS(SELECT 1 FROM catalogo_ops.attempts a
        JOIN catalogo_ops.credit_reservations r ON r.attempt_id=a.id WHERE a.task_id=$1) AS paid`, [task.id]);
      if (paid) continue;
      if (task.status === 'running') {
        await client.query(`UPDATE catalogo_ops.attempts SET status='failed',finished_at=clock_timestamp() WHERE task_id=$1 AND status='running'`, [task.id]);
      }
      if (task.attempt_count >= task.max_attempts) {
        await client.query("UPDATE catalogo_ops.tasks SET status='failed',lease_token=NULL,leased_until=NULL WHERE id=$1", [task.id]);
        continue;
      }
      const token = randomUUID();
      const { rows: [leased] } = await client.query(`UPDATE catalogo_ops.tasks SET status='running',worker_id=$2,lease_token=$3,
        leased_until=clock_timestamp()+$4*interval '1 millisecond',attempt_count=attempt_count+1 WHERE id=$1 RETURNING *`, [task.id, workerId, token, leaseMs]);
      const { rows: [attempt] } = await client.query(`INSERT INTO catalogo_ops.attempts(task_id,attempt_number,status)
        VALUES($1,$2,'running') RETURNING *`, [task.id, leased.attempt_count]);
      return { task: leased, attempt, token };
    }
  });
}

export async function finishTask(pool, { taskId, attemptId, token, errorCode, retryDelayMs = 0, requiredRunOperation }) {
  if (requiredRunOperation !== undefined && !['acquire', 'extract', 'normalize'].includes(requiredRunOperation)) throw new Error('Invalid completion operation');
  if (errorCode !== undefined && !/^[A-Z][A-Z0-9_]{0,79}$/.test(errorCode)) throw new Error('Invalid diagnostic code');
  if (!Number.isInteger(retryDelayMs) || retryDelayMs < 0 || retryDelayMs > 86_400_000) throw new Error('Invalid retry delay');
  return inTransaction(pool, async (client) => {
    if (requiredRunOperation) await client.query("SET LOCAL lock_timeout='10s'");
    const { rows: [task] } = await client.query(`SELECT * FROM catalogo_ops.tasks
      WHERE id=$1 AND lease_token=$2 AND status='running' AND leased_until>clock_timestamp() FOR UPDATE`, [taskId, token]);
    if (!task) throw new Error('Task lease is unavailable or expired');
    if (task.operation==='acquire_firecrawl') throw new Error('Paid request requires reviewer finalization');
    const { rows: [attempt] } = await client.query("SELECT * FROM catalogo_ops.attempts WHERE id=$1 AND task_id=$2 AND attempt_number=$3 AND status='running' FOR UPDATE", [attemptId, taskId, task.attempt_count]);
    if (!attempt) throw new Error('Attempt is unavailable');
    // Extraction/normalization completion shares one transaction with the run
    // cancellation fence. Holding a second pool connection here can exhaust it.
    if (requiredRunOperation) {
      const { rows: [run] } = await client.query('SELECT operation,status FROM catalogo_ops.runs WHERE id=$1 FOR SHARE', [task.run_id]);
      if (task.operation !== requiredRunOperation || !run || run.operation !== requiredRunOperation || run.status === 'cancelled') {
        throw new Error('Extraction run is unavailable or cancelled');
      }
    }
    const { rows: [{ held, paid }] } = await client.query(`SELECT
      EXISTS(SELECT 1 FROM catalogo_ops.credit_reservations WHERE attempt_id=$1 AND status IN ('reserved','uncertain')) AS held,
      EXISTS(SELECT 1 FROM catalogo_ops.credit_reservations WHERE attempt_id=$1) AS paid`, [attemptId]);
    if (held) throw new Error('Paid reservation requires explicit reconciliation; automatic retry is forbidden');
    const status = !errorCode ? 'succeeded' : !paid && task.attempt_count < task.max_attempts ? 'pending' : 'failed';
    await client.query('UPDATE catalogo_ops.attempts SET status=$2,finished_at=clock_timestamp() WHERE id=$1', [attemptId, errorCode ? 'failed' : 'succeeded']);
    if (errorCode) await client.query(`INSERT INTO catalogo_ops.errors(attempt_id,code,diagnostic) VALUES($1,$2,$3)`, [attemptId, errorCode, 'Operation failed; consult preserved evidence using the attempt identifier']);
    const { rows: [finished] } = await client.query(`UPDATE catalogo_ops.tasks SET status=$2,lease_token=NULL,leased_until=NULL,
      available_at=clock_timestamp()+$3*interval '1 millisecond'
      WHERE id=$1 AND lease_token=$4 AND leased_until>clock_timestamp() RETURNING id`, [taskId, status, retryDelayMs, token]);
    if (!finished) throw new Error('Task lease expired before completion');
    return { status };
  });
}

export async function creditStatus(pool) {
  assertCatalogPool(pool);
  const { rows: [budget] } = await pool.query(`SELECT b.*,coalesce((SELECT sum(CASE WHEN r.status='reconciled' THEN r.charged ELSE r.reserved END)
    FROM catalogo_ops.credit_reservations r WHERE r.budget_provider=b.provider AND r.status<>'released'),0)::int AS committed
    FROM catalogo_ops.credit_budgets b WHERE provider='firecrawl'`);
  return budget;
}

export async function reserveCredits(pool, { attemptId, pages, token }) {
  if (!Number.isInteger(pages) || pages < 1 || pages > 500 || typeof token !== 'string' || !token) throw new Error('Invalid fenced page reservation');
  return inTransaction(pool, async (client) => (await client.query('SELECT catalogo_ops.reserve_credits($1,$2,$3) AS id', [attemptId, pages, token])).rows[0].id);
}

export async function uncertainCredits(pool, reservationId) {
  return inTransaction(pool, async (client) => { await client.query('SELECT catalogo_ops.uncertain_credits($1)', [reservationId]); });
}

export async function approvePaidPolicy(pool,{ idempotencyKey,availableBalance,hostedReference,balanceReference,rechargeReference,costReference,accountOptionsReference }) {
  const refs = [hostedReference,balanceReference,rechargeReference,costReference,accountOptionsReference];
  if (typeof idempotencyKey!=='string'||!idempotencyKey.trim()||idempotencyKey.length>250
    || /authorization\s*:|bearer\s+\S+|\bfc-[a-z0-9_-]{16,}/iu.test(idempotencyKey)
    || !Number.isSafeInteger(availableBalance)||availableBalance<0
    || refs.some((ref) => typeof ref!=='string'||!ref.trim()||Buffer.byteLength(ref)>4096
      || /authorization\s*:|bearer\s+\S+|\bfc-[a-z0-9_-]{16,}/iu.test(ref))) throw new Error('Invalid paid policy evidence');
  return inTransaction(pool,async (client) => (await client.query('SELECT catalogo_ops.approve_paid_policy($1,$2,$3,$4,$5,$6,$7) AS id',
    [idempotencyKey,availableBalance,...refs])).rows[0].id);
}
