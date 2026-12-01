// Real PostgreSQL concurrency and private Storage, exclusively on local loopback.
// The disposable database/roles and every uploaded synthetic object are removed.
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { manageLocal } from './supabase-local.mjs';
import { assertLocalUrl } from '../src/localSafety.js';
import { createRun, enqueue, claimTask, finishTask, reserveCredits, uncertainCredits, creditStatus } from '../src/catalogo/operations.js';
import { ArtifactRepository } from '../src/catalogo/artifactRepository.js';
import { PrivateLocalStorage } from '../src/catalogo/privateStorage.js';
import { acquireArtifact, acquisitionHash } from '../src/catalogo/acquisition/acquire.js';
import { createCatalogRuntime } from '../src/catalogo/runtime.js';

process.env.WE_ENV = 'local';
const { databaseOptions, storageOptions } = await import('../src/config.js');
const { default: pg } = await import('pg');
const options = databaseOptions();
const storageConfig = storageOptions();
assert.equal(new URL(assertLocalUrl(options.connectionString, 'DATABASE_URL')).port, '15422');
assert.equal(new URL(assertLocalUrl(storageConfig.url, 'SUPABASE_URL')).port, '15421');
const suffix = randomBytes(5).toString('hex');
const database = `catalogo_acquisition_fixture_${suffix}`;
const roleNames = ['catalogo_api', 'catalogo_ingest', 'catalogo_reviewer', 'catalogo_publisher'];
const roles = Object.fromEntries(roleNames.map((role) => [role, `${role}_${suffix}`]));
const admin = new pg.Client(options);
const pools = [];
const uploaded = new Set();
const checks = [];
let fixture;
let created = false;
let connected = false;
let installedVersions;

async function scalar(sql, values = [], client = fixture) {
  return Object.values((await client.query(sql, values)).rows[0])[0];
}

async function check(name, body) {
  await body();
  checks.push(name);
}

function makePool(connectionString, role) {
  const pool = new pg.Pool({ connectionString, max: 16, ...(role ? { options: `-c role=${roles[role]}` } : {}) });
  pools.push(pool);
  return pool;
}

async function runTask(pool, key = randomUUID(), maxAttempts = 3) {
  const run = await createRun(pool, { operation: 'acquire', idempotencyKey: key });
  const task = await enqueue(pool, { runId: run.id, operation: 'fixture', idempotencyKey: key, maxAttempts });
  return { run, task, lease: await claimTask(pool, { workerId: 'fixture', runId: run.id }) };
}

async function expire(taskId) {
  await fixture.query("UPDATE catalogo_ops.tasks SET leased_until=clock_timestamp()-interval '1 second' WHERE id=$1", [taskId]);
}

function finishInput(lease, extra = {}) {
  return { taskId: lease.task.id, attemptId: lease.attempt.id, token: lease.token, ...extra };
}

// Reset only the disposable database between independent budget scenarios.
async function resetBudget() {
  // Response intents now reference reservations; preserve that recovery ledger.
  // This suite has no response intents, so only its disposable budget rows go.
  await fixture.query('DELETE FROM catalogo_ops.credit_reservations');
  await fixture.query(`UPDATE catalogo_ops.credit_budgets SET initial_balance=NULL,auto_recharge_disabled=NULL,
    verified_at=NULL,verification_reference=NULL,suspended_reason='fixture reset',max_credits_per_page=NULL,cost_reference=NULL`);
}

async function verifyBudget(reviewer, balance, creditsPerPage = 1) {
  await reviewer.query('SELECT catalogo_ops.verify_credit_budget($1,true,$2,$3,$4)',
    [balance, 'Synthetic account evidence; no provider call', creditsPerPage, 'Synthetic conservative page-cost evidence']);
}

try {
  // Wrapper checks Docker image, every host binding, and isolated CLI status.
  await manageLocal('check');
  await admin.connect();
  connected = true;
  installedVersions = (await admin.query('SELECT version FROM supabase_migrations.schema_migrations ORDER BY version')).rows.map((row) => row.version);
  await admin.query(`CREATE DATABASE ${database}`);
  created = true;
  const url = new URL(options.connectionString);
  url.pathname = `/${database}`;
  fixture = new pg.Client({ connectionString: url.href });
  await fixture.connect();
  // Storage API is real on 15421. This minimal shape is only for migration DDL
  // in the disposable DB; Storage policies are tested in verify-catalogo-schema.
  await fixture.query(`CREATE SCHEMA storage;
    CREATE TABLE storage.buckets(id text PRIMARY KEY,name text NOT NULL,public boolean,file_size_limit bigint);
    CREATE TABLE storage.objects(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),bucket_id text REFERENCES storage.buckets,name text);
    ALTER TABLE storage.buckets ENABLE ROW LEVEL SECURITY;
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY`);
  const directory = new URL('../supabase/migrations/', import.meta.url);
  const names = (await readdir(directory)).filter((name) => /^\d{14}_[a-z0-9_]+\.sql$/.test(name)).sort();
  assert.ok(names.some((name) => name.endsWith('_catalogo_acquisition_ops.sql')));
  assert.ok(names.some((name) => name.endsWith('_catalogo_acquisition_recovery.sql')));
  const sourceAuthorizationMigration = names.find((name) => name.endsWith('_catalogo_source_authorization.sql'));
  assert.ok(sourceAuthorizationMigration, 'Source authorization upgrade migration is required');
  let existingSource;
  for (const name of names) {
    if (name === sourceAuthorizationMigration) {
      // Reproduce the installed grant using the real restricted role before the
      // upgrade. The same source must survive and support acquisition afterward.
      await fixture.query(`GRANT ${roles.catalogo_ingest} TO CURRENT_USER WITH SET TRUE`);
      await fixture.query('BEGIN');
      try {
        await fixture.query(`SET LOCAL ROLE ${roles.catalogo_ingest}`);
        assert.equal(await scalar('SELECT current_user'), roles.catalogo_ingest);
        assert.equal(await scalar('SELECT rolsuper OR rolbypassrls FROM pg_roles WHERE rolname=current_user'), false);
        existingSource = await scalar(`INSERT INTO bronze.sources(source_key,kind,name,terms,retention_allowed)
          VALUES($1,'local','Synthetic fixture','Synthetic integration fixture',true)
          RETURNING row_to_json(sources)`, [`acquisition-${suffix}`]);
        await fixture.query('COMMIT');
      } catch (error) {
        await fixture.query('ROLLBACK');
        throw error;
      }
    }
    let sql = await readFile(new URL(name, directory), 'utf8');
    assert.ok(sql.trim(), `Migration vazia: ${name}`);
    for (const role of roleNames) sql = sql.replace(new RegExp(`\\b${role}\\b`, 'g'), roles[role]);
    await fixture.query(sql);
    if (name === sourceAuthorizationMigration) {
      await check('source-authorization-upgrade-preserves-preexisting-ingest-source', async () => {
        assert.deepEqual(await scalar('SELECT row_to_json(s) FROM bronze.sources s WHERE id=$1', [existingSource.id]), existingSource);
      });
    }
  }
  await fixture.query(`GRANT ${Object.values(roles).join(',')} TO CURRENT_USER WITH SET TRUE`);
  const ingest = makePool(url.href, 'catalogo_ingest');
  const reviewer = makePool(url.href, 'catalogo_reviewer');

  await check('source-permissions-use-real-nonsuperuser-nobypassrls-roles', async () => {
    for (const [role, pool] of [['catalogo_ingest', ingest], ['catalogo_reviewer', reviewer]]) {
      assert.deepEqual((await pool.query(`SELECT current_user AS role,rolsuper,rolbypassrls
        FROM pg_roles WHERE rolname=current_user`)).rows,
      [{ role: roles[role], rolsuper: false, rolbypassrls: false }]);
      assert.equal(await scalar("SELECT has_table_privilege(current_user,'bronze.sources','SELECT')", [], pool), true);
    }
  });

  await check('ingest-cannot-register-source-with-or-without-self-approved-retention', async () => {
    for (const retention of [true, false]) {
      await assert.rejects(ingest.query(`INSERT INTO bronze.sources(source_key,kind,name,terms,retention_allowed)
        VALUES($1,'local','Forbidden collector source',$2,$3)`,
      [`ingest-denied-${retention}-${suffix}`, retention ? 'Self-approved terms' : null, retention]), { code: '42501' });
    }
    assert.equal(await scalar("SELECT count(*)::int FROM bronze.sources WHERE source_key LIKE $1", [`ingest-denied-%-${suffix}`]), 0);
  });

  await check('ingest-source-update-delete-and-truncate-denied-with-sqlstate-42501', async () => {
    for (const sql of ["UPDATE bronze.sources SET terms='Self-approved terms' WHERE id=$1",
      'UPDATE bronze.sources SET retention_allowed=false WHERE id=$1',
      "UPDATE bronze.sources SET name='Collector mutation' WHERE id=$1",
      'DELETE FROM bronze.sources WHERE id=$1']) {
      await assert.rejects(ingest.query(sql, [existingSource.id]), { code: '42501' });
    }
    await assert.rejects(ingest.query('TRUNCATE bronze.sources CASCADE'), { code: '42501' });
    assert.deepEqual(await scalar('SELECT row_to_json(s) FROM bronze.sources s WHERE id=$1', [existingSource.id]), existingSource);
  });

  await check('source-rls-denies-ingest-writes-even-with-a-temporary-table-grant', async () => {
    // Exercise RLS separately from the revoked ACL. Each grant and any possible
    // mutation are confined to a rolled-back transaction in the disposable DB.
    for (const privilege of ['INSERT', 'UPDATE', 'DELETE']) {
      await fixture.query('BEGIN');
      try {
        await fixture.query(`GRANT ${privilege} ON bronze.sources TO ${roles.catalogo_ingest}`);
        await fixture.query(`SET LOCAL ROLE ${roles.catalogo_ingest}`);
        if (privilege === 'INSERT') {
          await assert.rejects(fixture.query(`INSERT INTO bronze.sources(source_key,kind,name,terms,retention_allowed)
            VALUES($1,'local','Forbidden RLS fixture','Self-approved terms',true)`, [`rls-denied-${suffix}`]), { code: '42501' });
        } else {
          const sql = privilege === 'UPDATE' ? 'UPDATE bronze.sources SET retention_allowed=false WHERE id=$1'
            : 'DELETE FROM bronze.sources WHERE id=$1';
          assert.equal((await fixture.query(sql, [existingSource.id])).rowCount, 0);
        }
      } finally { await fixture.query('ROLLBACK'); }
    }
    assert.deepEqual(await scalar('SELECT row_to_json(s) FROM bronze.sources s WHERE id=$1', [existingSource.id]), existingSource);
    for (const privilege of ['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) {
      assert.equal(await scalar('SELECT has_table_privilege($1,\'bronze.sources\',$2)', [roles.catalogo_ingest, privilege]), false);
    }
  });

  await check('reviewer-registers-source-and-updates-only-terms-and-retention', async () => {
    const row = await scalar(`INSERT INTO bronze.sources(source_key,kind,name)
      VALUES($1,'local','Reviewer registered fixture') RETURNING row_to_json(sources)`, [`reviewer-${suffix}`], reviewer);
    assert.equal(row.retention_allowed, false);
    assert.equal(row.terms, null);
    const registeredApproval = await scalar(`INSERT INTO bronze.sources(source_key,kind,name,terms,retention_allowed)
      VALUES($1,'local','Reviewer approved fixture','Reviewer-authorized registration',true)
      RETURNING retention_allowed`, [`reviewer-approved-${suffix}`], reviewer);
    assert.equal(registeredApproval, true);
    const approved = (await reviewer.query(`UPDATE bronze.sources SET terms=$2,retention_allowed=true WHERE id=$1
      RETURNING terms,retention_allowed`, [row.id, 'Reviewer-approved terms'])).rows;
    assert.deepEqual(approved, [{ terms: 'Reviewer-approved terms', retention_allowed: true }]);
    assert.deepEqual((await ingest.query('SELECT terms,retention_allowed FROM bronze.sources WHERE id=$1', [row.id])).rows, approved);
    await reviewer.query('UPDATE bronze.sources SET retention_allowed=false WHERE id=$1', [row.id]);
    assert.equal(await scalar('SELECT retention_allowed FROM bronze.sources WHERE id=$1', [row.id], reviewer), false);
    for (const assignment of ["id=gen_random_uuid()", "source_key='forbidden-reviewer-key'", "kind='manufacturer'",
      "name='Forbidden reviewer metadata'", "created_at=clock_timestamp()"]) {
      await assert.rejects(reviewer.query(`UPDATE bronze.sources SET ${assignment} WHERE id=$1`, [row.id]), { code: '42501' });
    }
    await assert.rejects(reviewer.query('DELETE FROM bronze.sources WHERE id=$1', [row.id]), { code: '42501' });
    await assert.rejects(reviewer.query('TRUNCATE bronze.sources CASCADE'), { code: '42501' });
    assert.deepEqual(await scalar('SELECT row_to_json(s) FROM bronze.sources s WHERE id=$1', [row.id], reviewer),
      { ...row, terms: 'Reviewer-approved terms', retention_allowed: false });
  });

  await check('attempt-task-ownership-fences-paid-retries', async () => {
    await verifyBudget(reviewer, 50);
    const original = await runTask(ingest);
    const target = await enqueue(ingest, { runId: original.run.id, operation: 'fixture', idempotencyKey: 'ownership-target' });
    const reservation = await reserveCredits(ingest, { attemptId: original.lease.attempt.id, pages: 1, token: original.lease.token });
    let denied = false;
    try { await ingest.query('UPDATE catalogo_ops.attempts SET task_id=$2 WHERE id=$1', [original.lease.attempt.id, target.id]); }
    catch (error) { assert.match(error.message, /permission|immutable|ownership/i); denied = true; }
    if (!denied) {
      await expire(original.task.id);
      const reclaimed = await claimTask(ingest, { runId: original.run.id, workerId: 'ownership-bypass' });
      const second = reclaimed && await reserveCredits(ingest, { attemptId: reclaimed.attempt.id, pages: 1, token: reclaimed.token });
      assert.fail(JSON.stringify({ invariant: 'attempt-task-ownership', moved: true,
        reclaimedOriginal: reclaimed?.task.id === original.task.id, secondPaidReservation: !!second && second !== reservation }));
    }
    assert.equal(await scalar('SELECT task_id FROM catalogo_ops.attempts WHERE id=$1', [original.lease.attempt.id]), original.task.id);
    await assert.rejects(ingest.query('UPDATE catalogo_ops.attempts SET attempt_number=2 WHERE id=$1', [original.lease.attempt.id]), /permission|immutable/i);
    const otherRun = await createRun(ingest, { operation: 'acquire', idempotencyKey: 'ownership-other-run' });
    await assert.rejects(ingest.query('UPDATE catalogo_ops.tasks SET run_id=$2 WHERE id=$1', [original.task.id, otherRun.id]), /permission|immutable/i);
    await assert.rejects(ingest.query("UPDATE catalogo_ops.tasks SET payload='{}',max_attempts=10 WHERE id=$1", [original.task.id]), /permission|immutable/i);
    await expire(original.task.id);
    const next = await claimTask(ingest, { runId: original.run.id, workerId: 'ownership-fenced' });
    assert.equal(next.task.id, target.id);
    assert.equal(await claimTask(ingest, { runId: original.run.id, workerId: 'no-second-paid-attempt' }), null);
    assert.equal(await scalar('SELECT count(*)::int FROM catalogo_ops.attempts WHERE task_id=$1', [original.task.id]), 1);
    assert.equal(await scalar('SELECT count(*)::int FROM catalogo_ops.credit_reservations WHERE attempt_id=$1', [original.lease.attempt.id]), 1);
    await resetBudget();
  });

  await check('concurrent-claims-idempotency-and-terminal-success', async () => {
    const run = await createRun(ingest, { operation: 'acquire', idempotencyKey: 'concurrent' });
    assert.equal((await createRun(ingest, { operation: 'acquire', idempotencyKey: 'concurrent' })).id, run.id);
    await assert.rejects(createRun(ingest, { operation: 'discover', idempotencyKey: 'concurrent' }), /another operation/);
    const inputs = Array.from({ length: 12 }, (_, i) => ({ runId: run.id, operation: 'fixture', idempotencyKey: `task-${i}`, payload: { z: i, a: true } }));
    const tasks = await Promise.all(inputs.map((input) => enqueue(ingest, input)));
    assert.equal((await enqueue(ingest, { ...inputs[0], payload: { a: true, z: 0 } })).id, tasks[0].id);
    await assert.rejects(enqueue(ingest, { ...inputs[0], payload: { a: false, z: 0 } }), /different work/);
    const claims = await Promise.all(Array.from({ length: 16 }, (_, i) => claimTask(ingest, { runId: run.id, workerId: `worker-${i}` })));
    const leases = claims.filter(Boolean);
    assert.equal(leases.length, 12);
    assert.equal(new Set(leases.map((lease) => lease.task.id)).size, 12);
    assert.ok(leases.every((lease) => lease.attempt.attempt_number === 1));
    await Promise.all(leases.map((lease) => finishTask(ingest, finishInput(lease))));
    assert.equal(await claimTask(ingest, { runId: run.id, workerId: 'restart' }), null);
  });

  await check('expired-leases-stale-tokens-resume-and-max-attempts', async () => {
    const { run, task, lease } = await runTask(ingest);
    await expire(task.id);
    await assert.rejects(finishTask(ingest, finishInput(lease)), /lease.*expired/);
    const resumed = await claimTask(ingest, { runId: run.id, workerId: 'restart' });
    assert.equal(resumed.task.id, task.id);
    assert.equal(resumed.attempt.attempt_number, 2);
    assert.notEqual(resumed.token, lease.token);
    await assert.rejects(finishTask(ingest, finishInput(lease)), /lease.*expired/);
    assert.equal(await scalar('SELECT status FROM catalogo_ops.attempts WHERE id=$1', [lease.attempt.id]), 'failed');
    assert.deepEqual(await finishTask(ingest, finishInput(resumed, { errorCode: 'FIXTURE_FAILURE' })), { status: 'pending' });
    const last = await claimTask(ingest, { runId: run.id, workerId: 'last' });
    assert.equal(last.attempt.attempt_number, 3);
    assert.deepEqual(await finishTask(ingest, finishInput(last, { errorCode: 'FIXTURE_FAILURE' })), { status: 'failed' });
    assert.equal(await claimTask(ingest, { runId: run.id, workerId: 'exhausted' }), null);
  });

  await check('budget-fail-closed-account-cost-and-function-permissions', async () => {
    const { lease } = await runTask(ingest);
    await assert.rejects(reserveCredits(ingest, { attemptId: lease.attempt.id, pages: 1, token: lease.token }), /suspended/i);
    for (const auto of [null, false]) await assert.rejects(reviewer.query('SELECT catalogo_ops.verify_credit_budget(800,$1,$2,1,$3)', [auto, 'fixture', 'fixture']), /evidence|required/i);
    await assert.rejects(reviewer.query("SELECT catalogo_ops.verify_credit_budget(800,true,'fixture')"), /evidence|required/i);
    for (const role of ['anon', 'authenticated', 'service_role', 'catalogo_api', 'catalogo_publisher']) {
      const actual = roles[role] ?? role;
      assert.equal(await scalar(`SELECT has_function_privilege($1,'catalogo_ops.reserve_credits(uuid,integer,uuid)','EXECUTE')`, [actual]), false);
      assert.equal(await scalar(`SELECT has_function_privilege($1,'catalogo_ops.verify_credit_budget(integer,boolean,text,integer,text)','EXECUTE')`, [actual]), false);
      assert.equal(await scalar(`SELECT has_function_privilege($1,'catalogo_ops.reconcile_credits(uuid,integer,uuid)','EXECUTE')`, [actual]), false);
    }
    await assert.rejects(ingest.query("SELECT catalogo_ops.verify_credit_budget(800,true,'fixture',1,'fixture')"), /permission denied/i);
    await assert.rejects(ingest.query("UPDATE catalogo_ops.credit_budgets SET initial_balance=9999"), /permission denied/i);
    await assert.rejects(ingest.query("UPDATE catalogo_ops.credit_reservations SET reserved=0"), /permission denied/i);
    assert.ok((await fixture.query(`SELECT proconfig FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='catalogo_ops' AND prosecdef`)).rows.every((row) => row.proconfig?.includes('search_path=""')));
  });

  for (const [balance, cap, unit, pages, expected] of [[900, 500, 1, 100, 5], [7, 7, 2, 1, 3]]) {
    await check(`concurrent-budget-cap-${cap}-credit-unit-${unit}`, async () => {
      await resetBudget();
      await verifyBudget(reviewer, balance, unit);
      const leases = await Promise.all(Array.from({ length: 10 }, async () => (await runTask(ingest)).lease));
      const reservations = await Promise.allSettled(leases.map((lease) => reserveCredits(ingest, { attemptId: lease.attempt.id, pages, token: lease.token })));
      assert.equal(reservations.filter((result) => result.status === 'fulfilled').length, expected);
      assert.ok(reservations.filter((result) => result.status === 'rejected').every((result) => /cap exceeded/i.test(result.reason.message)));
      const budget = await creditStatus(ingest);
      assert.equal(budget.cap, cap);
      assert.equal(budget.committed, expected * unit * pages);
      assert.ok(budget.committed <= cap);
      await assert.rejects(verifyBudget(reviewer, balance + 1, unit), /immutable/i);
    });
  }

  await check('reservation-live-token-idempotency-uncertainty-no-paid-retry', async () => {
    await resetBudget();
    await verifyBudget(reviewer, 30, 2);
    const { run, task, lease } = await runTask(ingest);
    await assert.rejects(reserveCredits(ingest, { attemptId: lease.attempt.id, pages: 1, token: randomUUID() }), /lease|attempt|token/i);
    const reservation = await reserveCredits(ingest, { attemptId: lease.attempt.id, pages: 2, token: lease.token });
    await assert.rejects(reserveCredits(ingest, { attemptId: lease.attempt.id, pages: 2, token: lease.token }), /already has a paid request/i);
    assert.equal((await creditStatus(ingest)).committed, 4);
    await assert.rejects(reserveCredits(ingest, { attemptId: lease.attempt.id, pages: 3, token: lease.token }), /already has a paid request/i);
    await assert.rejects(finishTask(ingest, finishInput(lease, { errorCode: 'FIXTURE_TIMEOUT' })), /reconcil|retry/i);
    await expire(task.id);
    assert.equal(await claimTask(ingest, { runId: run.id, workerId: 'restart-before-timeout-recorded' }), null);
    await uncertainCredits(ingest, reservation);
    await uncertainCredits(ingest, reservation);
    assert.equal((await creditStatus(ingest)).committed, 4);
    assert.equal(await scalar('SELECT status FROM catalogo_ops.tasks WHERE id=$1', [task.id]), 'uncertain');
    assert.equal(await claimTask(ingest, { runId: run.id, workerId: 'restart-after-timeout' }), null);
    const expired = await runTask(ingest);
    await expire(expired.task.id);
    await assert.rejects(reserveCredits(ingest, { attemptId: expired.lease.attempt.id, pages: 1, token: expired.lease.token }), /lease|attempt/i);
  });

  const sourceId = existingSource.id;
  const source = { id: sourceId, usageTerms: 'Synthetic integration fixture', retentionAllowed: true };
  await check('restricted-ingest-source-lock-without-policy-edit-privileges', async () => {
    assert.equal(await scalar('SELECT current_user', [], ingest), roles.catalogo_ingest);
    assert.equal(await scalar('SELECT rolsuper OR rolbypassrls FROM pg_roles WHERE rolname=current_user', [], ingest), false);
    await assert.rejects(ingest.query('SELECT * FROM bronze.sources WHERE id=$1 FOR SHARE', [sourceId]), /permission denied/i);
    for (const sql of ['UPDATE bronze.sources SET retention_allowed=false WHERE id=$1',
      "UPDATE bronze.sources SET terms='changed' WHERE id=$1", 'DELETE FROM bronze.sources WHERE id=$1']) {
      await assert.rejects(ingest.query(sql, [sourceId]), /permission denied/i);
    }
    const signature = 'catalogo_ops.lock_acquisition_source(uuid,text)';
    const { rows: [definition] } = await fixture.query('SELECT prosecdef,proconfig FROM pg_proc WHERE oid=$1::regprocedure', [signature]);
    assert.equal(definition.prosecdef, true);
    assert.deepEqual(definition.proconfig, ['search_path=""']);
    for (const role of ['anon', 'authenticated', 'service_role', roles.catalogo_api, roles.catalogo_reviewer, roles.catalogo_publisher]) {
      assert.equal(await scalar('SELECT has_function_privilege($1,$2,\'EXECUTE\')', [role, signature]), false);
    }
    await assert.rejects(reviewer.query('SELECT catalogo_ops.lock_acquisition_source($1,$2)', [sourceId, source.usageTerms]), /permission denied/i);
    for (const [id, terms] of [[randomUUID(), source.usageTerms], [sourceId, null], [sourceId, ''], [sourceId, 'changed']]) {
      await assert.rejects(ingest.query('SELECT catalogo_ops.lock_acquisition_source($1,$2)', [id, terms]), /retention is not authorized/i);
    }
    await ingest.query('SELECT catalogo_ops.lock_acquisition_source($1,$2)', [sourceId, source.usageTerms]);
  });

  await check('source-authorization-lock-blocks-policy-change-until-transaction-end', async () => {
    const locked = await ingest.connect();
    try {
      await locked.query('BEGIN');
      await locked.query('SELECT catalogo_ops.lock_acquisition_source($1,$2)', [sourceId, source.usageTerms]);
      await fixture.query('BEGIN');
      try {
        await fixture.query("SET LOCAL lock_timeout='100ms'");
        await assert.rejects(fixture.query('UPDATE bronze.sources SET retention_allowed=false WHERE id=$1', [sourceId]), /lock timeout/i);
      } finally { await fixture.query('ROLLBACK'); }
      await locked.query('COMMIT');
      await fixture.query('UPDATE bronze.sources SET retention_allowed=false WHERE id=$1', [sourceId]);
      await assert.rejects(ingest.query('SELECT catalogo_ops.lock_acquisition_source($1,$2)', [sourceId, source.usageTerms]), /retention is not authorized/i);
    } finally {
      await locked.query('ROLLBACK');
      locked.release();
      await fixture.query('UPDATE bronze.sources SET retention_allowed=true WHERE id=$1', [sourceId]);
    }
  });
  const storage = new PrivateLocalStorage(storageConfig);
  let uploadCalls = 0;
  const trackedStorage = {
    assertPrivateLocal: () => storage.assertPrivateLocal(),
    getIfExists: (input) => storage.getIfExists(input),
    putImmutable: async (input) => { uploadCalls++; uploaded.add(input.path); return storage.putImmutable(input); },
  };
  const repository = new ArtifactRepository(ingest);
  const bytes = Buffer.from(`Synthetic original bytes ${suffix}\n`);
  let transportCalls = 0;
  const http = async (url) => {
    transportCalls++;
    assert.equal(new URL(url).hostname, 'fixture.invalid');
    return { bytes, byteLength: bytes.length, mediaType: 'text/plain', finalUrl: url, statusCode: 200,
      redirects: [], headers: {}, acquiredAt: new Date().toISOString() };
  };
  const acquisitionInput = async () => {
    const { run, task } = await runTask(ingest);
    return { source, task: { id: task.id, runId: run.id }, url: 'https://fixture.invalid/original', context: { fixture: suffix },
      repository, storage: trackedStorage, http };
  };
  const offline = async () => { transportCalls++; throw new Error('Synthetic source offline; recovery must use Storage'); };
  async function intentFor(input) {
    const { rows } = await fixture.query('SELECT * FROM bronze.acquisition_intents WHERE task_id=$1', [input.task.id]);
    assert.equal(rows.length, 1);
    return rows[0];
  }
  async function assertRecovered(input, before, originalIntent) {
    const recovered = await acquireArtifact({ ...input, repository: new ArtifactRepository(ingest), http: offline });
    assert.equal(recovered.reused, false);
    assert.equal(transportCalls, before.transport);
    assert.equal(uploadCalls, before.uploads);
    assert.equal(recovered.sha256, originalIntent.record.artifact.sha256);
    assert.equal(recovered.storage_path, originalIntent.record.artifact.storagePath);
    assert.equal(recovered.acquired_at.toISOString(), originalIntent.record.artifact.acquiredAt);
    const completed = await intentFor(input);
    assert.equal(completed.status, 'completed');
    assert.equal(completed.artifact_id, recovered.artifact_id);
    assert.deepEqual(completed.record, originalIntent.record);
    const persisted = await fixture.query('SELECT context,http FROM bronze.acquisitions WHERE task_id=$1', [input.task.id]);
    assert.deepEqual(persisted.rows, [{ context: originalIntent.record.context, http: originalIntent.record.http }]);
    assert.equal((await acquireArtifact({ ...input, http: offline })).artifact_id, recovered.artifact_id);
    assert.equal(transportCalls, before.transport);
    return recovered;
  }

  const runtimeSeeds = [
    { url: 'https://fixture.invalid/originals/first', documentType: 'synthetic_original', documentEditionLabel: '2013' },
    { url: 'https://fixture.invalid/originals/second', documentType: 'synthetic_original', documentEditionLabel: '2026' },
  ];
  const runtimeSource = { id: `acquisition-${suffix}`, allowedHosts: ['fixture.invalid'],
    allowedPathPrefixes: ['/originals/'], permanentStorage: true, seeds: runtimeSeeds };
  const runtimeInventory = { schemaVersion: 1, sources: [runtimeSource,
    { ...runtimeSource, id: `blocked-${suffix}` }] };
  const runtimeInput = { pool: ingest, inventory: runtimeInventory, repository, storage: trackedStorage, http };

  await check('runtime-discovery-worker-replay-status-and-readonly-credit-cap', async () => {
    await resetBudget();
    await verifyBudget(reviewer, 800);
    const runtime = createCatalogRuntime(runtimeInput);
    const before = { transport: transportCalls, uploads: uploadCalls };
    const input = { sourceKey: runtimeSource.id, runKey: `runtime-discovery-${suffix}` };
    const discovered = await runtime.discoverSeeds(input);
    assert.equal(discovered.status, 'ready');
    assert.equal(discovered.enqueued, 2);
    assert.equal(new Set(discovered.taskIds).size, 2);
    assert.deepEqual(await runtime.discoverSeeds(input), discovered);
    assert.equal(await scalar('SELECT count(*)::int FROM catalogo_ops.tasks WHERE run_id=$1', [discovered.runId]), 2);
    assert.equal(transportCalls, before.transport);
    assert.equal(uploadCalls, before.uploads);
    const finished = await runtime.runAll({ runId: discovered.runId });
    assert.equal(finished.processed, 2);
    assert.ok(finished.results.every((result) => result.status === 'succeeded' && result.artifactId && result.reused === false));
    assert.equal(transportCalls, before.transport + 2);
    assert.equal(uploadCalls, before.uploads + 2);
    assert.equal(await scalar('SELECT count(*)::int FROM bronze.acquisitions WHERE run_id=$1', [discovered.runId]), 2);
    assert.equal((await runtime.runAll({ runId: discovered.runId })).processed, 0);
    assert.equal(transportCalls, before.transport + 2);
    assert.equal(uploadCalls, before.uploads + 2);
    const status = await runtime.status({ runId: discovered.runId });
    assert.equal(status.run.id, discovered.runId);
    assert.deepEqual(status.tasks, [{ status: 'succeeded', count: 2 }]);
    const credits = await runtime.credits();
    assert.equal(credits.paidConnectorEnabled, false);
    assert.equal(credits.budget.maxCredits, 500);
    assert.equal(credits.budget.initialBalance, 800);
    assert.equal(credits.budget.committed, 0);
    assert.equal(await scalar('SELECT count(*)::int FROM catalogo_ops.credit_reservations'), 0);
    assert.ok(!JSON.stringify(credits).includes('Synthetic account evidence'));

    // An inventory flag is descriptive; a real database denial must create no
    // run/task and must never contact the injected source or Storage.
    await fixture.query(`INSERT INTO bronze.sources(source_key,kind,name,terms,retention_allowed)
      VALUES($1,'local','Synthetic blocked runtime fixture','Synthetic fixture',false)`, [`blocked-${suffix}`]);
    const runsBefore = await scalar('SELECT count(*)::int FROM catalogo_ops.runs');
    const tasksBefore = await scalar('SELECT count(*)::int FROM catalogo_ops.tasks');
    assert.deepEqual(await runtime.discoverSeeds({ sourceKey: `blocked-${suffix}`, runKey: `runtime-blocked-${suffix}` }),
      { status: 'blocked', sourceKey: `blocked-${suffix}`, code: 'SOURCE_UNAUTHORIZED', enqueued: 0 });
    assert.equal(await scalar('SELECT count(*)::int FROM catalogo_ops.runs'), runsBefore);
    assert.equal(await scalar('SELECT count(*)::int FROM catalogo_ops.tasks'), tasksBefore);
    assert.equal(transportCalls, before.transport + 2);
    assert.equal(uploadCalls, before.uploads + 2);
  });

  await check('runtime-new-attempt-recovers-uploaded-original-offline-with-stable-context', async () => {
    const recoverySeed = { ...runtimeSeeds[0], url: 'https://fixture.invalid/originals/recovery' };
    const inventory = { schemaVersion: 1, sources: [{ ...runtimeSource, seeds: [recoverySeed] }] };
    const crashingStorage = { ...trackedStorage, putImmutable: async (object) => {
      await trackedStorage.putImmutable(object);
      throw new Error('Synthetic runtime crash immediately after upload');
    } };
    const crashing = createCatalogRuntime({ ...runtimeInput, inventory, storage: crashingStorage });
    const discovered = await crashing.discoverSeeds({ sourceKey: runtimeSource.id, runKey: `runtime-recovery-${suffix}` });
    const failed = await crashing.runNext({ runId: discovered.runId });
    assert.equal(failed.status, 'pending');
    assert.equal(failed.errorCode, 'ACQUISITION_FAILED');
    const original = await intentFor({ task: { id: failed.taskId } });
    assert.equal(original.status, 'prepared');
    assert.deepEqual(original.record.context, {
      inventorySchemaVersion: 1, sourceKey: runtimeSource.id, seedUrl: recoverySeed.url,
      documentType: recoverySeed.documentType, documentEditionLabel: recoverySeed.documentEditionLabel,
    });
    assert.ok(!Object.hasOwn(original.record.context, 'attemptId'));
    assert.equal(await scalar('SELECT count(*)::int FROM bronze.acquisitions WHERE task_id=$1', [failed.taskId]), 0);
    const before = { transport: transportCalls, uploads: uploadCalls };
    // Advance only the disposable fixture's retry clock; do not sleep a minute.
    await fixture.query('UPDATE catalogo_ops.tasks SET available_at=clock_timestamp() WHERE id=$1', [failed.taskId]);
    const resumed = createCatalogRuntime({ ...runtimeInput, inventory, http: offline });
    const completed = await resumed.runAll({ runId: discovered.runId });
    assert.equal(completed.processed, 1);
    assert.equal(completed.results[0].status, 'succeeded');
    assert.notEqual(completed.results[0].attemptId, failed.attemptId);
    assert.equal(transportCalls, before.transport);
    assert.equal(uploadCalls, before.uploads);
    const recovered = await intentFor({ task: { id: failed.taskId } });
    assert.equal(recovered.status, 'completed');
    assert.equal(recovered.idempotency_key, original.idempotency_key);
    assert.deepEqual(recovered.record, original.record);
    assert.equal(recovered.artifact_id, completed.results[0].artifactId);
    assert.equal(await scalar('SELECT count(*)::int FROM bronze.acquisitions WHERE task_id=$1', [failed.taskId]), 1);
    assert.deepEqual((await fixture.query('SELECT status FROM catalogo_ops.attempts WHERE task_id=$1 ORDER BY attempt_number', [failed.taskId])).rows,
      [{ status: 'failed' }, { status: 'succeeded' }]);
    assert.equal((await resumed.runAll({ runId: discovered.runId })).processed, 0);
    assert.deepEqual((await resumed.status({ runId: discovered.runId })).tasks, [{ status: 'succeeded', count: 1 }]);
  });

  await check('reconciliation-bound-evidence-paid-errors-terminal-and-overrun-suspension', async () => {
    await resetBudget();
    await verifyBudget(reviewer, 50, 2);
    const firecrawlSource = await scalar(`INSERT INTO bronze.sources(source_key,kind,name,terms,retention_allowed)
      VALUES('firecrawl','local','Synthetic provider receipt','Synthetic fixture',true) RETURNING id`);
    async function receiptFor(work, { matchingAttempt = true } = {}) {
      const receiptBytes = Buffer.from(JSON.stringify({ fixture: true, attemptId: work.lease.attempt.id, credits: 1 }));
      const sha = acquisitionHash(receiptBytes);
      const path = `acquisitions/${suffix}/receipt-${randomUUID()}`;
      await trackedStorage.putImmutable({ bucket: 'catalogo-artifacts', path, bytes: receiptBytes, mediaType: 'application/json', sha256: sha });
      const receipt = await scalar(`INSERT INTO bronze.artifacts(source_id,run_id,kind,sha256,storage_path,source_url,
        media_type,byte_length,usage_terms,provenance_status) VALUES($1,$2,'response',$3,$4,'https://api.firecrawl.dev/v2/scrape',
        'application/json',$5,'Synthetic fixture','documented') RETURNING id`, [firecrawlSource, work.run.id, sha, path, receiptBytes.length]);
      await fixture.query(`INSERT INTO bronze.acquisitions(idempotency_key,artifact_id,task_id,run_id,context,http)
        VALUES($1,$2,$3,$4,$5,'{}')`, [acquisitionHash(Buffer.from(randomUUID())), receipt, work.task.id, work.run.id,
        { attemptId: matchingAttempt ? work.lease.attempt.id : randomUUID() }]);
      return receipt;
    }
    const work = await runTask(ingest);
    const reserved = await reserveCredits(ingest, { attemptId: work.lease.attempt.id, pages: 2, token: work.lease.token });
    const genericReceipt = await scalar(`INSERT INTO bronze.artifacts(source_id,run_id,kind,sha256,storage_path,media_type,byte_length,usage_terms)
      VALUES($1,$2,'response',$3,$4,'application/json',1,'Synthetic fixture') RETURNING id`,
      [sourceId, work.run.id, 'a'.repeat(64), `fixture/generic-${suffix}`]);
    await assert.rejects(reviewer.query('SELECT catalogo_ops.reconcile_credits($1,1,$2)', [reserved, genericReceipt]), /receipt required/i);
    const wrongAttempt = await receiptFor(work, { matchingAttempt: false });
    await assert.rejects(reviewer.query('SELECT catalogo_ops.reconcile_credits($1,1,$2)', [reserved, wrongAttempt]), /receipt required/i);
    const valid = await receiptFor(work);
    await assert.rejects(ingest.query('SELECT catalogo_ops.reconcile_credits($1,1,$2)', [reserved, valid]), /permission denied/i);
    await reviewer.query('SELECT catalogo_ops.reconcile_credits($1,1,$2)', [reserved, valid]);
    assert.equal((await creditStatus(ingest)).committed, 1);
    assert.deepEqual(await finishTask(ingest, finishInput(work.lease, { errorCode: 'FIXTURE_PAID_FAILURE' })), { status: 'failed' });
    assert.equal(await claimTask(ingest, { runId: work.run.id, workerId: 'no-paid-retry' }), null);

    const expired = await runTask(ingest);
    const expiredReservation = await reserveCredits(ingest, { attemptId: expired.lease.attempt.id, pages: 2, token: expired.lease.token });
    await reviewer.query('SELECT catalogo_ops.reconcile_credits($1,0,$2)', [expiredReservation, await receiptFor(expired)]);
    await expire(expired.task.id);
    assert.equal(await claimTask(ingest, { runId: expired.run.id, workerId: 'no-reconciled-retry' }), null);

    const uncertain = await runTask(ingest);
    const uncertainReservation = await reserveCredits(ingest, { attemptId: uncertain.lease.attempt.id, pages: 1, token: uncertain.lease.token });
    await uncertainCredits(ingest, uncertainReservation);
    await reviewer.query('SELECT catalogo_ops.reconcile_credits($1,3,$2)', [uncertainReservation, await receiptFor(uncertain)]);
    assert.equal(await scalar('SELECT status FROM catalogo_ops.tasks WHERE id=$1', [uncertain.task.id]), 'uncertain');
    assert.equal(await claimTask(ingest, { runId: uncertain.run.id, workerId: 'manual-decision-only' }), null);
    assert.match((await creditStatus(ingest)).suspended_reason, /exceeded reservation/i);
    const blocked = await runTask(ingest);
    await assert.rejects(reserveCredits(ingest, { attemptId: blocked.lease.attempt.id, pages: 1, token: blocked.lease.token }), /suspended/i);
  });

  await check('real-private-storage-sha256-concurrent-acquisition-idempotency', async () => {
    await storage.assertPrivateLocal();
    const input = await acquisitionInput();
    const callsBefore = transportCalls;
    const uploadsBefore = uploadCalls;
    const saved = await Promise.all(Array.from({ length: 6 }, () => acquireArtifact({ ...input, repository: new ArtifactRepository(ingest) })));
    assert.equal(new Set(saved.map((row) => row.artifact_id)).size, 1);
    assert.equal(saved.filter((row) => !row.reused).length, 1);
    assert.equal(transportCalls, callsBefore + 1);
    assert.equal(uploadCalls, uploadsBefore + 1);
    const artifact = saved[0];
    assert.equal(artifact.sha256, acquisitionHash(bytes));
    assert.deepEqual(await storage.get({ bucket: 'catalogo-artifacts', path: artifact.storage_path, sha256: artifact.sha256 }), bytes);
    await assert.rejects(storage.get({ bucket: 'catalogo-artifacts', path: artifact.storage_path, sha256: '0'.repeat(64) }), /hash mismatch/i);
    const publicResponse = await fetch(`${storageConfig.url}/storage/v1/object/public/catalogo-artifacts/${artifact.storage_path}`, {
      headers: { apikey: storageConfig.key }, redirect: 'error', signal: AbortSignal.timeout(10_000),
    });
    assert.ok(!publicResponse.ok, 'Private original must not be publicly readable');
    await publicResponse.arrayBuffer();
    assert.equal(await scalar('SELECT count(*)::int FROM bronze.acquisitions WHERE task_id=$1', [input.task.id]), 1);
    assert.equal((await intentFor(input)).status, 'completed');
  });

  await check('crash-after-real-upload-recovers-offline-with-durable-original-metadata', async () => {
    const input = await acquisitionInput();
    const crashingStorage = {
      ...trackedStorage,
      putImmutable: async (object) => {
        await trackedStorage.putImmutable(object);
        throw new Error('Synthetic crash immediately after upload');
      },
    };
    const objectsBefore = uploaded.size;
    await assert.rejects(acquireArtifact({ ...input, storage: crashingStorage }), /Synthetic crash/);
    assert.equal(uploaded.size, objectsBefore + 1);
    assert.equal(await scalar('SELECT count(*)::int FROM bronze.acquisitions WHERE task_id=$1', [input.task.id]), 0);
    const intent = await intentFor(input);
    assert.equal(intent.status, 'prepared');
    const resumed = await assertRecovered(input, { transport: transportCalls, uploads: uploadCalls }, intent);
    assert.equal(uploaded.size, objectsBefore + 1);
    await assert.rejects(storage.putImmutable({ bucket: 'catalogo-artifacts', path: resumed.storage_path,
      bytes: Buffer.from('different synthetic content'), mediaType: 'text/plain', sha256: acquisitionHash(Buffer.from('different synthetic content')) }), /hash mismatch|different bytes/i);
  });

  await check('sql-failure-rolls-back-finalization-and-recovers-offline-from-real-storage', async () => {
    const input = await acquisitionInput();
    // The artifact INSERT succeeds, then an actual PostgreSQL error on the
    // acquisition INSERT must roll back all finalization SQL, preserving intent.
    await fixture.query(`CREATE FUNCTION bronze.fixture_reject_acquisition() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'Synthetic SQL transaction interruption'; END $$;
      CREATE TRIGGER fixture_reject_acquisition BEFORE INSERT ON bronze.acquisitions
      FOR EACH ROW EXECUTE FUNCTION bronze.fixture_reject_acquisition()`);
    try { await assert.rejects(acquireArtifact(input), /Synthetic SQL transaction interruption/); }
    finally {
      await fixture.query('DROP TRIGGER fixture_reject_acquisition ON bronze.acquisitions; DROP FUNCTION bronze.fixture_reject_acquisition()');
    }
    const intent = await intentFor(input);
    assert.equal(intent.status, 'prepared');
    assert.equal(await scalar('SELECT count(*)::int FROM bronze.acquisitions WHERE task_id=$1', [input.task.id]), 0);
    assert.equal(await scalar('SELECT count(*)::int FROM bronze.artifacts WHERE storage_path=$1', [intent.record.artifact.storagePath]), 0);
    await assertRecovered(input, { transport: transportCalls, uploads: uploadCalls }, intent);
  });

  for (const revoked of ['retention', 'terms', 'task', 'run']) {
    await check(`${revoked}-revoked-during-http-prevents-intent-and-upload`, async () => {
      const input = await acquisitionInput();
      const uploadsBefore = uploadCalls;
      const objectsBefore = uploaded.size;
      let revocations = 0;
      const revokedHttp = async (url) => {
        // These writes must commit while HTTP is in progress. Holding an
        // authorization lock through HTTP would time out and fail this check.
        await fixture.query("SET statement_timeout='3s'");
        try {
          if (revoked === 'retention') await fixture.query('UPDATE bronze.sources SET retention_allowed=false WHERE id=$1', [sourceId]);
          if (revoked === 'terms') await fixture.query("UPDATE bronze.sources SET terms='Changed authorization terms' WHERE id=$1", [sourceId]);
          if (revoked === 'task') await fixture.query("UPDATE catalogo_ops.tasks SET status='cancelled' WHERE id=$1", [input.task.id]);
          if (revoked === 'run') await fixture.query("UPDATE catalogo_ops.runs SET status='cancelled' WHERE id=$1", [input.task.runId]);
          revocations++;
        } finally { await fixture.query('SET statement_timeout=0'); }
        return http(url);
      };
      try {
        await assert.rejects(acquireArtifact({ ...input, http: revokedHttp }), /retention|cancelled/i);
        assert.equal(revocations, 1);
        assert.equal(uploadCalls, uploadsBefore);
        assert.equal(uploaded.size, objectsBefore);
        assert.equal(await scalar('SELECT count(*)::int FROM bronze.acquisition_intents WHERE task_id=$1', [input.task.id]), 0);
        assert.equal(await scalar('SELECT count(*)::int FROM bronze.acquisitions WHERE task_id=$1', [input.task.id]), 0);
      } finally {
        if (revoked === 'retention') await fixture.query('UPDATE bronze.sources SET retention_allowed=true WHERE id=$1', [sourceId]);
        if (revoked === 'terms') await fixture.query('UPDATE bronze.sources SET terms=$2 WHERE id=$1', [sourceId, source.usageTerms]);
      }
    });
  }

  await check('task-run-mismatch-denied-before-http-or-storage', async () => {
    const input = await acquisitionInput();
    const other = await createRun(ingest, { operation: 'acquire', idempotencyKey: 'wrong-acquisition-run' });
    const callsBefore = transportCalls;
    const uploadsBefore = uploadCalls;
    await assert.rejects(acquireArtifact({ ...input, task: { ...input.task, runId: other.id } }), /task\/run mismatch/i);
    assert.equal(transportCalls, callsBefore);
    assert.equal(uploadCalls, uploadsBefore);
  });

  await check('storage-failure-rolls-back-metadata-and-retention-rechecked', async () => {
    const input = await acquisitionInput();
    await assert.rejects(acquireArtifact({ ...input, storage: { assertPrivateLocal: () => storage.assertPrivateLocal(),
      getIfExists: (object) => storage.getIfExists(object),
      putImmutable: async () => { throw new Error('Synthetic Storage failure'); } } }), /Synthetic Storage failure/);
    assert.equal(await scalar('SELECT count(*)::int FROM bronze.acquisitions WHERE task_id=$1', [input.task.id]), 0);
    assert.equal((await intentFor(input)).status, 'prepared');
    const callsBefore = transportCalls;
    await fixture.query('UPDATE bronze.sources SET retention_allowed=false WHERE id=$1', [sourceId]);
    await assert.rejects(acquireArtifact(input), /retention/i);
    assert.equal(transportCalls, callsBefore);
  });
} finally {
  // Use the authenticated Storage API to remove actual bytes, not SQL metadata.
  try {
    if (uploaded.size) {
      const response = await fetch(`${storageConfig.url}/storage/v1/object/catalogo-artifacts`, { method: 'DELETE',
        redirect: 'error', signal: AbortSignal.timeout(30_000),
        headers: { authorization: `Bearer ${storageConfig.key}`, apikey: storageConfig.key, 'content-type': 'application/json' },
        body: JSON.stringify({ prefixes: [...uploaded] }) });
      assert.ok(response.ok, `Synthetic Storage cleanup failed (${response.status})`);
      await response.arrayBuffer();
      assert.equal(await scalar("SELECT count(*)::int FROM storage.objects WHERE bucket_id='catalogo-artifacts' AND name=ANY($1::text[])", [[...uploaded]], admin), 0);
    }
  } finally {
    await Promise.all(pools.map((pool) => pool.end()));
    if (fixture) await fixture.end();
    if (created) await admin.query(`DROP DATABASE ${database} WITH (FORCE)`);
    if (connected) for (const role of Object.values(roles)) await admin.query(`DROP ROLE IF EXISTS ${role}`);
    if (created) {
      assert.equal(await scalar('SELECT count(*)::int FROM pg_database WHERE datname=$1', [database], admin), 0);
      assert.equal(await scalar('SELECT count(*)::int FROM pg_roles WHERE rolname=ANY($1::text[])', [Object.values(roles)], admin), 0);
      assert.deepEqual((await admin.query('SELECT version FROM supabase_migrations.schema_migrations ORDER BY version')).rows.map((row) => row.version), installedVersions);
    }
    await admin.end();
  }
}
process.stdout.write(JSON.stringify({ target: 'isolated-local-database-and-real-private-storage', installedVersions,
  checks, cleanup: 'database-roles-storage-removed', mainMigrationHistory: 'unchanged', externalAcquisitions: 0, paidCalls: 0 }) + '\n');
