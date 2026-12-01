import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { LOCAL_DATABASE_URL } from '../localSafety.js';
import { claimTask, createRun, creditStatus, enqueue, finishTask, inTransaction, reserveCredits, uncertainCredits } from './operations.js';

function fixture(replies = []) {
  const query = vi.fn(async (sql) => {
    if (['BEGIN', 'COMMIT', 'ROLLBACK'].includes(sql)) return { rows: [] };
    const reply = replies.shift();
    if (reply instanceof Error) throw reply;
    if (!reply) throw new Error(`Unexpected query: ${sql}`);
    return { rows: reply };
  });
  const client = { query, release: vi.fn() };
  const pool = { options: { connectionString: LOCAL_DATABASE_URL }, connect: vi.fn(async () => client) };
  return { pool, client, query };
}

describe('catalogue operational boundary', () => {
  it('rejects a remote pool before attempting a connection', async () => {
    const { pool } = fixture();
    pool.options.connectionString = 'postgresql://example.com:15422/postgres';
    await expect(inTransaction(pool, vi.fn())).rejects.toThrow();
    expect(pool.connect).not.toHaveBeenCalled();
  });

  it('commits successful work and releases the client', async () => {
    const { pool, query, client } = fixture();
    await expect(inTransaction(pool, async () => 42)).resolves.toBe(42);
    expect(query.mock.calls.map(([sql]) => sql)).toEqual(['BEGIN', 'COMMIT']);
    expect(client.release).toHaveBeenCalledOnce();
  });

  it('preserves the original failure when rollback also fails', async () => {
    const { pool, query, client } = fixture();
    const original = new Error('connection interrupted');
    query.mockImplementation(async (sql) => { if (sql === 'ROLLBACK') throw new Error('socket closed'); return { rows: [] }; });
    await expect(inTransaction(pool, async () => { throw original; })).rejects.toBe(original);
    expect(client.release).toHaveBeenCalledOnce();
  });

  it('rejects conflicting retry policy for the same idempotency key', async () => {
    const { pool, query } = fixture([[], [{ id: 'task', operation: 'acquire', payload: {}, max_attempts: 2 }]]);
    await expect(enqueue(pool, { runId: 'run', operation: 'acquire', idempotencyKey: 'document', maxAttempts: 3 })).rejects.toThrow('retry policy');
    expect(query).toHaveBeenLastCalledWith('ROLLBACK');
  });

  it('does not reclaim a task when a paid reservation appears after selection', async () => {
    const { pool, query } = fixture([[{ id: 'task', status: 'running', attempt_count: 1, max_attempts: 3 }], [{ paid: true }], []]);
    await expect(claimTask(pool, { workerId: 'worker' })).resolves.toBeNull();
    expect(query.mock.calls.some(([sql]) => sql.startsWith('UPDATE'))).toBe(false);
  });

  it('continues to a pending task after retiring an exhausted expired task in the same transaction', async () => {
    const { pool, query } = fixture([
      [{ id: 'exhausted', status: 'running', attempt_count: 3, max_attempts: 3 }], [{ paid: false }], [], [],
      [{ id: 'pending', status: 'pending', attempt_count: 0, max_attempts: 3 }], [{ paid: false }],
      [{ id: 'pending', attempt_count: 1 }], [{ id: 'attempt', task_id: 'pending', attempt_number: 1 }],
    ]);
    const result = await claimTask(pool, { runId: 'run', workerId: 'worker' });
    expect(result.task.id).toBe('pending');
    expect(result.attempt.task_id).toBe('pending');
    expect(query).toHaveBeenCalledWith("UPDATE catalogo_ops.tasks SET status='failed',lease_token=NULL,leased_until=NULL WHERE id=$1", ['exhausted']);
    const selections = query.mock.calls.filter(([sql]) => sql.startsWith('SELECT t.*'));
    expect(selections).toHaveLength(2);
    expect(selections.every(([, parameters]) => parameters[0] === 'run')).toBe(true);
    expect(query.mock.calls.filter(([sql]) => sql === 'BEGIN')).toHaveLength(1);
    expect(query.mock.calls.filter(([sql]) => sql === 'COMMIT')).toHaveLength(1);
    expect(pool.connect).toHaveBeenCalledOnce();
  });

  it('returns null only after selecting again when the remaining task is exhausted', async () => {
    const { pool, query } = fixture([
      [{ id: 'exhausted', status: 'running', attempt_count: 3, max_attempts: 3 }], [{ paid: false }], [], [], [],
    ]);
    await expect(claimTask(pool, { workerId: 'worker' })).resolves.toBeNull();
    expect(query.mock.calls.filter(([sql]) => sql.startsWith('SELECT t.*'))).toHaveLength(2);
    expect(query.mock.calls.some(([sql]) => sql.startsWith('INSERT INTO catalogo_ops.attempts'))).toBe(false);
    expect(query).toHaveBeenLastCalledWith('COMMIT');
  });

  it('continues to unpaid work after the paid reservation recheck fences a selected task', async () => {
    const { pool, query } = fixture([
      [{ id: 'paid', status: 'running', attempt_count: 1, max_attempts: 3 }], [{ paid: true }],
      [{ id: 'pending', status: 'pending', attempt_count: 0, max_attempts: 3 }], [{ paid: false }],
      [{ id: 'pending', attempt_count: 1 }], [{ id: 'attempt', attempt_number: 1 }],
    ]);
    expect((await claimTask(pool, { workerId: 'worker' })).task.id).toBe('pending');
    expect(query.mock.calls.filter(([sql]) => sql.startsWith('UPDATE'))
      .every(([, parameters]) => parameters[0] === 'pending')).toBe(true);
  });

  it('creates the next unpaid attempt with a fresh lease token', async () => {
    const { pool, query } = fixture([
      [{ id: 'task', status: 'running', attempt_count: 1, max_attempts: 3 }], [{ paid: false }], [],
      [{ id: 'task', attempt_count: 2 }], [{ id: 'attempt', attempt_number: 2 }],
    ]);
    const result = await claimTask(pool, { workerId: 'worker' });
    expect(result.attempt.attempt_number).toBe(2);
    expect(result.token).toMatch(/^[a-f0-9-]{36}$/);
    expect(query.mock.calls.find(([sql]) => sql.includes('worker_id=$2'))[1]).toEqual(['task', 'worker', result.token, 120000]);
  });

  it('rejects a stale completion without modifying the attempt', async () => {
    const { pool, query } = fixture([[]]);
    await expect(finishTask(pool, { taskId: 'task', attemptId: 'attempt', token: 'stale' })).rejects.toThrow('lease');
    expect(query.mock.calls.some(([sql]) => sql.startsWith('UPDATE'))).toBe(false);
  });

  it('blocks completion and retries while a charge is uncertain', async () => {
    const { pool, query } = fixture([[{ attempt_count: 1, max_attempts: 3 }], [{ id: 'attempt' }], [{ held: true, paid: true }]]);
    await expect(finishTask(pool, { taskId: 'task', attemptId: 'attempt', token: 'live', errorCode: 'TIMEOUT' })).rejects.toThrow('explicit reconciliation');
    expect(query.mock.calls.some(([sql]) => sql.startsWith('UPDATE'))).toBe(false);
  });

  it.each(['acquire', 'extract', 'normalize'])('finishes %s with a bounded cancellation fence in one connection and transaction', async (operation) => {
    const { pool, query, client } = fixture([[], [{ operation, run_id: 'run', attempt_count: 1, max_attempts: 3 }],
      [{ id: 'attempt' }], [{ operation, status: 'pending' }], [{ held: false, paid: false }], [], [{ id: 'task' }]]);
    expect(await finishTask(pool, { taskId: 'task', attemptId: 'attempt', token: 'live', requiredRunOperation: operation }))
      .toEqual({ status: 'succeeded' });
    expect(query.mock.calls[1][0]).toBe("SET LOCAL lock_timeout='10s'");
    expect(query).toHaveBeenCalledWith('SELECT operation,status FROM catalogo_ops.runs WHERE id=$1 FOR SHARE', ['run']);
    expect(query.mock.calls.filter(([sql]) => sql === 'BEGIN')).toHaveLength(1);
    expect(query.mock.calls.filter(([sql]) => sql === 'COMMIT')).toHaveLength(1);
    expect(pool.connect).toHaveBeenCalledOnce();
    expect(client.release).toHaveBeenCalledOnce();
  });

  it.each(['acquire', 'extract', 'normalize'].flatMap((operation) => ['cancelled', 'wrong-run-operation', 'wrong-task-operation', 'absent-run'].map((failure) => [operation, failure])))(
    'rolls back %s completion for %s before modifying state', async (operation, failure) => {
      const otherOperation = operation === 'acquire' ? 'extract' : 'acquire';
      const task = { operation: failure === 'wrong-task-operation' ? otherOperation : operation, run_id: 'run', attempt_count: 1 };
      const run = { operation: failure === 'wrong-run-operation' ? otherOperation : operation, status: failure === 'cancelled' ? 'cancelled' : 'pending' };
      const { pool, query } = fixture([[], [task], [{ id: 'attempt' }], failure === 'absent-run' ? [] : [run]]);
      await expect(finishTask(pool, { taskId: 'task', attemptId: 'attempt', token: 'live', requiredRunOperation: operation })).rejects.toThrow('Extraction run');
      expect(query.mock.calls.some(([sql]) => sql.startsWith('UPDATE'))).toBe(false);
      expect(query).toHaveBeenLastCalledWith('ROLLBACK');
    });

  it.each([
    [false, 'NETWORK_ERROR', 'pending'],
    [true, 'NETWORK_ERROR', 'failed'],
    [true, undefined, 'succeeded'],
  ])('settles reconciled paid=%s error=%s as %s', async (paid, errorCode, expected) => {
    const replies = [[{ attempt_count: 1, max_attempts: 3 }], [{ id: 'attempt' }], [{ held: false, paid }], []];
    if (errorCode) replies.push([]);
    replies.push([{ id: 'task' }]);
    const { pool, query } = fixture(replies);
    await expect(finishTask(pool, { taskId: 'task', attemptId: 'attempt', token: 'live', errorCode })).resolves.toEqual({ status: expected });
    expect(query.mock.calls.find(([sql]) => sql.includes('attempt_number=$3'))[1]).toEqual(['attempt', 'task', 1]);
  });

  it('rolls back completion if the lease expires while finishing', async () => {
    const { pool, query } = fixture([[{ attempt_count: 1, max_attempts: 3 }], [{ id: 'attempt' }], [{ held: false, paid: false }], [], []]);
    await expect(finishTask(pool, { taskId: 'task', attemptId: 'attempt', token: 'live' })).rejects.toThrow('expired before completion');
    expect(query).toHaveBeenLastCalledWith('ROLLBACK');
  });

  it.each([0, -1, 501, 1.5, undefined])('rejects invalid page count %s before connecting', async (pages) => {
    const { pool } = fixture();
    await expect(reserveCredits(pool, { attemptId: 'attempt', pages, token: 'live' })).rejects.toThrow('reservation');
    expect(pool.connect).not.toHaveBeenCalled();
  });

  it('requires a lease token and forwards bounded page units to SQL', async () => {
    const { pool, query } = fixture([[{ id: 'reservation' }]]);
    await expect(reserveCredits(pool, { attemptId: 'attempt', pages: 2 })).rejects.toThrow('reservation');
    expect(pool.connect).not.toHaveBeenCalled();
    await expect(reserveCredits(pool, { attemptId: 'attempt', pages: 2, token: 'live' })).resolves.toBe('reservation');
    expect(query).toHaveBeenCalledWith('SELECT catalogo_ops.reserve_credits($1,$2,$3) AS id', ['attempt', 2, 'live']);
  });
});

// Explicit opt-in: no dotenv, provider, Storage API or production configuration.
// DDL/data live only in a disposable database with uniquely named fixture roles.
describe.skipIf(process.env.CATALOGO_OPS_DATABASE_TESTS !== '1')('catalogue operations on isolated local PostgreSQL', () => {
  const suffix = randomBytes(6).toString('hex');
  const database = `catalogo_ops_fixture_${suffix}`;
  const roles = Object.fromEntries(['catalogo_api', 'catalogo_ingest', 'catalogo_reviewer', 'catalogo_publisher']
    .map((role) => [role, `${role}_${suffix}`]));
  let admin;
  let db;
  let ingest;
  let reviewer;
  let created = false;
  let connected = false;
  let installedVersions;

  beforeAll(async () => {
    const { default: pg } = await import('pg');
    admin = new pg.Client({ connectionString: LOCAL_DATABASE_URL, connectionTimeoutMillis: 5000 });
    await admin.connect();
    connected = true;
    installedVersions = (await admin.query('SELECT version FROM supabase_migrations.schema_migrations ORDER BY version')).rows;
    await admin.query(`CREATE DATABASE ${database}`);
    created = true;
    const url = new URL(LOCAL_DATABASE_URL);
    url.pathname = `/${database}`;
    db = new pg.Client({ connectionString: url.href });
    await db.connect();
    await db.query(`CREATE SCHEMA storage;
      CREATE TABLE storage.buckets(id text PRIMARY KEY,name text,public boolean,file_size_limit bigint);
      CREATE TABLE storage.objects(id uuid PRIMARY KEY,bucket_id text,name text);
      ALTER TABLE storage.buckets ENABLE ROW LEVEL SECURITY;
      ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY`);
    for (const migration of ['20261028025147_catalogo_foundation.sql', '20261028140817_catalogo_acquisition_ops.sql']) {
      let sql = await readFile(new URL(`../../supabase/migrations/${migration}`, import.meta.url), 'utf8');
      for (const [role, fixtureRole] of Object.entries(roles)) sql = sql.replaceAll(role, fixtureRole);
      await db.query(sql);
    }
    await db.query(`GRANT ${Object.values(roles).join(',')} TO CURRENT_USER WITH SET TRUE`);
    ingest = new pg.Pool({ connectionString: url.href, max: 12, options: `-c role=${roles.catalogo_ingest}` });
    reviewer = new pg.Pool({ connectionString: url.href, options: `-c role=${roles.catalogo_reviewer}` });
  }, 20000);

  afterAll(async () => {
    await Promise.all([ingest?.end(), reviewer?.end()]);
    if (db) await db.end();
    if (connected) {
      if (created) await admin.query(`DROP DATABASE ${database} WITH (FORCE)`);
      for (const role of Object.values(roles)) await admin.query(`DROP ROLE IF EXISTS ${role}`);
      expect((await admin.query('SELECT count(*)::int AS n FROM pg_database WHERE datname=$1', [database])).rows[0].n).toBe(0);
      expect((await admin.query('SELECT count(*)::int AS n FROM pg_roles WHERE rolname=ANY($1::text[])', [Object.values(roles)])).rows[0].n).toBe(0);
      expect((await admin.query('SELECT version FROM supabase_migrations.schema_migrations ORDER BY version')).rows).toEqual(installedVersions);
    }
    await admin?.end();
  }, 20000);

  async function work(maxAttempts = 3) {
    const run = await createRun(ingest, { operation: 'acquire', idempotencyKey: randomUUID() });
    const task = await enqueue(ingest, { runId: run.id, operation: 'fixture', idempotencyKey: 'original', maxAttempts });
    const lease = await claimTask(ingest, { runId: run.id, workerId: 'fixture' });
    return { run, task, lease };
  }

  async function budget(balance, unit = 1) {
    await db.query('TRUNCATE catalogo_ops.credit_reservations');
    await db.query(`UPDATE catalogo_ops.credit_budgets SET initial_balance=NULL,auto_recharge_disabled=NULL,
      verified_at=NULL,verification_reference=NULL,max_credits_per_page=NULL,cost_reference=NULL,suspended_reason='fixture reset'`);
    await reviewer.query('SELECT catalogo_ops.verify_credit_budget($1,true,$2,$3,$4)',
      [balance, 'Synthetic account evidence', unit, 'Synthetic conservative maximum cost']);
  }

  function reserve(lease, pages = 1) {
    return reserveCredits(ingest, { attemptId: lease.attempt.id, token: lease.token, pages });
  }

  function finish(lease, extra = {}) {
    return finishTask(ingest, { taskId: lease.task.id, attemptId: lease.attempt.id, token: lease.token, ...extra });
  }

  it('blocks detaching a paid attempt and keeps the original task unclaimable', async () => {
    await budget(50);
    const { run, task, lease } = await work();
    const target = await enqueue(ingest, { runId: run.id, operation: 'fixture', idempotencyKey: 'target' });
    const reservation = await reserve(lease);
    await expect(ingest.query('UPDATE catalogo_ops.attempts SET task_id=$2 WHERE id=$1', [lease.attempt.id, target.id]))
      .rejects.toMatchObject({ code: '42501' });
    await db.query("UPDATE catalogo_ops.tasks SET leased_until=clock_timestamp()-interval '1 second' WHERE id=$1", [task.id]);
    // Only the new, unpaid task may be claimed; the original remains fenced.
    const next = await claimTask(ingest, { runId: run.id, workerId: 'restart' });
    expect(next.task.id).toBe(target.id);
    expect(await claimTask(ingest, { runId: run.id, workerId: 'restart' })).toBeNull();
    await uncertainCredits(ingest, reservation);
    await uncertainCredits(ingest, reservation);
    expect(await claimTask(ingest, { runId: run.id, workerId: 'restart' })).toBeNull();
    expect((await creditStatus(ingest)).committed).toBe(1);
    expect((await db.query('SELECT task_id FROM catalogo_ops.attempts WHERE id=$1', [lease.attempt.id])).rows[0].task_id).toBe(task.id);
    // Even direct writes to permitted lifecycle columns cannot erase the paid
    // association or authorize another reservation for the original work.
    const forgedToken = randomUUID();
    await ingest.query(`UPDATE catalogo_ops.tasks SET status='running',lease_token=$2,
      leased_until=clock_timestamp()+interval '1 minute',attempt_count=2 WHERE id=$1`, [task.id, forgedToken]);
    const { rows: [forged] } = await ingest.query(`INSERT INTO catalogo_ops.attempts(task_id,attempt_number,status)
      VALUES($1,2,'running') RETURNING id`, [task.id]);
    await expect(reserveCredits(ingest, { attemptId: forged.id, token: forgedToken, pages: 1 })).rejects.toThrow('already has a paid request');
    expect((await creditStatus(ingest)).committed).toBe(1);
  });

  it('denies updates to every identity, association and retry-policy column', async () => {
    const { task, lease } = await work();
    const cases = [
      ['tasks', task.id, ['id', 'run_id', 'operation', 'idempotency_key', 'payload', 'max_attempts', 'created_at']],
      ['attempts', lease.attempt.id, ['id', 'task_id', 'attempt_number', 'started_at']],
    ];
    for (const [table, id, columns] of cases) {
      for (const column of columns) {
        await expect(ingest.query(`UPDATE catalogo_ops.${table} SET ${column}=${column} WHERE id=$1`, [id]))
          .rejects.toMatchObject({ code: '42501' });
      }
      await expect(ingest.query(`DELETE FROM catalogo_ops.${table} WHERE id=$1`, [id])).rejects.toMatchObject({ code: '42501' });
    }
  });

  it('preserves unpaid retry, expiration, completion and max-attempt handling', async () => {
    const { run, task, lease } = await work(2);
    await db.query("UPDATE catalogo_ops.tasks SET leased_until=clock_timestamp()-interval '1 second' WHERE id=$1", [task.id]);
    const retry = await claimTask(ingest, { runId: run.id, workerId: 'retry' });
    expect(retry.attempt.attempt_number).toBe(2);
    await expect(finish(lease)).rejects.toThrow('lease');
    expect(await finish(retry, { errorCode: 'FIXTURE_FAILURE' })).toEqual({ status: 'failed' });
    expect(await claimTask(ingest, { runId: run.id, workerId: 'retry' })).toBeNull();
    const success = await work();
    expect(await finish(success.lease)).toEqual({ status: 'succeeded' });
    const pending = await work();
    expect(await finish(pending.lease, { errorCode: 'FIXTURE_FAILURE' })).toEqual({ status: 'pending' });
  });

  it.each([[900, 500, 1, 100, 5], [7, 7, 2, 1, 3]])('enforces balance=%s cap=%s unit=%s under concurrent reservations', async (balance, cap, unit, pages, accepted) => {
    await budget(balance, unit);
    const jobs = await Promise.all(Array.from({ length: 10 }, () => work()));
    const results = await Promise.allSettled(jobs.map(({ lease }) => reserve(lease, pages)));
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(accepted);
    expect(results.filter((result) => result.status === 'rejected').every((result) => /cap exceeded/i.test(result.reason.message))).toBe(true);
    expect(await creditStatus(ingest)).toMatchObject({ cap, committed: accepted * unit * pages });
    await expect(reviewer.query("SELECT catalogo_ops.verify_credit_budget(999,true,'fixture',1,'fixture')")).rejects.toThrow('immutable');
  });

  it('requires a current token and serializes duplicate reservations', async () => {
    await budget(50, 2);
    const { lease } = await work();
    await expect(reserveCredits(ingest, { attemptId: lease.attempt.id, token: randomUUID(), pages: 1 })).rejects.toThrow('live task attempt');
    const results = await Promise.allSettled([reserve(lease, 2), reserve(lease, 2)]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.find((result) => result.status === 'rejected').reason.message).toMatch(/already has a paid request/);
    expect((await creditStatus(ingest)).committed).toBe(4);
    await expect(finish(lease, { errorCode: 'TIMEOUT' })).rejects.toThrow('explicit reconciliation');
  });

  it('locks the attempt before reserving and rejects a concurrently failed attempt', async () => {
    await budget(50);
    const { lease } = await work();
    const writer = await ingest.connect();
    let result;
    try {
      await writer.query('BEGIN');
      await writer.query("UPDATE catalogo_ops.attempts SET status='failed' WHERE id=$1", [lease.attempt.id]);
      result = reserve(lease).then(() => ({ ok: true }), (error) => ({ error }));
      // Observe an actual lock wait instead of depending on a timing-only race.
      let waiting = false;
      for (let i = 0; i < 100; i++) {
        const { rows: [state] } = await db.query(`SELECT EXISTS(SELECT 1 FROM pg_stat_activity
          WHERE datname=current_database() AND query LIKE 'SELECT catalogo_ops.reserve_credits%'
            AND wait_event_type='Lock') AS waiting`);
        if (state.waiting) { waiting = true; break; }
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      expect(waiting).toBe(true);
      await writer.query('COMMIT');
      expect((await result).error?.message).toMatch(/live task attempt/);
      expect((await creditStatus(ingest)).committed).toBe(0);
    } finally {
      await writer.query('ROLLBACK');
      writer.release();
      await result;
    }
  });

  it('keeps privileged functions private and budget writes unavailable to ingestion', async () => {
    for (const role of ['anon', 'authenticated', 'service_role', roles.catalogo_api, roles.catalogo_publisher]) {
      for (const signature of ['reserve_credits(uuid,integer,uuid)', 'uncertain_credits(uuid)',
        'verify_credit_budget(integer,boolean,text,integer,text)', 'reconcile_credits(uuid,integer,uuid)']) {
        expect((await db.query('SELECT has_function_privilege($1,$2,\'EXECUTE\') AS allowed', [role, `catalogo_ops.${signature}`])).rows[0].allowed).toBe(false);
      }
    }
    await expect(ingest.query("SELECT catalogo_ops.verify_credit_budget(50,true,'fixture',1,'fixture')")).rejects.toMatchObject({ code: '42501' });
    await expect(ingest.query('SELECT catalogo_ops.reconcile_credits($1,0,$2)', [randomUUID(), randomUUID()])).rejects.toMatchObject({ code: '42501' });
    await expect(ingest.query('UPDATE catalogo_ops.credit_budgets SET initial_balance=999')).rejects.toMatchObject({ code: '42501' });
    await expect(ingest.query('UPDATE catalogo_ops.credit_reservations SET reserved=0')).rejects.toMatchObject({ code: '42501' });
    const { rows } = await db.query(`SELECT proconfig FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='catalogo_ops' AND prosecdef`);
    expect(rows.length).toBeGreaterThanOrEqual(4);
    expect(rows.every((row) => row.proconfig?.includes('search_path=""'))).toBe(true);
  });
});
