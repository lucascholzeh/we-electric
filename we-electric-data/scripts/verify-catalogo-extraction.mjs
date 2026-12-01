// Disposable SQL database, real dedicated logins and private loopback Storage.
// Cached PDF output is hash/schema checked; this suite never downloads/reparses it.
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import pg from 'pg';
import { parse } from 'dotenv';
import { manageLocal } from './supabase-local.mjs';
import { LOCAL_DATABASE_URL, LOCAL_SUPABASE_URL } from '../src/localSafety.js';
import { loadLocalRoleOptions } from '../src/catalogo/localRoles.js';
import { PrivateLocalStorage } from '../src/catalogo/privateStorage.js';
import { ExtractionRepository } from '../src/catalogo/extractionRepository.js';
import { createRun, enqueue, claimTask, finishTask } from '../src/catalogo/operations.js';
import { extractionHash, extractionPayload, extractionPath, loadApprovedExtractor, persistExtraction } from '../src/catalogo/extraction/persist.js';
import { validatePdfResult } from '../src/catalogo/extraction/pdfSchema.js';

const workspace = new URL('../../', import.meta.url);
const suffix = randomBytes(6).toString('hex');
const database = `catalogo_extraction_fixture_${suffix}`;
const checks = [];
const uploaded = new Set();
const pools = [];
const admin = new pg.Client({ connectionString: LOCAL_DATABASE_URL, connectionTimeoutMillis: 5000 });
let fixture;
let created = false;
let connected = false;
let installedVersions;
let installedRoles;
let storageConfig;
let storage;
let ingest;
let reviewer;
let repository;
let descriptor;
let pdf;
let raw;
let source;
let parserCalls = 0;
const check = async (name, callback) => { await callback(); checks.push(name); process.stdout.write(`PASS ${name}\n`); };
const scalar = async (sql, values = [], client = fixture) => Object.values((await client.query(sql, values)).rows[0])[0];
const finish = (lease) => finishTask(ingest, { taskId: lease.task.id, attemptId: lease.attempt.id, token: lease.token, requiredRunOperation: 'extract' });
const expire = (lease) => fixture.query("UPDATE catalogo_ops.tasks SET leased_until=clock_timestamp()-interval '1 second' WHERE id=$1", [lease.task.id]);
const runner = async () => { parserCalls++; return raw; };
async function roleSnapshot() {
  return {
    roles: (await admin.query(`SELECT rolname,rolsuper,rolinherit,rolcreaterole,rolcreatedb,rolcanlogin,rolbypassrls,rolconnlimit,rolconfig
      FROM pg_roles WHERE rolname LIKE 'catalogo_%' ORDER BY rolname`)).rows,
    memberships: (await admin.query('SELECT roleid,member,grantor,admin_option,inherit_option,set_option FROM pg_auth_members ORDER BY roleid,member,grantor')).rows,
  };
}
function delegate(overrides = {}) {
  return Object.assign(Object.fromEntries(['withExtractionLock', 'withAuthorizedExtraction', 'findExtraction', 'recordExtraction', 'assertLiveLease']
    .map((name) => [name, repository[name].bind(repository)])), overrides);
}
async function removeObjects(paths) {
  if (!paths.length) return;
  for (const path of paths) assert(uploaded.has(path), 'Only owned fixture objects may be deleted');
  const response = await fetch(`${storageConfig.url}/storage/v1/object/catalogo-artifacts`, {
    method: 'DELETE', redirect: 'error', signal: AbortSignal.timeout(30000),
    headers: { authorization: `Bearer ${storageConfig.key}`, apikey: storageConfig.key, 'content-type': 'application/json' },
    body: JSON.stringify({ prefixes: paths }),
  });
  assert(response.ok, `Fixture object cleanup failed (${response.status})`);
  await response.arrayBuffer();
}
async function task(original, operation = 'extract') {
  const payload = extractionPayload({ originalArtifactId: original.id, inputSha256: original.sha256, extractorDescriptor: descriptor });
  const run = await createRun(ingest, { operation, idempotencyKey: randomUUID() });
  await enqueue(ingest, { runId: run.id, operation, idempotencyKey: payload.extractionKey, payload });
  const lease = await claimTask(ingest, { runId: run.id, workerId: 'extraction-fixture', leaseMs: 300000 });
  return { lease, payload, approvedDescriptor: descriptor, repository, storage, runner };
}
async function input() {
  const id = randomUUID();
  const path = `fixtures/extraction-${suffix}/${id}.pdf`;
  await storage.putImmutable({ bucket: 'catalogo-artifacts', path, bytes: pdf, sha256: extractionHash(pdf), mediaType: 'application/pdf' });
  const { rows: [original] } = await ingest.query(`INSERT INTO bronze.artifacts
    (id,source_id,kind,sha256,storage_path,media_type,byte_length,usage_terms,provenance_status,edition,document_date,published_at,source_url)
    VALUES($1,$2,'original',$3,$4,'application/pdf',$5,$6,'incomplete','2013','2013-01-01','2013-02-01','https://example.org/fixture.pdf') RETURNING *`,
  [id, source.id, extractionHash(pdf), path, pdf.length, source.terms]);
  return task(original);
}
async function children(value) { return scalar('SELECT count(*)::int FROM bronze.artifacts WHERE parent_id=$1', [value.payload.originalArtifactId]); }
async function observeWait(queryPart) {
  for (let i = 0; i < 200; i++) {
    if (await scalar(`SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE datname=current_database()
      AND wait_event_type='Lock' AND query LIKE $1)`, [`%${queryPart}%`])) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('Expected SQL lock wait was not observed');
}

try {
  await manageLocal('check');
  descriptor = await loadApprovedExtractor();
  const evidence = JSON.parse(await readFile(new URL('.catalogo-local/pdf-review/verification.json', workspace), 'utf8'));
  assert.equal(evidence.imageId, descriptor.imageId);
  assert.equal(evidence.buildInputsSha256, descriptor.buildInputsSha256);
  const record = evidence.records.find((item) => item.originalArtifactId === '7c14530c-a8e0-459e-8b0f-6a0769c6423f');
  assert(record); assert.equal(record.rawFile, `${record.inputSha256}.raw.json`);
  pdf = await readFile(new URL(`.catalogo-local/originals/${record.inputSha256}.pdf`, workspace));
  assert.equal(extractionHash(pdf), record.inputSha256);
  const rawBytes = await readFile(new URL(`.catalogo-local/pdf-review/${record.rawFile}`, workspace));
  assert.equal(extractionHash(rawBytes), record.outputSha256); assert.equal(rawBytes.length, record.outputByteLength);
  raw = JSON.parse(rawBytes.toString('utf8'));
  validatePdfResult(raw, { sha256: record.inputSha256, byteLength: pdf.length });
  const settings = parse(await readFile(new URL('../.env.catalogo.local', import.meta.url), 'utf8'));
  storageConfig = { url: LOCAL_SUPABASE_URL, key: settings.SUPABASE_SERVICE_ROLE_KEY };
  const privateStorage = new PrivateLocalStorage(storageConfig);
  storage = { get: privateStorage.get.bind(privateStorage), putImmutable: async (object) => {
    uploaded.add(object.path); return privateStorage.putImmutable(object);
  } };
  await privateStorage.assertPrivateLocal();
  await admin.connect(); connected = true;
  installedVersions = (await admin.query('SELECT version FROM supabase_migrations.schema_migrations ORDER BY version')).rows;
  installedRoles = await roleSnapshot();
  assert.equal(installedVersions.length, 4);
  await admin.query(`CREATE DATABASE ${database}`); created = true;
  const adminUrl = new URL(LOCAL_DATABASE_URL); adminUrl.pathname = `/${database}`;
  fixture = new pg.Client({ connectionString: adminUrl.href }); await fixture.connect();
  await fixture.query(`CREATE SCHEMA storage;
    CREATE TABLE storage.buckets(id text PRIMARY KEY,name text,public boolean,file_size_limit bigint);
    CREATE TABLE storage.objects(id uuid PRIMARY KEY,bucket_id text,name text);
    ALTER TABLE storage.buckets ENABLE ROW LEVEL SECURITY; ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY`);
  const directory = new URL('../supabase/migrations/', import.meta.url);
  const migrations = (await readdir(directory)).filter((name) => /^\d{14}_[a-z0-9_]+\.sql$/.test(name)).sort();
  assert.equal(migrations.length, 4);
  for (const name of migrations) {
    let sql = await readFile(new URL(name, directory), 'utf8');
    // Cluster roles already exist and are deliberately reused unchanged. Only
    // this fixture SQL omits initial role creation; migration files stay intact.
    if (name.endsWith('_catalogo_foundation.sql')) {
      assert(sql.includes("RAISE EXCEPTION 'Reserved catalogue role already exists:"));
      sql = sql.replace(/DO \$\$[\s\S]*?END \$\$;/, '-- Reuse installed roles in the disposable database.');
    }
    await fixture.query(sql);
  }
  for (const kind of ['ingest', 'reviewer']) {
    const options = await loadLocalRoleOptions(kind);
    const url = new URL(options.connectionString); url.pathname = `/${database}`;
    const pool = new pg.Pool({ ...options, connectionString: url.href, max: 4, connectionTimeoutMillis: 5000 });
    pools.push(pool);
    if (kind === 'ingest') ingest = pool; else reviewer = pool;
  }
  repository = new ExtractionRepository(ingest);
  source = (await reviewer.query(`INSERT INTO bronze.sources(source_key,kind,name,terms,retention_allowed)
    VALUES($1,'local','Extraction fixture','Reviewed extraction fixture',true) RETURNING *`, [`extraction-${suffix}`])).rows[0];

  await check('dedicated-logins-real-nonsuperuser-roles', async () => {
    for (const [kind, pool] of [['ingest', ingest], ['reviewer', reviewer]]) {
      const row = (await pool.query(`SELECT session_user,current_user,rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user`)).rows[0];
      assert.deepEqual(row, { session_user: `catalogo_${kind}_local`, current_user: `catalogo_${kind}`, rolsuper: false, rolbypassrls: false });
    }
    await assert.rejects(ingest.query('UPDATE bronze.sources SET retention_allowed=true WHERE id=$1', [source.id]), { code: '42501' });
  });
  await check('same-identity-two-runs-concurrent-single-parser-single-child-and-offline-reuse', async () => {
    const first = await input(); const second = await task(await repository.getOriginal(first.payload.originalArtifactId));
    const before = parserCalls;
    const results = await Promise.all([persistExtraction(first), persistExtraction(second)]);
    assert.equal(results[0].id, results[1].id); assert.equal(parserCalls - before, 1); assert.equal(await children(first), 1);
    assert(results.some((item) => item.reused));
    assert.equal(results[0].provenance_status, 'incomplete'); assert.equal(results[0].edition, '2013');
    await Promise.all([finish(first.lease), finish(second.lease)]);
    const third = await task(await repository.getOriginal(first.payload.originalArtifactId));
    const reused = await persistExtraction({ ...third, runner: async () => { throw new Error('Parser forbidden during reuse'); } });
    assert.equal(reused.id, results[0].id); assert.equal(reused.run_id, results[0].run_id); await finish(third.lease);
  });
  await check('four-concurrent-finishes-with-pool-max-four', async () => {
    const jobs = await Promise.all(Array.from({ length: 4 }, () => input()));
    assert.equal(ingest.options.max, 4);
    const results = await Promise.all(jobs.map((job) => finish(job.lease)));
    assert(results.every((item) => item.status === 'succeeded'));
    assert.equal(ingest.waitingCount, 0);
  });
  await check('upload-without-sql-child-recovers-immutable-object-and-rejects-divergence', async () => {
    const value = await input();
    const crash = delegate({ recordExtraction: async () => { throw new Error('FIXTURE_AFTER_UPLOAD'); } });
    await assert.rejects(persistExtraction({ ...value, repository: crash }), /FIXTURE_AFTER_UPLOAD/);
    assert.equal(await children(value), 0);
    const changed = structuredClone(raw); changed.pages[0].items[0].str += ' changed';
    await assert.rejects(persistExtraction({ ...value, runner: async () => changed }), /hash mismatch|different bytes/);
    assert.equal(await children(value), 0);
    const saved = await persistExtraction(value); assert.equal(saved.reused, false); assert.equal(await children(value), 1);
  });
  for (const failure of ['missing', 'corrupt', 'denied', 'outage']) await check(`existing-child-${failure}-fails-without-parser-or-repair`, async () => {
    const value = await input(); await persistExtraction(value);
    const path = extractionPath(value.payload); const before = parserCalls;
    if (failure === 'missing' || failure === 'corrupt') await removeObjects([path]);
    if (failure === 'corrupt') await storage.putImmutable({ bucket: 'catalogo-artifacts', path, bytes: Buffer.from('corrupt'), sha256: extractionHash('corrupt'), mediaType: 'application/json' });
    let selectedStorage = storage;
    if (failure === 'denied' || failure === 'outage') {
      const faulty = new PrivateLocalStorage({ ...storageConfig, fetchImpl: async () => new Response('{}', { status: failure === 'denied' ? 403 : 503 }) });
      selectedStorage = { get: faulty.get.bind(faulty), putImmutable: async () => { throw new Error('Repair forbidden'); } };
    }
    await assert.rejects(persistExtraction({ ...value, storage: selectedStorage }));
    assert.equal(parserCalls, before); assert.equal(await children(value), 1);
  });
  await check('source-revocation-and-terms-change-during-parser-block-upload', async () => {
    for (const field of ['retention_allowed', 'terms']) {
      const value = await input(); const before = uploaded.size;
      try {
        await assert.rejects(persistExtraction({ ...value, runner: async () => {
          await reviewer.query(field === 'terms' ? "UPDATE bronze.sources SET terms='Changed' WHERE id=$1"
            : 'UPDATE bronze.sources SET retention_allowed=false WHERE id=$1', [source.id]); return raw;
        } }), { code: 'SOURCE_UNAUTHORIZED' });
        assert.equal(uploaded.size, before); assert.equal(await children(value), 0);
      } finally { await reviewer.query('UPDATE bronze.sources SET terms=$2,retention_allowed=true WHERE id=$1', [source.id, source.terms]); }
    }
  });
  await check('source-revocation-during-upload-serializes-after-authorized-commit', async () => {
    const value = await input();
    let entered;
    let release;
    const started = new Promise((resolve) => { entered = resolve; });
    const gate = new Promise((resolve) => { release = resolve; });
    let pending;
    let revoked;
    try {
      pending = persistExtraction({ ...value, storage: { ...storage, putImmutable: async (object) => {
        entered(); await gate; return storage.putImmutable(object);
      } } });
      await started;
      revoked = reviewer.query('UPDATE bronze.sources SET retention_allowed=false WHERE id=$1', [source.id]);
      await observeWait('UPDATE bronze.sources');
      release();
      const child = await pending;
      await revoked;
      assert.equal(child.parent_id, value.payload.originalArtifactId); assert.equal(await children(value), 1);
      const next = await task(await repository.getOriginal(value.payload.originalArtifactId));
      await assert.rejects(persistExtraction(next), { code: 'SOURCE_UNAUTHORIZED' });
    } finally {
      release(); await pending; await revoked;
      await reviewer.query('UPDATE bronze.sources SET retention_allowed=true WHERE id=$1', [source.id]);
    }
  });
  await check('lease-expiration-while-waiting-for-advisory-lock-rechecked-before-effects', async () => {
    const value = await input(); const blocker = new pg.Client({ connectionString: adminUrl.href });
    await blocker.connect(); let pending;
    try {
      await blocker.query('SELECT pg_advisory_lock(hashtextextended($1,743922))', [value.payload.extractionKey]);
      pending = persistExtraction(value).then(() => null, (error) => error);
      await observeWait('pg_advisory_lock');
      await expire(value.lease);
      await blocker.query('SELECT pg_advisory_unlock(hashtextextended($1,743922))', [value.payload.extractionKey]);
      assert.equal((await pending)?.code, 'EXTRACTION_LEASE_REJECTED'); assert.equal(await children(value), 0);
    } finally { await blocker.end(); await pending; }
  });
  await check('expired-cancelled-stale-foreign-and-payload-fences-before-storage', async () => {
    for (const failure of ['expired', 'cancelled-task', 'cancelled-run', 'stale-token', 'foreign-attempt', 'foreign-run', 'payload', 'operation']) {
      const value = await input();
      if (failure === 'expired') await expire(value.lease);
      if (failure === 'cancelled-task') await fixture.query("UPDATE catalogo_ops.tasks SET status='cancelled' WHERE id=$1", [value.lease.task.id]);
      if (failure === 'cancelled-run') await fixture.query("UPDATE catalogo_ops.runs SET status='cancelled' WHERE id=$1", [value.lease.task.run_id]);
      if (failure === 'stale-token') value.lease.token = randomUUID();
      if (failure === 'foreign-attempt') value.lease.attempt.id = randomUUID();
      if (failure === 'foreign-run') value.lease.task.run_id = randomUUID();
      if (failure === 'payload') value.payload = extractionPayload({ ...value.payload, originalArtifactId: randomUUID() });
      if (failure === 'operation') await fixture.query("UPDATE catalogo_ops.tasks SET operation='acquire' WHERE id=$1", [value.lease.task.id]);
      await assert.rejects(persistExtraction({ ...value, storage: { get: async () => { assert.fail('Unauthorized Storage read'); } } }), { code: 'EXTRACTION_LEASE_REJECTED' });
    }
  });
  await check('expiry-during-upload-rolls-back-child-and-new-lease-recovers', async () => {
    const value = await input();
    // A short valid lease is allowed to expire while the real upload is underway.
    await fixture.query("UPDATE catalogo_ops.tasks SET leased_until=clock_timestamp()+interval '100 milliseconds' WHERE id=$1", [value.lease.task.id]);
    await assert.rejects(persistExtraction({ ...value, storage: { ...storage, putImmutable: async (object) => {
      await storage.putImmutable(object); await new Promise((resolve) => setTimeout(resolve, 150));
    } } }), { code: 'EXTRACTION_LEASE_REJECTED' });
    assert.equal(await children(value), 0);
    const fresh = await claimTask(ingest, { runId: value.lease.task.run_id, workerId: 'recovered', leaseMs: 300000 });
    await assert.rejects(persistExtraction(value), { code: 'EXTRACTION_LEASE_REJECTED' });
    await persistExtraction({ ...value, lease: fresh }); await finish(fresh);
  });
  await check('run-cancellation-blocks-completion-and-keeps-committed-child-recoverable', async () => {
    const value = await input(); const child = await persistExtraction(value);
    await fixture.query("UPDATE catalogo_ops.runs SET status='cancelled' WHERE id=$1", [value.lease.task.run_id]);
    await assert.rejects(finish(value.lease), /cancelled/);
    const fresh = await task(await repository.getOriginal(value.payload.originalArtifactId));
    assert.equal((await persistExtraction(fresh)).id, child.id); await finish(fresh.lease);
  });
  await check('advisory-task-source-and-completion-run-lock-waits-bounded-ten-seconds', async () => {
    const values = await Promise.all(Array.from({ length: 4 }, () => input()));
    const blockers = await Promise.all(values.map(async () => { const client = new pg.Client({ connectionString: adminUrl.href }); await client.connect(); return client; }));
    let outcomes;
    try {
      await blockers[0].query('SELECT pg_advisory_lock(hashtextextended($1,743922))', [values[0].payload.extractionKey]);
      for (const client of blockers.slice(1)) await client.query('BEGIN');
      await blockers[1].query('SELECT id FROM catalogo_ops.tasks WHERE id=$1 FOR UPDATE', [values[1].lease.task.id]);
      await blockers[2].query('SELECT id FROM bronze.sources WHERE id=$1 FOR UPDATE', [source.id]);
      await blockers[3].query('SELECT id FROM catalogo_ops.runs WHERE id=$1 FOR UPDATE', [values[3].lease.task.run_id]);
      const started = Date.now();
      outcomes = Promise.allSettled([persistExtraction(values[0]), persistExtraction(values[1]), persistExtraction(values[2]), finish(values[3].lease)]);
      await observeWait('pg_advisory_lock');
      const results = await outcomes;
      assert(results.every((item) => item.status === 'rejected'));
      assert(Date.now() - started >= 9000 && Date.now() - started < 18000);
      assert.equal(results[0].reason.code, '55P03'); assert.equal(results[1].reason.code, '55P03');
      assert.equal(results[2].reason.code, 'SOURCE_UNAUTHORIZED'); assert.equal(results[3].reason.code, '55P03');
      assert.equal(ingest.waitingCount, 0);
    } finally {
      await blockers[0].query('SELECT pg_advisory_unlock(hashtextextended($1,743922))', [values[0].payload.extractionKey]);
      for (const client of blockers.slice(1)) await client.query('ROLLBACK');
      await outcomes; await Promise.all(blockers.map((client) => client.end()));
    }
    // All four connections are usable again, with no leaked transaction or lock.
    await Promise.all(values.map((value) => finish(value.lease)));
  });
} finally {
  try {
    if (storageConfig && uploaded.size) {
      await removeObjects([...uploaded]);
      if (connected) assert.equal(await scalar("SELECT count(*)::int FROM storage.objects WHERE bucket_id='catalogo-artifacts' AND name=ANY($1::text[])", [[...uploaded]], admin), 0);
    }
  } finally {
    await Promise.all(pools.map((pool) => pool.end()));
    if (fixture) await fixture.end();
    if (created) {
      assert.match(database, /^catalogo_extraction_fixture_[0-9a-f]{12}$/);
      await admin.query(`DROP DATABASE ${database} WITH (FORCE)`);
    }
    if (connected) {
      if (created) assert.equal(await scalar('SELECT count(*)::int FROM pg_database WHERE datname=$1', [database], admin), 0);
      if (installedVersions) assert.deepEqual((await admin.query('SELECT version FROM supabase_migrations.schema_migrations ORDER BY version')).rows, installedVersions);
      if (installedRoles) assert.deepEqual(await roleSnapshot(), installedRoles);
      await admin.end();
    }
  }
}
const evidence = { schemaVersion: 1, verifiedAt: new Date().toISOString(), target: '15422-disposable-database-and-15421-private-storage',
  checks, cachedPdfRevalidated: true, isolatedParses: 0, fixtureRunnerCalls: parserCalls, paidCalls: 0, externalDownloads: 0,
  cleanup: 'fixture-database-and-storage-removed', existingRoles: 'unchanged', mainMigrationHistory: 'unchanged' };
await mkdir(new URL('.catalogo-local/evidence/', workspace), { recursive: true });
await writeFile(new URL('.catalogo-local/evidence/etapa4-persistencia.json', workspace), `${JSON.stringify(evidence, null, 2)}\n`, { mode: 0o600 });
process.stdout.write(`${JSON.stringify(evidence)}\n`);
