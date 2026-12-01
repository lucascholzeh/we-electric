// Disposable databases and preserved local files only. No Storage writes,
// downloads, paid adapters or parsers; the principal is read for the upgrade copy.
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import pg from 'pg';
import { LOCAL_DATABASE_URL, assertLocalUrl } from '../src/localSafety.js';
import { loadLocalRoleOptions } from '../src/catalogo/localRoles.js';
import { CandidateRepository } from '../src/catalogo/candidateRepository.js';
import { SilverReviewRepository } from '../src/catalogo/silverReviewRepository.js';
import { createCandidateRuntime } from '../src/catalogo/candidates/runtime.js';
import { prepareCandidateBatch } from '../src/catalogo/candidates/persist.js';
import { prepareSilverReview, applySilverReview } from '../src/catalogo/candidates/review.js';
import { canonicalJson, candidateHash, BYD_POLICY_VERSION } from '../src/catalogo/candidates/contract.js';
import { bydFixture } from './fixtures/byd.mjs';
import * as operations from '../src/catalogo/operations.js';

process.env.WE_ENV = 'local';
assert.equal(new URL(assertLocalUrl(LOCAL_DATABASE_URL, 'DATABASE_URL')).port, '15422');
const admin = new pg.Client({ connectionString: LOCAL_DATABASE_URL, connectionTimeoutMillis: 5000 });
const databases = [], connections = [], checks = [];
const directory = new URL('../supabase/migrations/', import.meta.url);
const names = (await readdir(directory)).filter((name) => /^\d{14}_[a-z0-9_]+\.sql$/u.test(name)).sort();
assert.equal(names.length, 13); assert.match(names.at(-1), /_catalogo_byd_silver.sql$/u);
const migrationHashes = await Promise.all(names.map(async (name) => candidateHash(await readFile(new URL(name, directory)))));
const scalar = async (client, sql, parameters = []) => Object.values((await client.query(sql, parameters)).rows[0])[0];
const rowsOf = async (client, table) => (await client.query(`SELECT to_jsonb(t) AS row FROM ${table} t ORDER BY to_jsonb(t)::text`)).rows.map(({ row }) => row);
const coreTables = ['bronze.sources', 'bronze.artifacts', 'bronze.evidence', 'silver.candidate_batches', 'silver.candidates',
  'catalogo_ops.silver_reviews', 'catalogo_ops.silver_review_fields', 'silver.subjects', 'silver.vehicles', 'silver.observations',
  'silver.contexts', 'gold.revisions', 'gold.vehicles', 'storage.objects', 'catalogo_ops.credit_budgets', 'catalogo_ops.credit_reservations',
  'catalogo_ops.paid_policies', 'catalogo_ops.paid_requests', 'catalogo_ops.paid_charge_reviews', 'catalogo_ops.paid_task_finishes'];
async function snapshot() {
  const tables = {};
  for (const table of coreTables) { const rows = await rowsOf(admin, table); tables[table] = { count: rows.length, sha256: candidateHash(canonicalJson(rows)) }; }
  return { migrations: (await admin.query('SELECT version FROM supabase_migrations.schema_migrations ORDER BY version')).rows, tables,
    attempts: candidateHash(canonicalJson(await rowsOf(admin, 'catalogo_ops.attempts'))),
    roles: (await admin.query("SELECT rolname,rolsuper,rolinherit,rolcreaterole,rolcreatedb,rolcanlogin,rolbypassrls,rolconfig FROM pg_roles WHERE rolname LIKE 'catalogo_%' ORDER BY rolname")).rows };
}
const check = async (name, callback) => { await callback(); checks.push(name); process.stdout.write(`PASS ${name}\n`); };
async function migrate(client, name) {
  let sql = await readFile(new URL(name, directory), 'utf8');
  if (name.endsWith('_catalogo_foundation.sql')) sql = sql.replace(/DO \$\$[\s\S]*?END \$\$;/u, '-- Reuse unchanged existing cluster roles.');
  await client.query('BEGIN');
  try { await client.query(sql); await client.query('COMMIT'); } catch (error) { await client.query('ROLLBACK'); throw error; }
}
async function disposable(mode, count) {
  const name = `catalogo_byd_${mode}_${randomBytes(6).toString('hex')}`;
  assert.match(name, /^catalogo_byd_(empty|upgrade)_[a-f0-9]{12}$/u);
  await admin.query(`CREATE DATABASE ${name}`); databases.push(name);
  const url = new URL(LOCAL_DATABASE_URL); url.pathname = `/${name}`;
  const client = new pg.Client({ connectionString: url.href }); await client.connect(); connections.push(client);
  await client.query(`CREATE SCHEMA storage; CREATE TABLE storage.buckets(id text PRIMARY KEY,name text NOT NULL,public boolean,file_size_limit bigint);
    CREATE TABLE storage.objects(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),bucket_id text REFERENCES storage.buckets,name text);
    ALTER TABLE storage.buckets ENABLE ROW LEVEL SECURITY; ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY`);
  for (const migration of names.slice(0, count)) await migrate(client, migration);
  return { client, name };
}
async function rolePool(kind, database) {
  const options = await loadLocalRoleOptions(kind), url = new URL(options.connectionString); url.pathname = `/${database}`;
  const pool = new pg.Pool({ ...options, connectionString: url.href, max: 6, connectionTimeoutMillis: 5000 }); connections.push(pool);
  assert.equal(await scalar(pool, 'SELECT current_user'), `catalogo_${kind}`);
  assert.equal(await scalar(pool, 'SELECT session_user'), `catalogo_${kind}_local`);
  assert.equal(await scalar(pool, 'SELECT rolsuper OR rolbypassrls FROM pg_roles WHERE rolname=current_user'), false);
  return pool;
}
const deferred = (row, policyVersion = BYD_POLICY_VERSION) => ({ reviewKey: randomUUID(), candidateId: row.id,
  candidateSha256: row.candidate_sha256, policyVersion, expectedPreviousReviewId: null, action: 'defer',
  reason: 'Evidência documental privada; ano-modelo e mercado permanecem indeterminados.', identity: null,
  fields: Object.keys(row.payload.fields).map((sourceFieldKey) => ({ sourceFieldKey, decision: 'defer', reason: 'Preservar evidência pendente' })) });
const evidence = new URL('../../.catalogo-local/byd-silver/verification.json', import.meta.url);
await mkdir(new URL('.', evidence), { recursive: true });
const nativeFetch = globalThis.fetch;
let forbiddenCalls = 0, before, failure;
globalThis.fetch = async () => { forbiddenCalls++; throw new Error('Network forbidden in BYD verifier'); };
try {
  await admin.connect(); before = await snapshot();
  assert.ok([12, 13].includes(before.migrations.length));
  assert.deepEqual(before.migrations, names.slice(0, before.migrations.length).map((name) => ({ version: name.slice(0, 14) })));
  await check('clean-thirteen-migration-install-private-helpers-no-evidence-UUIDs', async () => {
    const { client } = await disposable('empty', 13);
    assert.equal(await scalar(client, 'SELECT count(*)::int FROM bronze.artifacts'), 0);
    const sql = await readFile(new URL(names.at(-1), directory), 'utf8');
    assert(!/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}/u.test(sql)); assert(!/ALTER FUNCTION[\s\S]*RENAME/u.test(sql));
    const helpers = (await client.query(`SELECT p.oid::regprocedure::text AS signature,p.proconfig FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='catalogo_ops' AND p.proname IN ('silver_byd_entries','silver_byd_layout','persist_byd_candidate_batch','apply_byd_silver_review')`)).rows;
    assert.equal(helpers.length, 4);
    for (const helper of helpers) {
      assert(helper.proconfig.some((value) => ['search_path=', 'search_path=""'].includes(value)));
      for (const role of ['anon', 'authenticated', 'service_role', 'catalogo_api', 'catalogo_publisher', 'catalogo_ingest', 'catalogo_reviewer'])
        assert.equal(await scalar(client, "SELECT has_function_privilege($1,$2,'EXECUTE')", [role, helper.signature]), false);
    }
  });
  const { client: db, name } = await disposable('upgrade', 12);
  const ingest = await rolePool('ingest', name), reviewer = await rolePool('reviewer', name);
  const repository = new CandidateRepository(ingest), reviews = new SilverReviewRepository(reviewer);
  const copied = ['catalogo_ops.runs', 'bronze.sources', 'bronze.artifacts', 'bronze.local_submission_manifests', 'bronze.evidence',
    'silver.candidate_batches', 'silver.candidates', 'catalogo_ops.silver_reviews', 'catalogo_ops.silver_review_fields'];
  const history = {};
  await check('upgrade-twelve-preserves-historical-data-policies-and-replay-IDs', async () => {
    await db.query('BEGIN');
    try {
      for (const table of copied) {
        const rows = await rowsOf(admin, table);
        if (table === 'bronze.artifacts') {
          const pending = [...rows], inserted = new Set();
          while (pending.length) {
            const index = pending.findIndex((row) => row.parent_id === null || inserted.has(row.parent_id)); assert(index >= 0);
            const [row] = pending.splice(index, 1);
            await db.query('INSERT INTO bronze.artifacts SELECT (jsonb_populate_record(NULL::bronze.artifacts,$1::jsonb)).*', [JSON.stringify(row)]); inserted.add(row.id);
          }
        } else if (rows.length) await db.query(`INSERT INTO ${table} SELECT * FROM jsonb_populate_recordset(NULL::${table},$1::jsonb)`, [JSON.stringify(rows)]);
      }
      await db.query('COMMIT');
    } catch (error) { await db.query('ROLLBACK'); throw error; }
    for (const table of copied) history[table] = candidateHash(canonicalJson(await rowsOf(db, table)));
    const privileges = (await db.query(`SELECT p.oid::regprocedure::text AS signature,p.proacl FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='catalogo_ops' AND p.proname IN ('persist_candidate_batch','apply_silver_review','persist_pdf_candidate_batch_v1','apply_pdf_silver_review_v1','record_firecrawl_pdf') ORDER BY p.proname`)).rows;
    await migrate(db, names.at(-1));
    for (const table of copied) assert.equal(candidateHash(canonicalJson(await rowsOf(db, table))), history[table]);
    assert.deepEqual((await db.query(`SELECT p.oid::regprocedure::text AS signature,p.proacl FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='catalogo_ops' AND p.proname IN ('persist_candidate_batch','apply_silver_review','persist_pdf_candidate_batch_v1','apply_pdf_silver_review_v1','record_firecrawl_pdf') ORDER BY p.proname`)).rows, privileges);
    const legacy = (await db.query("SELECT DISTINCT ON (b.report->>'layoutId') c.*,b.report->>'layoutId' AS layout,b.adapter_descriptor->>'name' AS adapter FROM silver.candidates c JOIN silver.candidate_batches b ON b.id=c.batch_id ORDER BY b.report->>'layoutId',c.ordinal")).rows;
    for (const row of legacy) {
      const policy = row.adapter === 'manufacturer-pdf-candidates' ? 'manufacturer-technical-pdf-v1' : row.adapter === 'inmetro-row-candidates'
        ? 'inmetro-local-xlsx-review-v1' : 'inmetro-numeric-pdf-v1';
      const snapshot = await reviews.getCandidate(row.id), request = deferred(row, policy); request.fields = []; request.expectedPreviousReviewId = snapshot.latestReview?.id ?? null;
      const applied = await reviews.applyReview({ proposal: request }); assert.deepEqual(await reviews.applyReview({ proposal: request }), { ...applied, reused: true });
    }
    assert.ok(legacy.some((row) => row.adapter === 'manufacturer-pdf-candidates'));
    assert.ok(legacy.some((row) => row.adapter === 'inmetro-row-candidates'));
    assert.ok(legacy.some((row) => row.adapter === 'inmetro-pdf-candidates'));
  });
  const fixtures = await Promise.all([bydFixture('dolphin'), bydFixture('king')]);
  const memory = new Map(fixtures.flatMap((fixture) => [...fixture.objects]));
  const storage = { get: async ({ path, sha256 }) => {
    const bytes = memory.get(path); assert(Buffer.isBuffer(bytes), 'Only preserved BYD objects may be read'); assert.equal(candidateHash(bytes), sha256); return bytes;
  } };
  const host = { repository: reviews, storage };
  const prepared = await Promise.all(fixtures.map((fixture) => prepareCandidateBatch({ extractionArtifactId: fixture.extraction.id, repository, storage })));
  async function newTask(preparation, leaseMs = 300000) {
    const run = await operations.createRun(ingest, { operation: 'normalize', idempotencyKey: randomUUID() });
    await operations.enqueue(ingest, { runId: run.id, operation: 'normalize', idempotencyKey: preparation.batchKey,
      payload: { batchKey: preparation.batchKey, identity: preparation.identity } });
    return operations.claimTask(ingest, { runId: run.id, workerId: 'offline-byd-verifier', leaseMs });
  }
  const counts = async () => {
    const result = {};
    for (const table of ['silver.candidate_batches', 'silver.candidates', 'catalogo_ops.silver_reviews', 'catalogo_ops.silver_review_fields', 'bronze.evidence',
      'silver.subjects', 'silver.vehicles', 'silver.observations', 'silver.contexts', 'gold.revisions']) result[table] = await scalar(db, `SELECT count(*)::int FROM ${table}`);
    return result;
  };
  await check('late-second-candidate-failure-rolls-back-entire-King-batch', async () => {
    const previous = await counts();
    await db.query("CREATE FUNCTION catalogo_ops.test_byd_batch_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.ordinal=1 THEN RAISE EXCEPTION 'SYNTHETIC_SECOND_ROW_FAILURE'; END IF; RETURN NEW; END $$; CREATE TRIGGER test_byd_batch_failure BEFORE INSERT ON silver.candidates FOR EACH ROW EXECUTE FUNCTION catalogo_ops.test_byd_batch_failure()");
    await assert.rejects(repository.persistBatch({ lease: await newTask(prepared[1]), ...prepared[1] }), /SYNTHETIC_SECOND_ROW_FAILURE/u); assert.deepEqual(await counts(), previous);
    await db.query('DROP TRIGGER test_byd_batch_failure ON silver.candidates; DROP FUNCTION catalogo_ops.test_byd_batch_failure()');
  });
  const batches = [], candidates = [];
  await check('two-batches-three-candidates-concurrent-normalizers-stable-reuse-and-CLI-inspection', async () => {
    const previous = await counts();
    for (const preparation of prepared) {
      const leases = await Promise.all([newTask(preparation), newTask(preparation)]);
      const result = await Promise.all(leases.map((lease) => repository.persistBatch({ lease, ...preparation })));
      assert.equal(result[0].batchId, result[1].batchId); assert.equal(result.filter((row) => row.reused).length, 1); batches.push(result[0]);
      const rows = (await db.query('SELECT * FROM silver.candidates WHERE batch_id=$1 ORDER BY ordinal', [result[0].batchId])).rows; candidates.push(...rows);
      const repeated = await repository.persistBatch({ lease: await newTask(preparation), ...preparation }); assert.equal(repeated.batchId, result[0].batchId); assert.equal(repeated.reused, true);
    }
    assert.deepEqual(candidates.map((candidate) => Object.keys(candidate.payload.fields).length), [90, 110, 110]);
    const runtime = createCandidateRuntime({ candidateRepository: repository, storage });
    for (const candidate of candidates) {
      const shown = await runtime.candidateShow({ candidateId: candidate.id }); assert.deepEqual(shown.policyVersions, [BYD_POLICY_VERSION]); assert.equal(shown.promotableFieldCount, 0);
    }
    const now = await counts(); assert.equal(now['silver.candidates'] - previous['silver.candidates'], 3); assert.equal(now['silver.candidate_batches'] - previous['silver.candidate_batches'], 2);
  });
  await check('direct-SQL-tampered-map-version-value-unit-cycle-scope-domain-and-row-hash-rejected', async () => {
    const previous = await counts();
    for (const mutate of [(value) => { value.output.candidates[0].fields.versionLabel.value = 'GS'; },
      (value) => { value.output.candidates[0].fields.combinedPower.context.unit = 'kW'; },
      (value) => { value.output.candidates[0].fields.electricRange.context.cycle = 'NEDC'; },
      (value) => { value.output.candidates[0].fields.usbPorts.context.qualifiers.scope = 'variant_column'; },
      (value) => { value.output.candidates[0].fields.combinedPower.domain = 'thermal_power'; },
      (value) => { value.identity.adapterDescriptor.contract.source.sourceKey = 'chevrolet'; },
      (value) => { value.identity.layoutDescriptorSha256 = 'a'.repeat(64); }, (value) => { value.output.pages[0].items.pop(); }]) {
      const changed = structuredClone({ identity: prepared[1].identity, output: prepared[1].output }); mutate(changed);
      await assert.rejects(repository.persistBatch({ lease: await newTask(prepared[1]), ...changed })); assert.deepEqual(await counts(), previous);
    }
  });
  await check('lease-expiry-waiting-on-batch-lock-cancellation-and-timeout-preserve-all-rows', async () => {
    const previous = await counts(), lock = new pg.Client({ connectionString: new URL(`/${name}`, LOCAL_DATABASE_URL).href }); await lock.connect();
    try {
      await lock.query('BEGIN'); await lock.query('SELECT pg_advisory_xact_lock(hashtextextended($1,743923))', [prepared[0].batchKey]);
      const lease = await newTask(prepared[0], 1000), rejection = assert.rejects(repository.persistBatch({ lease, ...prepared[0] }), /LEASE|lease/u);
      await new Promise((resolve) => setTimeout(resolve, 1200)); await lock.query('COMMIT'); await rejection;
      const cancelled = await newTask(prepared[0]); await db.query("UPDATE catalogo_ops.runs SET status='cancelled' WHERE id=$1", [cancelled.task.run_id]);
      await assert.rejects(repository.persistBatch({ lease: cancelled, ...prepared[0] }));
      await lock.query('BEGIN'); await lock.query('SELECT pg_advisory_xact_lock(hashtextextended($1,743923))', [prepared[0].batchKey]);
      const timed = await newTask(prepared[0]), client = await ingest.connect();
      try {
        await client.query('BEGIN'); await client.query("SET LOCAL statement_timeout='50ms'");
        await assert.rejects(client.query('SELECT catalogo_ops.persist_candidate_batch($1,$2,$3,$4,$5,$6)', [timed.task.id, timed.attempt.id, timed.token,
          canonicalJson(prepared[0].identity), canonicalJson(prepared[0].output), JSON.stringify(prepared[0].output.candidates.map(canonicalJson))]), /statement timeout/u);
      } finally { await client.query('ROLLBACK'); client.release(); await lock.query('COMMIT'); }
    } finally { await lock.query('ROLLBACK'); await lock.end(); }
    assert.deepEqual(await counts(), previous);
  });
  const requests = candidates.map((candidate) => deferred(candidate));
  await check('checker-read-only-three-atomic-defer-reviews-310-decisions-and-idempotency', async () => {
    const previous = await counts();
    for (const request of requests) {
      const snapshot = await counts(); const checked = await prepareSilverReview({ ...host, proposal: request }); assert.equal(checked.pendingEvidence.length, 0); assert.deepEqual(await counts(), snapshot);
      const applied = await applySilverReview({ ...host, proposal: request }); assert.deepEqual(applied.observationIds, []);
      const repeated = await Promise.all([applySilverReview({ ...host, proposal: request }), applySilverReview({ ...host, proposal: request })]);
      assert.ok(repeated.every((row) => row.reviewId === applied.reviewId && row.reused));
      await assert.rejects(reviews.applyReview({ proposal: { ...request, reviewKey: randomUUID() } }), /SILVER_PROPOSAL_STALE/u);
    }
    const now = await counts(); assert.equal(now['catalogo_ops.silver_reviews'] - previous['catalogo_ops.silver_reviews'], 3);
    assert.equal(now['catalogo_ops.silver_review_fields'] - previous['catalogo_ops.silver_review_fields'], 310);
    for (const table of ['silver.vehicles', 'silver.observations', 'silver.contexts', 'gold.revisions']) assert.equal(now[table], previous[table]);
  });
  await check('direct-review-approval-identity-domain-policy-duplicates-overflow-and-stale-rejected-atomically', async () => {
    const previous = await counts();
    for (const mutate of [(request) => { request.action = 'approve_fields'; }, (request) => { request.identity = {}; },
      (request) => { request.fields[109].domain = 'thermal_power'; }, (request) => { request.policyVersion = 'manufacturer-technical-pdf-v1'; },
      (request) => { request.fields[109] = request.fields[0]; }, (request) => { request.fields[109].sourceFieldKey = 'thermalPower'; },
      (request) => { request.fields[109].reason = ''; }, (request) => { request.fields.push({ sourceFieldKey: 'extra', decision: 'defer', reason: 'Extra' }); },
      ...['__proto__', 'constructor', 'toString', 'hasOwnProperty'].map((key) => (request) => { request.fields = [{ sourceFieldKey: key, decision: 'defer', reason: 'Inherited property' }]; })]) {
      const request = structuredClone(requests[1]); request.reviewKey = randomUUID(); mutate(request);
      await assert.rejects(prepareSilverReview({ ...host, proposal: request })); await assert.rejects(reviews.applyReview({ proposal: request })); assert.deepEqual(await counts(), previous);
    }
    await assert.rejects(reviews.applyReview({ proposal: { ...requests[1], reason: 'Changed same key' } }), /SILVER_REVIEW_CONFLICT/u);
  });
  await check('late-review-field-failure-rolls-back-whole-110-field-revision', async () => {
    const previous = await counts(), request = structuredClone(requests[2]); request.reviewKey = randomUUID();
    request.expectedPreviousReviewId = (await reviews.getCandidate(request.candidateId)).latestReview.id;
    await db.query(`CREATE FUNCTION catalogo_ops.test_byd_review_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      IF NEW.source_field_key='width' THEN RAISE EXCEPTION 'SYNTHETIC_LATE_FIELD_FAILURE'; END IF; RETURN NEW; END $$;
      CREATE TRIGGER test_byd_review_failure BEFORE INSERT ON catalogo_ops.silver_review_fields FOR EACH ROW EXECUTE FUNCTION catalogo_ops.test_byd_review_failure()`);
    await assert.rejects(applySilverReview({ ...host, proposal: request }), /SYNTHETIC_LATE_FIELD_FAILURE/u); assert.deepEqual(await counts(), previous);
    await db.query('DROP TRIGGER test_byd_review_failure ON catalogo_ops.silver_review_fields; DROP FUNCTION catalogo_ops.test_byd_review_failure()');
  });
  await check('terms-retention-and-creation-run-cancellation-block-reuse-and-review-check-apply', async () => {
    const source = prepared[0].source, previous = await counts();
    for (const change of ["retention_allowed=false", "terms='Changed synthetic terms'"]) {
      try {
        await db.query(`UPDATE bronze.sources SET ${change} WHERE id=$1`, [source.id]);
        await assert.rejects(prepareSilverReview({ ...host, proposal: requests[0] })); await assert.rejects(reviews.applyReview({ proposal: requests[0] }));
        await assert.rejects(repository.persistBatch({ lease: await newTask(prepared[0]), ...prepared[0] }));
      } finally { await db.query('UPDATE bronze.sources SET retention_allowed=true,terms=$2 WHERE id=$1', [source.id, source.terms]); }
    }
    const batchRun = await scalar(db, 'SELECT run_id FROM silver.candidate_batches WHERE id=$1', [batches[0].batchId]);
    for (const runId of [prepared[0].original.run_id, prepared[0].extraction.run_id, batchRun]) {
      const status = await scalar(db, 'SELECT status FROM catalogo_ops.runs WHERE id=$1', [runId]);
      try {
        await db.query("UPDATE catalogo_ops.runs SET status='cancelled' WHERE id=$1", [runId]);
        await assert.rejects(prepareSilverReview({ ...host, proposal: requests[0] }), /BYD_(SOURCE|BATCH)_RUN_INVALID/u);
        await assert.rejects(reviews.applyReview({ proposal: requests[0] }));
        await assert.rejects(repository.persistBatch({ lease: await newTask(prepared[0]), ...prepared[0] }));
      } finally { await db.query('UPDATE catalogo_ops.runs SET status=$2 WHERE id=$1', [runId, status]); }
    }
    assert.deepEqual(await counts(), previous);
  });
  await check('private-restricted-roles-RLS-direct-DML-and-unchanged-semantic-and-paid-state', async () => {
    for (const role of ['anon', 'authenticated', 'service_role', 'catalogo_api', 'catalogo_publisher'])
      for (const table of ['silver.candidates', 'silver.candidate_batches', 'catalogo_ops.silver_reviews', 'catalogo_ops.silver_review_fields'])
        assert.equal(await scalar(db, "SELECT has_table_privilege($1,$2,'SELECT')", [role, table]), false);
    await assert.rejects(ingest.query("SELECT catalogo_ops.apply_silver_review('{}')")); await assert.rejects(reviewer.query('INSERT INTO silver.observations DEFAULT VALUES'));
    await db.query('BEGIN');
    try { await db.query('GRANT USAGE ON SCHEMA silver TO anon; GRANT SELECT ON silver.candidates TO anon; SET LOCAL ROLE anon');
      assert.equal(await scalar(db, 'SELECT count(*)::int FROM silver.candidates'), 0);
    } finally { await db.query('ROLLBACK'); }
    assert.equal(await scalar(db, 'SELECT count(*)::int FROM silver.vehicles'), 0); assert.equal(await scalar(db, 'SELECT count(*)::int FROM silver.observations'), 0);
  });
} catch (error) { failure = error; }
finally {
  try {
    for (const connection of connections.reverse()) await connection.end();
    for (const database of databases.reverse()) { assert.match(database, /^catalogo_byd_(empty|upgrade)_[a-f0-9]{12}$/u); await admin.query(`DROP DATABASE ${database} WITH (FORCE)`); }
    if (before) assert.deepEqual(await snapshot(), before);
    assert.deepEqual(await Promise.all(names.map(async (name) => candidateHash(await readFile(new URL(name, directory))))), migrationHashes);
    assert.equal(forbiddenCalls, 0);
  } catch (error) { failure ??= error; }
  finally { await admin.end(); globalThis.fetch = nativeFetch; }
}
const report = { passed: !failure, verifiedAt: new Date().toISOString(), checks, migrationHashes,
  principalPreserved: !failure, disposableDatabasesRemoved: !failure, candidateCount: 3, fields: [90, 110, 110], decisions: 310,
  paidCalls: 0, downloads: 0, parserCalls: 0, forbiddenCalls, ...(failure ? { errorCode: failure.code ?? failure.name, message: failure.message } : {}) };
await writeFile(evidence, `${JSON.stringify(report, null, 2)}\n`);
if (failure) throw failure;
process.stdout.write(`${JSON.stringify(report)}\n`);
