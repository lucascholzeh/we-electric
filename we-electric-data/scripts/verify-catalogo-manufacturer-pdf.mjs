import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import pg from 'pg';
import { parse } from 'dotenv';
import { LOCAL_DATABASE_URL, LOCAL_SUPABASE_URL, assertLocalUrl } from '../src/localSafety.js';
import { loadLocalRoleOptions } from '../src/catalogo/localRoles.js';
import { PrivateLocalStorage } from '../src/catalogo/privateStorage.js';
import { CandidateRepository } from '../src/catalogo/candidateRepository.js';
import { SilverReviewRepository } from '../src/catalogo/silverReviewRepository.js';
import { createCandidateRuntime } from '../src/catalogo/candidates/runtime.js';
import { prepareCandidateBatch } from '../src/catalogo/candidates/persist.js';
import { prepareSilverReview, applySilverReview, suggestedContextEvidence, suggestedManufacturerIdentityEvidence } from '../src/catalogo/candidates/review.js';
import { canonicalJson, candidateHash, MANUFACTURER_POLICY_VERSION, MANUFACTURER_DESCRIPTOR_SHA256 } from '../src/catalogo/candidates/contract.js';
import * as operations from '../src/catalogo/operations.js';

process.env.WE_ENV = 'local';
assert.equal(new URL(assertLocalUrl(LOCAL_DATABASE_URL, 'DATABASE_URL')).port, '15422');
assert.equal(new URL(assertLocalUrl(LOCAL_SUPABASE_URL, 'SUPABASE_URL')).port, '15421');
const admin = new pg.Client({ connectionString: LOCAL_DATABASE_URL, connectionTimeoutMillis: 5000 });
const databases = [], connections = [], checks = [];
const dir = new URL('../supabase/migrations/', import.meta.url);
const names = (await readdir(dir)).filter((name) => /^\d{14}_[a-z0-9_]+\.sql$/u.test(name)).sort();
assert.equal(names.length, 11); assert.match(names.at(-1), /_catalogo_manufacturer_pdf.sql$/u);
const migrationHashes = await Promise.all(names.map(async (name) => candidateHash(await readFile(new URL(name, dir)))));
const scalar = async (client, sql, params = []) => Object.values((await client.query(sql, params)).rows[0])[0];
const check = async (name, fn) => { await fn(); checks.push(name); process.stdout.write(`PASS ${name}\n`); };
const localRows = async (client, table) => (await client.query(`SELECT to_jsonb(t) AS row FROM ${table} t ORDER BY to_jsonb(t)::text`)).rows.map((r) => r.row);
const coreTables = ['bronze.artifacts', 'bronze.evidence', 'silver.candidate_batches', 'silver.candidates', 'catalogo_ops.silver_reviews',
  'catalogo_ops.silver_review_fields', 'silver.subjects', 'silver.vehicles', 'silver.observations', 'silver.contexts', 'gold.revisions', 'storage.objects'];
async function snapshot() {
  const migrations = (await admin.query('SELECT version FROM supabase_migrations.schema_migrations ORDER BY version')).rows, tables = {};
  for (const table of coreTables) { const rows = await localRows(admin, table); tables[table] = { count: rows.length, sha256: candidateHash(canonicalJson(rows)) }; }
  return { migrations, tables, roles: (await admin.query("SELECT rolname,rolsuper,rolinherit,rolcreaterole,rolcreatedb,rolcanlogin,rolbypassrls,rolconfig FROM pg_roles WHERE rolname LIKE 'catalogo_%' ORDER BY rolname")).rows };
}
async function migrate(client, name) {
  let sql = await readFile(new URL(name, dir), 'utf8');
  if (name.endsWith('_catalogo_foundation.sql')) sql = sql.replace(/DO \$\$[\s\S]*?END \$\$;/u, '-- Disposable database reuses existing cluster roles.');
  await client.query('BEGIN');
  try { await client.query(sql); await client.query('COMMIT'); }
  catch (error) { await client.query('ROLLBACK'); throw error; }
}
async function disposable(mode, count) {
  const name = `catalogo_manufacturer_${mode}_${randomBytes(6).toString('hex')}`;
  assert.match(name, /^catalogo_manufacturer_(empty|upgrade)_[a-f0-9]{12}$/u);
  await admin.query(`CREATE DATABASE ${name}`); databases.push(name);
  const url = new URL(LOCAL_DATABASE_URL); url.pathname = `/${name}`;
  const client = new pg.Client({ connectionString: url.href }); await client.connect(); connections.push(client);
  await client.query(`CREATE SCHEMA storage; CREATE TABLE storage.buckets(id text PRIMARY KEY,name text NOT NULL,public boolean,file_size_limit bigint);
   CREATE TABLE storage.objects(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),bucket_id text REFERENCES storage.buckets,name text);
   ALTER TABLE storage.buckets ENABLE ROW LEVEL SECURITY; ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;`);
  for (const migration of names.slice(0, count)) await migrate(client, migration);
  return { client, name };
}
async function rolePool(kind, database) {
  const options = await loadLocalRoleOptions(kind), url = new URL(options.connectionString); url.pathname = `/${database}`;
  const pool = new pg.Pool({ ...options, connectionString: url.href, max: 4, connectionTimeoutMillis: 5000 }); connections.push(pool);
  assert.equal(await scalar(pool, 'SELECT current_user'), `catalogo_${kind}`);
  assert.equal(await scalar(pool, 'SELECT session_user'), `catalogo_${kind}_local`);
  return pool;
}
const deferred = (row, policyVersion = MANUFACTURER_POLICY_VERSION) => ({ reviewKey: randomUUID(), candidateId: row.id,
  candidateSha256: row.candidate_sha256, policyVersion, expectedPreviousReviewId: null, action: 'defer',
  reason: 'Ano-modelo e mercado de venda não estão explícitos; no diesel, torque AT/MT requer associação documental.', identity: null,
  fields: Object.keys(row.payload.fields).map((sourceFieldKey) => ({ sourceFieldKey, decision: 'defer', reason: 'Preservado aguardando evidência documental' })) });
let before;
try {
  await admin.connect(); before = await snapshot(); assert.equal(before.migrations.length, 10);
  assert.equal(before.tables['silver.observations'].count, 0); assert.equal(before.tables['silver.vehicles'].count, 0);
  await check('empty database: eleven migrations install without evidence UUIDs or data', async () => {
    const { client } = await disposable('empty', 11);
    assert.equal(await scalar(client, 'SELECT count(*)::int FROM bronze.artifacts'), 0);
    const sql = await readFile(new URL(names.at(-1), dir), 'utf8');
    assert(!/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}/u.test(sql));
    assert(!/ALTER FUNCTION[\s\S]*RENAME/u.test(sql));
    const helpers = (await client.query("SELECT p.oid::regprocedure::text AS signature FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='catalogo_ops' AND p.proname LIKE '%manufacturer%'")).rows;
    assert.equal(helpers.length, 6);
    for (const { signature } of helpers) for (const role of ['anon', 'authenticated', 'service_role', 'catalogo_api', 'catalogo_publisher', 'catalogo_ingest', 'catalogo_reviewer'])
      assert.equal(await scalar(client, "SELECT has_function_privilege($1,$2,'EXECUTE')", [role, signature]), false);
  });
  const { client: db, name } = await disposable('upgrade', 10);
  const ingest = await rolePool('ingest', name), reviewer = await rolePool('reviewer', name);
  const copied = ['catalogo_ops.runs', 'bronze.sources', 'bronze.artifacts', 'bronze.local_submission_manifests', 'bronze.evidence', 'silver.candidate_batches', 'silver.candidates'];
  const history = {};
  await check('upgrade10: preserve all historical INMETRO/XLSX hashes and replay requests', async () => {
    await db.query('BEGIN');
    for (const table of copied) {
      history[table] = await localRows(admin, table);
      if (table === 'bronze.artifacts') {
        const pending = [...history[table]], inserted = new Set();
        while (pending.length) {
          const index = pending.findIndex((row) => row.parent_id === null || inserted.has(row.parent_id)); assert(index >= 0);
          const [row] = pending.splice(index, 1);
          await db.query('INSERT INTO bronze.artifacts SELECT (jsonb_populate_record(NULL::bronze.artifacts,$1::jsonb)).*', [JSON.stringify(row)]); inserted.add(row.id);
        }
      } else if (history[table].length) await db.query(`INSERT INTO ${table} SELECT * FROM jsonb_populate_recordset(NULL::${table},$1::jsonb)`, [JSON.stringify(history[table])]);
    }
    await db.query('COMMIT');
    const legacyRepo = new SilverReviewRepository(reviewer);
    const historical = (await db.query("SELECT DISTINCT ON (b.report->>'layoutId') c.*,b.report->>'layoutId' AS layout,b.adapter_descriptor->>'name' AS adapter FROM silver.candidates c JOIN silver.candidate_batches b ON b.id=c.batch_id ORDER BY b.report->>'layoutId',c.ordinal")).rows;
    const requests = [];
    for (const row of historical) for (const policy of row.layout === 'inmetro-pdf-2013-23-v1' ? ['inmetro-liquid-2013-v1', 'inmetro-numeric-pdf-v1']
      : [row.adapter === 'inmetro-row-candidates' ? 'inmetro-local-xlsx-review-v1' : 'inmetro-numeric-pdf-v1']) {
      const latest = await legacyRepo.getCandidate(row.id), proposal = deferred(row, policy); proposal.fields = []; proposal.expectedPreviousReviewId = latest.latestReview?.id ?? null;
      const applied = await legacyRepo.applyReview({ proposal });
      const saved = await scalar(db, 'SELECT to_jsonb(r) FROM catalogo_ops.silver_reviews r WHERE id=$1', [applied.reviewId]);
      requests.push({ proposal, applied, saved });
    }
    assert.equal(requests.length, 4);
    const privileges = (await db.query("SELECT p.oid::regprocedure::text AS signature,p.proacl FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='catalogo_ops' AND p.proname IN ('persist_candidate_batch','apply_silver_review','persist_pdf_candidate_batch_v1','apply_pdf_silver_review_v1') ORDER BY p.proname")).rows;
    await migrate(db, names.at(-1));
    for (const { proposal, applied, saved } of requests) {
      assert.deepEqual(await legacyRepo.applyReview({ proposal }), { ...applied, reused: true });
      assert.deepEqual(await scalar(db, 'SELECT to_jsonb(r) FROM catalogo_ops.silver_reviews r WHERE id=$1', [applied.reviewId]), saved);
    }
    for (const table of copied) assert.deepEqual(await localRows(db, table), history[table]);
    assert.deepEqual((await db.query("SELECT p.oid::regprocedure::text AS signature,p.proacl FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='catalogo_ops' AND p.proname IN ('persist_candidate_batch','apply_silver_review','persist_pdf_candidate_batch_v1','apply_pdf_silver_review_v1') ORDER BY p.proname")).rows, privileges);
  });
  const settings = parse(await readFile(new URL('../.env.catalogo.local', import.meta.url), 'utf8'));
  const realStorage = new PrivateLocalStorage({ url: LOCAL_SUPABASE_URL, key: settings.SUPABASE_SERVICE_ROLE_KEY }); await realStorage.assertPrivateLocal();
  const memory = new Map(), storage = { get: (input) => memory.has(input.path) ? Buffer.from(memory.get(input.path)) : realStorage.get(input) };
  const repository = new CandidateRepository(ingest), reviews = new SilverReviewRepository(reviewer);
  const runtime = createCandidateRuntime({ pool: ingest, storage, candidateRepository: repository, silverReviewRepository: reviews });
  const host = { repository: reviews, storage };
  const descriptor = JSON.parse(await readFile(new URL('../../docs/catalogo/fixtures/chevrolet-trailblazer-2013-layout.json', import.meta.url), 'utf8'));
  assert.equal(candidateHash(canonicalJson(descriptor)), MANUFACTURER_DESCRIPTOR_SHA256);
  const prepared = await prepareCandidateBatch({ extractionArtifactId: descriptor.source.extractionArtifactId, repository, storage });
  const newTask = async (leaseMs = 300000) => {
    const run = await operations.createRun(ingest, { operation: 'normalize', idempotencyKey: randomUUID() });
    await operations.enqueue(ingest, { runId: run.id, operation: 'normalize', idempotencyKey: prepared.batchKey,
      payload: { batchKey: prepared.batchKey, identity: prepared.identity } });
    return operations.claimTask(ingest, { runId: run.id, workerId: 'manufacturer-verifier', leaseMs });
  };
  const counts = () => scalar(db, "SELECT jsonb_build_object('batches',(SELECT count(*) FROM silver.candidate_batches),'candidates',(SELECT count(*) FROM silver.candidates),'reviews',(SELECT count(*) FROM catalogo_ops.silver_reviews),'fields',(SELECT count(*) FROM catalogo_ops.silver_review_fields),'observations',(SELECT count(*) FROM silver.observations),'vehicles',(SELECT count(*) FROM silver.vehicles),'evidence',(SELECT count(*) FROM bronze.evidence),'contexts',(SELECT count(*) FROM silver.contexts))");
  await check('staging rollback: failure on second candidate leaves neither row nor batch', async () => {
    const previous = await counts();
    await db.query("CREATE FUNCTION catalogo_ops.test_manufacturer_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.ordinal=1 AND NEW.locator ? 'blockId' THEN RAISE EXCEPTION 'SYNTHETIC_SECOND_ROW_FAILURE'; END IF; RETURN NEW; END $$; CREATE TRIGGER test_manufacturer_failure BEFORE INSERT ON silver.candidates FOR EACH ROW EXECUTE FUNCTION catalogo_ops.test_manufacturer_fail()");
    await assert.rejects(repository.persistBatch({ lease: await newTask(), ...prepared }), /SYNTHETIC_SECOND_ROW_FAILURE/);
    assert.deepEqual(await counts(), previous);
    await db.query('DROP TRIGGER test_manufacturer_failure ON silver.candidates; DROP FUNCTION catalogo_ops.test_manufacturer_fail()');
  });
  let staged, rows;
  await check('offline Storage: two concurrent tasks commit one batch; crash replay reuses exact IDs', async () => {
    const results = await Promise.all([newTask(), newTask()].map(async (pending) => repository.persistBatch({ lease: await pending, ...prepared })));
    assert.equal(results[0].batchId, results[1].batchId); assert.equal(results.filter((r) => r.reused).length, 1); staged = results[0];
    rows = (await db.query('SELECT * FROM silver.candidates WHERE batch_id=$1 ORDER BY ordinal', [staged.batchId])).rows;
    assert.deepEqual(rows.map((r) => Object.keys(r.payload.fields).length), [60, 59]);
    const replay = await repository.persistBatch({ lease: await newTask(), ...prepared }); assert.equal(replay.reused, true); assert.equal(replay.batchId, staged.batchId);
    const shown = await runtime.candidateShow({ candidateId: rows[0].id }); assert.deepEqual(shown.policyVersions, [MANUFACTURER_POLICY_VERSION]);
    assert.equal(shown.promotableFieldCount, 22); assert.equal(shown.pendingFields.length, 60);
  });
  await check('staging direct SQL: tampering canonical bytes, output/fields/identity and source cannot write', async () => {
    const previous = await counts();
    for (const mutate of [(v) => { v.output.candidates[0].fields.thermalPower.value = '999'; },
      (v) => { v.output.candidates[0].fields.thermalPower.context.unit = 'kW'; }, (v) => { v.output.candidates[0].fields.extra = {}; },
      (v) => { v.identity.adapterDescriptor.contract.source.sourceKey = 'forged'; }, (v) => { v.identity.layoutDescriptorSha256 = '0'.repeat(64); },
      (v) => { v.identity.extractionArtifactId = randomUUID(); }, (v) => { v.output.pages[0].items.pop(); }]) {
      const changed = structuredClone({ identity: prepared.identity, output: prepared.output }); mutate(changed);
      await assert.rejects(repository.persistBatch({ lease: await newTask(), ...changed })); assert.deepEqual(await counts(), previous);
    }
    const lease = await newTask(); const connection = await ingest.connect();
    try { await connection.query('BEGIN'); await connection.query("SET LOCAL statement_timeout='60s'");
      await assert.rejects(connection.query('SELECT catalogo_ops.persist_candidate_batch($1,$2,$3,$4,$5,$6)', [lease.task.id, lease.attempt.id, lease.token,
        JSON.stringify(prepared.identity, null, 2), canonicalJson(prepared.output), JSON.stringify(prepared.output.candidates.map(canonicalJson))]));
    } finally { await connection.query('ROLLBACK'); connection.release(); }
    assert.deepEqual(await counts(), previous);
  });
  await check('lease expires while waiting for batch lock; cancellation and timeout roll back', async () => {
    const prior = await counts();
    // Use a dedicated connection to the disposable database, never the principal.
    const url = new URL(LOCAL_DATABASE_URL); url.pathname = `/${name}`;
    const lock = new pg.Client({ connectionString: url.href }); await lock.connect();
    try {
      await lock.query('BEGIN'); await lock.query('SELECT pg_advisory_xact_lock(hashtextextended($1,743923))', [prepared.batchKey]);
      const lease = await newTask(1000), waiting = repository.persistBatch({ lease, ...prepared });
      const rejected = assert.rejects(waiting, /LEASE|lease/u);
      await new Promise((resolve) => setTimeout(resolve, 1200)); await lock.query('COMMIT'); await rejected;
      const cancelled = await newTask(); await db.query("UPDATE catalogo_ops.runs SET status='cancelled' WHERE id=$1", [cancelled.task.run_id]);
      await assert.rejects(repository.persistBatch({ lease: cancelled, ...prepared }));
      await lock.query('BEGIN'); await lock.query('SELECT pg_advisory_xact_lock(hashtextextended($1,743923))', [prepared.batchKey]);
      const timed = await newTask(), connection = await ingest.connect();
      try {
        await connection.query('BEGIN'); await connection.query("SET LOCAL statement_timeout='50ms'");
        await assert.rejects(connection.query('SELECT catalogo_ops.persist_candidate_batch($1,$2,$3,$4,$5,$6)', [timed.task.id, timed.attempt.id, timed.token,
          canonicalJson(prepared.identity), canonicalJson(prepared.output), JSON.stringify(prepared.output.candidates.map(canonicalJson))]), /statement timeout/);
      } finally { await connection.query('ROLLBACK'); connection.release(); await lock.query('COMMIT'); }
    } finally { await lock.query('ROLLBACK'); await lock.end(); }
    assert.deepEqual(await counts(), prior);
  });
  const proposals = rows.map((row) => deferred(row));
  await check('real defer proposals: read-only check, explicit apply, idempotency and stale-head rejection', async () => {
    for (const proposal of proposals) {
      const prior = await counts(); const ready = await prepareSilverReview({ ...host, proposal }); assert.equal(ready.pendingEvidence.length, 0); assert.deepEqual(await counts(), prior);
      const result = await applySilverReview({ ...host, proposal }); assert.deepEqual(result.observationIds, []);
      assert.deepEqual(await applySilverReview({ ...host, proposal }), { ...result, reused: true });
      await assert.rejects(reviews.applyReview({ proposal: { ...proposal, reason: 'changed' } }), /SILVER_REVIEW_CONFLICT/);
      await assert.rejects(reviews.applyReview({ proposal: { ...proposal, reviewKey: randomUUID() } }), /SILVER_PROPOSAL_STALE/);
    }
    assert.equal(await scalar(db, 'SELECT count(*)::int FROM silver.vehicles'), 0); assert.equal(await scalar(db, 'SELECT count(*)::int FROM silver.observations'), 0);
  });
  const evidence = [], identities = [];
  for (let index = 0; index < 2; index++) {
    const c = rows[index].payload, attrs = { brandName: c.fields.brandLabel.value, familyName: c.fields.modelLabel.value,
      versionName: c.fields.versionLabel.value, modelYear: 2014, manufactureYear: null, powertrain: null,
      engineName: c.fields.engineLabel.value, transmission: c.fields.transmissionLabel.value, market: 'BR' };
    const text = `SYNTHETIC TEST ONLY; Ano-modelo: 2014; Mercado: BR; Modelo: ${attrs.brandName} ${attrs.familyName} ${attrs.versionName}; Motor: ${attrs.engineName}; Transmissão: ${attrs.transmission}; thermalPower: 180.1 cv; engineSpeedRpm: 3800; protocolLabel: ABNT NBR 5484 – ISO 1585`;
    const bytes = Buffer.from(text), sourceId = randomUUID(), artifactId = randomUUID(), proofId = randomUUID();
    await db.query("INSERT INTO bronze.sources(id,source_key,kind,name,terms,retention_allowed) VALUES($1,$2,'local','SYNTHETIC manufacturer verifier','Synthetic technical fixture only',true)", [sourceId, randomUUID()]);
    const artifact = { ...prepared.original, id: artifactId, source_id: sourceId, run_id: null, edition: null, sha256: candidateHash(bytes),
      byte_length: bytes.length, media_type: 'text/plain', storage_path: `synthetic/${artifactId}.txt`, usage_terms: 'Synthetic technical fixture only' };
    await db.query('INSERT INTO bronze.artifacts SELECT (jsonb_populate_record(NULL::bronze.artifacts,$1::jsonb)).*', [JSON.stringify(artifact)]); memory.set(artifact.storage_path, bytes);
    await db.query("INSERT INTO bronze.evidence(id,artifact_id,locator_kind,locator,excerpt) VALUES($1,$2,'excerpt',$3,$4)", [proofId, artifactId, JSON.stringify({ startByte: 0, endByte: bytes.length }), text]);
    evidence.push(proofId); identities.push({ vehicleId: randomUUID(), familyId: randomUUID(), attributes: attrs,
      evidence: { ...suggestedManufacturerIdentityEvidence(prepared, c), modelYear: [proofId], market: [proofId] }, reason: 'SYNTHETIC explicit identity, never principal' });
  }
  const proposalFor = async (index, keys) => {
    const row = rows[index], candidate = await reviews.getCandidate(row.id), identity = identities[index];
    const actual = await reviews.getIdentitySnapshot(identity);
    return { ...deferred(row), action: 'approve_fields', expectedPreviousReviewId: candidate.latestReview.id,
      identity: { ...identity, expectedVehicle: actual.vehicle, expectedFamily: actual.family }, fields: keys.map((key) => ({ sourceFieldKey: key,
        decision: 'approve', reason: 'SYNTHETIC numerical path on preserved bytes', state: 'confirmed', value: row.payload.fields[key].value,
        context: structuredClone(row.payload.fields[key].context), contextEvidence: suggestedContextEvidence(prepared, row.payload, MANUFACTURER_POLICY_VERSION)[key], comparedObservationIds: [] })) };
  };
  await check('promotion negatives host + direct SQL: wrong variant/unit/value/context/identity/torque and policy injection', async () => {
    const base = await proposalFor(0, ['thermalPower']), ready = await prepareSilverReview({ ...host, proposal: base });
    // Materialize trusted references only inside this disposable database.
    const connection = await reviewer.connect();
    await connection.query('BEGIN');
    try { for (const e of ready.pendingEvidence) await connection.query("INSERT INTO bronze.evidence(id,artifact_id,locator_kind,locator) VALUES($1,$2,'json_path',$3) ON CONFLICT DO NOTHING", [e.id, e.artifactId, e.locator]); await connection.query('COMMIT'); }
    catch (error) { await connection.query('ROLLBACK'); throw error; }
    finally { connection.release(); }
    const prior = await counts();
    const mutations = [(p) => { p.fields[0].value = '999'; }, (p) => { p.fields[0].value = '0'; }, (p) => { p.fields[0].value = '-1'; },
      (p) => { p.fields[0].value = '1e2'; }, (p) => { p.fields[0].context.unit = 'kW'; }, (p) => { p.fields[0].context.unit = 'Nm'; },
      (p) => { p.fields[0].context.unit = 'kWh'; }, (p) => { p.fields[0].context.fuel = 'diesel'; }, (p) => { p.fields[0].context.cycle = 'ABNT NBR 5484'; },
      (p) => { p.fields[0].context.qualifiers.protocolLabel = 'other'; }, (p) => { p.fields[0].promotion = 'numeric'; },
      (p) => { p.fields[0].sourceFieldKey = 'thermalTorque'; }, (p) => { p.fields[0].sourceFieldKey = 'thermalTorqueAt'; },
      (p) => { p.fields[0].sourceFieldKey = 'thermalTorqueMt'; }, (p) => { p.identity.attributes.modelYear = 2013; p.identity.evidence.modelYear = p.identity.evidence.brandName; },
      (p) => { p.identity.attributes.market = 'São José dos Campos'; p.identity.evidence.market = p.identity.evidence.brandName; },
      (p) => { p.action = 'resolve_conflict'; p.fields[0].decision = 'resolve_conflict'; }];
    for (const mutate of mutations) {
      const proposal = structuredClone(base); proposal.reviewKey = randomUUID(); mutate(proposal);
      await assert.rejects(prepareSilverReview({ ...host, proposal }));
      await assert.rejects(reviews.applyReview({ proposal, pendingEvidence: ready.pendingEvidence }));
      assert.deepEqual(await counts(), prior);
    }
    const source = await scalar(db, 'SELECT to_jsonb(s) FROM bronze.sources s WHERE id=$1', [prepared.source.id]);
    await db.query('UPDATE bronze.sources SET retention_allowed=false WHERE id=$1', [source.id]);
    await assert.rejects(reviews.applyReview({ proposal: base, pendingEvidence: ready.pendingEvidence }));
    await db.query('UPDATE bronze.sources SET retention_allowed=true WHERE id=$1', [source.id]);
    await db.query("UPDATE bronze.sources SET terms='changed terms' WHERE id=$1", [source.id]);
    await assert.rejects(reviews.applyReview({ proposal: base, pendingEvidence: ready.pendingEvidence }));
    await db.query('UPDATE bronze.sources SET terms=$2 WHERE id=$1', [source.id, source.terms]);
    assert.deepEqual(await counts(), prior);
  });
  await check('promotion rollback: failure after first observation reverses identities, evidence, contexts and reviews', async () => {
    const proposal = await proposalFor(0, ['thermalPower', 'wheelbase']), prior = await counts();
    await db.query("CREATE FUNCTION catalogo_ops.test_manufacturer_observation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.field='wheelbase' THEN RAISE EXCEPTION 'SYNTHETIC_OBSERVATION_FAILURE'; END IF; RETURN NEW; END $$; CREATE TRIGGER test_manufacturer_observation BEFORE INSERT ON silver.observations FOR EACH ROW EXECUTE FUNCTION catalogo_ops.test_manufacturer_observation()");
    await assert.rejects(applySilverReview({ ...host, proposal }), /SYNTHETIC_OBSERVATION_FAILURE/); assert.deepEqual(await counts(), prior);
    await db.query('DROP TRIGGER test_manufacturer_observation ON silver.observations; DROP FUNCTION catalogo_ops.test_manufacturer_observation()');
  });
  let promoted = [];
  await check('synthetic only: all 45 numeric fields promote with exact contexts and reviewer actor', async () => {
    for (let index = 0; index < 2; index++) {
      const keys = Object.entries(rows[index].payload.fields).filter(([, f]) => f.promotion === 'numeric').map(([key]) => key);
      const proposal = await proposalFor(index, keys), result = await applySilverReview({ ...host, proposal });
      assert.equal(result.observationIds.length, index === 0 ? 22 : 23); promoted.push({ proposal, result });
      assert.deepEqual(await applySilverReview({ ...host, proposal }), { ...result, reused: true });
    }
    assert.equal(await scalar(db, 'SELECT count(*)::int FROM silver.observations'), 45);
    assert.equal(await scalar(db, "SELECT count(*)::int FROM silver.contexts WHERE qualifiers ? '_candidateId' AND qualifiers ? '_sourceFieldKey'"), 45);
    assert.equal(await scalar(db, "SELECT count(*)::int FROM catalogo_ops.silver_reviews WHERE policy_version=$1 AND subject_id IS NOT NULL AND actor='catalogo_reviewer_local'", [MANUFACTURER_POLICY_VERSION]), 2);
    const actual = (await db.query('SELECT f.source_field_key,o.normalized_value,c.unit,c.fuel,c.cycle,c.qualifiers FROM catalogo_ops.silver_review_fields f JOIN silver.observations o ON o.id=f.observation_id JOIN silver.contexts c ON c.id=o.context_id')).rows;
    assert.equal(actual.filter((r) => r.unit === 'cv').length, 2); assert.equal(actual.filter((r) => r.unit === 'kgfm').length, 1);
    assert(actual.every((r) => r.fuel === null && r.cycle === null)); assert.equal(await scalar(db, 'SELECT count(*)::int FROM gold.revisions'), 0);
  });
  await check('duplicate approval, concurrent replays, explicit correction and exact predecessor context', async () => {
    const duplicate = await proposalFor(0, ['thermalPower']); await assert.rejects(prepareSilverReview({ ...host, proposal: duplicate }), /SILVER_DUPLICATE_APPROVAL/);
    await assert.rejects(reviews.applyReview({ proposal: duplicate }));
    const field = promoted[0].proposal.fields.find((f) => f.sourceFieldKey === 'thermalPower');
    const old = await scalar(db, 'SELECT observation_id FROM catalogo_ops.silver_review_fields WHERE review_id=$1 AND source_field_key=$2', [promoted[0].result.reviewId, 'thermalPower']);
    const correction = await proposalFor(0, ['thermalPower']); correction.action = 'correct_fields'; Object.assign(correction.fields[0], { ...field, decision: 'correct',
      reason: 'SYNTHETIC technical correction', value: '180.1', supersedesId: old, valueEvidenceIds: [evidence[0]], comparedObservationIds: [old] });
    const results = await Promise.all([applySilverReview({ ...host, proposal: correction }), applySilverReview({ ...host, proposal: correction })]);
    assert.equal(results[0].reviewId, results[1].reviewId); assert.equal(results.filter((r) => r.reused).length, 1);
    const next = await scalar(db, 'SELECT to_jsonb(o) FROM silver.observations o WHERE id=$1', [results[0].observationIds[0]]);
    assert.equal(next.supersedes_id, old); assert.equal(next.normalized_value, '180.1');
    assert.equal(next.context_id, await scalar(db, 'SELECT context_id FROM silver.observations WHERE id=$1', [old]));
  });
  await check('effective roles: staging private, direct DML denied, helper execute denied and RLS survives temporary grants', async () => {
    for (const role of ['anon', 'authenticated', 'service_role', 'catalogo_api', 'catalogo_publisher']) for (const table of ['silver.candidates', 'silver.candidate_batches', 'catalogo_ops.silver_reviews', 'catalogo_ops.silver_review_fields'])
      assert.equal(await scalar(db, "SELECT has_table_privilege($1,$2,'SELECT')", [role, table]), false);
    await assert.rejects(ingest.query("SELECT catalogo_ops.apply_silver_review('{}')"));
    await assert.rejects(reviewer.query('INSERT INTO silver.observations DEFAULT VALUES'));
    await assert.rejects(reviewer.query("UPDATE silver.vehicles SET model_year=2000 WHERE resolution_state='resolved'"));
    const roleConnection = await reviewer.connect();
    try { await roleConnection.query('RESET ROLE'); assert.equal(await scalar(roleConnection, 'SELECT current_user'), 'catalogo_reviewer');
      assert.equal(await scalar(roleConnection, 'SELECT session_user'), 'catalogo_reviewer_local');
      await assert.rejects(roleConnection.query('INSERT INTO silver.observations DEFAULT VALUES')); await roleConnection.query('SET ROLE catalogo_reviewer'); }
    finally { roleConnection.release(); }
    await db.query('BEGIN'); try {
      await db.query('GRANT USAGE ON SCHEMA silver TO anon; GRANT SELECT ON silver.candidates TO anon; SET LOCAL ROLE anon');
      assert.equal(await scalar(db, 'SELECT count(*)::int FROM silver.candidates'), 0);
    } finally { await db.query('ROLLBACK'); }
  });
  assert.deepEqual(await snapshot(), before);
  assert.deepEqual(await Promise.all(names.map(async (n) => candidateHash(await readFile(new URL(n, dir))))), migrationHashes);
  await mkdir(new URL('../../.catalogo-local/manufacturer-silver/', import.meta.url), { recursive: true });
  await writeFile(new URL('../../.catalogo-local/manufacturer-silver/disposable-defer-proposals.json', import.meta.url), `${JSON.stringify(proposals, null, 2)}\n`);
} finally {
  for (const connection of connections.reverse()) await connection.end();
  for (const database of databases.reverse()) { assert.match(database, /^catalogo_manufacturer_(empty|upgrade)_[a-f0-9]{12}$/u); await admin.query(`DROP DATABASE ${database} WITH (FORCE)`); }
  if (before) assert.deepEqual(await snapshot(), before);
  await admin.end();
}
const report = { passed: true, verifiedAt: new Date().toISOString(), checks, migrationHashes, baseline: before,
  principalPreserved: true, disposableDatabasesRemoved: true, realCandidateCount: 2, fields: [60, 59],
  syntheticNumericFieldsPromoted: 45, syntheticCorrections: 1, realObservationsCreated: 0, paidCalls: 0, downloads: 0, parserCalls: 0 };
await mkdir(new URL('../../.catalogo-local/manufacturer-silver/', import.meta.url), { recursive: true });
await writeFile(new URL('../../.catalogo-local/manufacturer-silver/verification.json', import.meta.url), `${JSON.stringify(report, null, 2)}\n`);
process.stdout.write(`${JSON.stringify(report)}\n`);
