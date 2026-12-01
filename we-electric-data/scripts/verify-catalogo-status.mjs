// Real CLI reads plus a disposable SQL fixture; never accesses Storage or a parser.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { LOCAL_DATABASE_URL } from '../src/localSafety.js';
import { loadLocalRoleOptions } from '../src/catalogo/localRoles.js';
import { createCatalogRuntime } from '../src/catalogo/runtime.js';
import { localChildEnvironment } from './supabase-local.mjs';

const workspace = new URL('../../', import.meta.url);
const database = `catalogo_status_fixture_${randomBytes(6).toString('hex')}`;
const runIds = ['7c53c10b-59c0-4619-bae6-7ca903e0cbe7', 'ea5379db-0704-41cb-8f69-dbc0bea192d1'];
const childId = '0e1a609c-6443-420a-9e67-f9845a3c4247';
const checks = [];
const cli = [];
const admin = new pg.Client({ connectionString: LOCAL_DATABASE_URL, connectionTimeoutMillis: 5000 });
let main;
let fixture;
let ingest;
let connected = false;
let created = false;
let before;
let after;
let migrations;
let roles;
let attempts;
const check = async (name, callback) => { await callback(); checks.push(name); process.stdout.write(`PASS ${name}\n`); };
const readonly = (options) => ({ ...options, options: `${options.options} -c default_transaction_read_only=on -c statement_timeout=5000`, max: 1 });
const hash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
async function snapshot() {
  const result = {};
  for (const table of ['runs', 'tasks', 'attempts']) {
    result[table] = (await main.query(`SELECT to_jsonb(t) AS row FROM catalogo_ops.${table} t ORDER BY id`)).rows;
  }
  result.child = (await main.query('SELECT to_jsonb(t) AS row FROM bronze.artifacts t WHERE id=$1', [childId])).rows;
  assert.equal(result.child.length, 1);
  return result;
}
async function roleSnapshot() {
  return {
    roles: (await admin.query(`SELECT rolname,rolsuper,rolinherit,rolcreaterole,rolcreatedb,rolcanlogin,rolbypassrls,rolconnlimit,rolconfig
      FROM pg_roles WHERE rolname LIKE 'catalogo_%' ORDER BY rolname`)).rows,
    memberships: (await admin.query('SELECT roleid,member,grantor,admin_option,inherit_option,set_option FROM pg_auth_members ORDER BY roleid,member,grantor')).rows,
  };
}
async function addRun(administrativeStatus, states) {
  const id = randomUUID();
  await fixture.query('INSERT INTO catalogo_ops.runs(id,operation,idempotency_key,status) VALUES($1,\'extract\',$2,$3)', [id, id, administrativeStatus]);
  const tasks = [];
  for (const status of states) {
    const taskId = randomUUID();
    await fixture.query('INSERT INTO catalogo_ops.tasks(id,run_id,operation,idempotency_key,status) VALUES($1,$2,\'extract\',$3,$4)', [taskId, id, taskId, status]);
    tasks.push(taskId);
  }
  return { id, tasks };
}

try {
  const options = await loadLocalRoleOptions('ingest');
  main = new pg.Pool(readonly(options));
  await admin.connect(); connected = true;
  migrations = (await admin.query('SELECT version FROM supabase_migrations.schema_migrations ORDER BY version')).rows;
  roles = await roleSnapshot();
  await check('main-read-only-dedicated-ingest-login', async () => {
    const row = (await main.query(`SELECT session_user,current_user,current_setting('transaction_read_only') AS read_only,
      rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user`)).rows[0];
    assert.deepEqual(row, { session_user: 'catalogo_ingest_local', current_user: 'catalogo_ingest', read_only: 'on', rolsuper: false, rolbypassrls: false });
  });
  before = await snapshot();
  attempts = runIds.map((id) => {
    const taskIds = before.tasks.filter(({ row }) => row.run_id === id).map(({ row }) => row.id);
    return { runId: id, statuses: before.attempts.filter(({ row }) => taskIds.includes(row.task_id))
      .sort((left, right) => left.row.attempt_number - right.row.attempt_number).map(({ row }) => row.status) };
  });
  assert.deepEqual(attempts.map(({ statuses }) => statuses), [['failed', 'succeeded'], ['succeeded']]);
  for (const runId of runIds) await check(`real-cli-status-${runId}`, async () => {
    const result = spawnSync(process.execPath, ['scripts/catalogo-local.mjs', 'status', runId], {
      cwd: fileURLToPath(new URL('../', import.meta.url)), env: { ...localChildEnvironment(process.env), WE_ENV: 'local' },
      encoding: 'utf8', timeout: 15000, windowsHide: true,
    });
    assert.equal(result.status, 0, 'Real CLI status failed');
    const response = JSON.parse(result.stdout);
    assert.deepEqual(response, { success: true, data: { run: { id: runId, operation: 'extract', status: 'succeeded', administrativeStatus: 'pending' },
      tasks: [{ status: 'succeeded', count: 1 }] } });
    cli.push(response);
  });
  await check('existing-runs-tasks-attempts-and-child-unchanged-after-cli', async () => {
    assert.deepEqual(await snapshot(), before);
  });

  await admin.query(`CREATE DATABASE ${database}`); created = true;
  const adminUrl = new URL(LOCAL_DATABASE_URL); adminUrl.pathname = `/${database}`;
  fixture = new pg.Client({ connectionString: adminUrl.href }); await fixture.connect();
  await fixture.query(`CREATE SCHEMA storage;
    CREATE TABLE storage.buckets(id text PRIMARY KEY,name text,public boolean,file_size_limit bigint);
    CREATE TABLE storage.objects(id uuid PRIMARY KEY,bucket_id text,name text);
    ALTER TABLE storage.buckets ENABLE ROW LEVEL SECURITY; ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY`);
  const directory = new URL('../supabase/migrations/', import.meta.url);
  const names = (await readdir(directory)).filter((name) => /^\d{14}_[a-z0-9_]+\.sql$/.test(name)).sort();
  assert.equal(names.length, 4);
  for (const name of names) {
    let sql = await readFile(new URL(name, directory), 'utf8');
    if (name.endsWith('_catalogo_foundation.sql')) {
      assert(sql.includes("RAISE EXCEPTION 'Reserved catalogue role already exists:"));
      sql = sql.replace(/DO \$\$[\s\S]*?END \$\$;/, '-- Reuse unchanged installed roles only in the disposable fixture.');
    }
    await fixture.query(sql);
  }
  const ingestUrl = new URL(options.connectionString); ingestUrl.pathname = `/${database}`;
  ingest = new pg.Pool(readonly({ ...options, connectionString: ingestUrl.href }));
  const runtime = createCatalogRuntime({ pool: ingest });
  const matrix = [
    ['cancelled', [], 'cancelled'],
    ['cancelled', ['uncertain', 'running', 'pending', 'succeeded', 'failed', 'cancelled'], 'cancelled'],
    ['pending', ['uncertain'], 'uncertain'],
    ['succeeded', ['uncertain', 'running', 'pending', 'succeeded', 'failed', 'cancelled'], 'uncertain'],
    ['pending', ['running'], 'running'],
    ['failed', ['running', 'pending', 'succeeded', 'failed', 'cancelled'], 'running'],
    ['pending', ['pending'], 'pending'],
    ['succeeded', ['pending', 'succeeded', 'failed', 'cancelled'], 'pending'],
    ['pending', [], 'pending'],
    ['succeeded', [], 'pending'],
    ['pending', ['succeeded', 'succeeded'], 'succeeded'],
    ['failed', ['succeeded'], 'succeeded'],
    ['running', ['succeeded'], 'succeeded'],
    ['partial', ['succeeded'], 'succeeded'],
    ['pending', ['cancelled', 'cancelled'], 'cancelled'],
    ['pending', ['succeeded', 'failed'], 'partial'],
    ['pending', ['succeeded', 'cancelled'], 'partial'],
    ['pending', ['succeeded', 'failed', 'cancelled', 'succeeded'], 'partial'],
    ['pending', ['failed', 'failed'], 'failed'],
    ['pending', ['failed', 'cancelled'], 'failed'],
  ];
  for (const [index, [administrativeStatus, states, status]] of matrix.entries()) {
    await check(`sql-status-matrix-${index + 1}-${status}`, async () => {
      const run = await addRun(administrativeStatus, states);
      const tasks = [...new Set(states)].sort().map((state) => ({ status: state, count: states.filter((value) => value === state).length }));
      assert.deepEqual(await runtime.status({ runId: run.id }), { run: { id: run.id, operation: 'extract', status, administrativeStatus }, tasks });
    });
  }
  await check('sql-current-task-ignores-historical-failure-and-future-retry', async () => {
    const run = await addRun('pending', ['pending']);
    await fixture.query("UPDATE catalogo_ops.tasks SET available_at=clock_timestamp()+interval '1 day',attempt_count=1 WHERE id=$1", [run.tasks[0]]);
    await fixture.query("INSERT INTO catalogo_ops.attempts(task_id,attempt_number,status) VALUES($1,1,'failed')", [run.tasks[0]]);
    assert.equal((await runtime.status({ runId: run.id })).run.status, 'pending');
    await fixture.query("UPDATE catalogo_ops.tasks SET status='succeeded',attempt_count=2 WHERE id=$1", [run.tasks[0]]);
    await fixture.query("INSERT INTO catalogo_ops.attempts(task_id,attempt_number,status) VALUES($1,2,'succeeded')", [run.tasks[0]]);
    assert.equal((await runtime.status({ runId: run.id })).run.status, 'succeeded');
  });
  await check('sql-missing-and-invalid-run-preserve-invalid-run', async () => {
    await assert.rejects(runtime.status({ runId: randomUUID() }), { code: 'INVALID_RUN' });
    await assert.rejects(runtime.status({ runId: 'invalid' }), { code: 'INVALID_RUN' });
  });
  await check('sql-status-does-not-wait-for-run-or-task-row-locks', async () => {
    const run = await addRun('pending', ['succeeded']);
    await fixture.query('BEGIN');
    try {
      await fixture.query('SELECT id FROM catalogo_ops.runs WHERE id=$1 FOR UPDATE', [run.id]);
      await fixture.query('SELECT id FROM catalogo_ops.tasks WHERE run_id=$1 FOR UPDATE', [run.id]);
      assert.equal((await runtime.status({ runId: run.id })).run.status, 'succeeded');
    } finally { await fixture.query('ROLLBACK'); }
  });
} finally {
  await ingest?.end();
  await fixture?.end();
  if (created) {
    assert.match(database, /^catalogo_status_fixture_[0-9a-f]{12}$/);
    await admin.query(`DROP DATABASE ${database} WITH (FORCE)`);
    assert.equal((await admin.query('SELECT count(*)::int AS count FROM pg_database WHERE datname=$1', [database])).rows[0].count, 0);
  }
  if (connected) {
    if (migrations) assert.deepEqual((await admin.query('SELECT version FROM supabase_migrations.schema_migrations ORDER BY version')).rows, migrations);
    if (roles) assert.deepEqual(await roleSnapshot(), roles);
    await admin.end();
  }
  try {
    if (before) { after = await snapshot(); assert.deepEqual(after, before); }
  } finally { await main?.end(); }
}
const evidence = { schemaVersion: 1, verifiedAt: new Date().toISOString(), target: '15422-dedicated-read-only-main-and-disposable-sql-fixture',
  checks, cli, attempts, before: Object.fromEntries(Object.entries(before).map(([table, rows]) => [table, { rows: rows.length, sha256: hash(rows) }])),
  after: Object.fromEntries(Object.entries(after).map(([table, rows]) => [table, { rows: rows.length, sha256: hash(rows) }])),
  unchanged: true, childId, cleanup: 'fixture-database-removed', existingRoles: 'unchanged', mainMigrationHistory: 'unchanged',
  mainDataWrites: 0, storageRequests: 0, isolatedParses: 0, externalDownloads: 0, paidCalls: 0 };
await mkdir(new URL('.catalogo-local/evidence/', workspace), { recursive: true });
await writeFile(new URL('.catalogo-local/evidence/etapa4-status-execucoes.json', workspace), `${JSON.stringify(evidence, null, 2)}\n`, { mode: 0o600 });
process.stdout.write(`${JSON.stringify(evidence)}\n`);
