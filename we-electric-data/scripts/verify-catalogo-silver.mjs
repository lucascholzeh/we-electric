// Disposable host/SQL proof. Only the two preserved real objects are read from
// Storage. Synthetic promotion bytes stay in memory; no download/parser/build.
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import pg from 'pg';
import { parse } from 'dotenv';
import { LOCAL_DATABASE_URL, LOCAL_SUPABASE_URL } from '../src/localSafety.js';
import { loadLocalRoleOptions } from '../src/catalogo/localRoles.js';
import { PrivateLocalStorage } from '../src/catalogo/privateStorage.js';
import { CandidateRepository } from '../src/catalogo/candidateRepository.js';
import { SilverReviewRepository } from '../src/catalogo/silverReviewRepository.js';
import { createCatalogRuntime } from '../src/catalogo/runtime.js';
import { createCandidateRuntime } from '../src/catalogo/candidates/runtime.js';
import { canonicalJson, candidateHash } from '../src/catalogo/candidates/contract.js';
import { prepareCandidateBatch, persistCandidateBatch } from '../src/catalogo/candidates/persist.js';
import { prepareSilverReview, applySilverReview, suggestedContextEvidence } from '../src/catalogo/candidates/review.js';
import { createRun, enqueue, claimTask, finishTask } from '../src/catalogo/operations.js';
import { silverFixture } from './fixtures/silver.mjs';

const suffix = randomBytes(6).toString('hex');
const database = `catalogo_silver_host_${suffix}`;
const extractionId = '0e1a609c-6443-420a-9e67-f9845a3c4247';
const admin = new pg.Client({ connectionString: LOCAL_DATABASE_URL, connectionTimeoutMillis: 5000 });
const pools = [], checks = [];
let db, created = false, principalBefore, roleBefore, migrationHashes;
const scalar = async (sql, values = [], client = db) => Object.values((await client.query(sql, values)).rows[0])[0];
const check = async (name, callback) => { await callback(); checks.push(name); process.stdout.write(`PASS ${name}\n`); };
const roleSnapshot = async () => (await admin.query(`SELECT rolname,rolsuper,rolinherit,rolcreaterole,rolcreatedb,rolcanlogin,rolbypassrls,rolconfig
  FROM pg_roles WHERE rolname LIKE 'catalogo_%' ORDER BY rolname`)).rows;
const principalSnapshot = async () => ({
  migrations: (await admin.query('SELECT version FROM supabase_migrations.schema_migrations ORDER BY version')).rows,
  artifacts: await scalar('SELECT count(*)::int FROM bronze.artifacts', [], admin),
  observations: await scalar('SELECT count(*)::int FROM silver.observations', [], admin),
  storage: await scalar("SELECT count(*)::int FROM storage.objects WHERE bucket_id='catalogo-artifacts'", [], admin),
});
async function writeCounts() {
  const result = {};
  for (const table of ['bronze.evidence', 'silver.candidate_batches', 'silver.candidates', 'catalogo_ops.silver_reviews',
    'catalogo_ops.silver_review_fields', 'silver.subjects', 'silver.families', 'silver.vehicles', 'silver.contexts', 'silver.observations', 'gold.revisions']) {
    result[table] = await scalar(`SELECT count(*)::int FROM ${table}`);
  }
  return result;
}
async function insertRecord(table, row) {
  assert(['bronze.sources', 'bronze.artifacts', 'bronze.evidence', 'catalogo_ops.runs'].includes(table));
  await db.query(`INSERT INTO ${table} SELECT (jsonb_populate_record(NULL::${table},$1::jsonb)).*`, [JSON.stringify(row)]);
}
async function addArtifact(row) {
  return (await db.query(`INSERT INTO bronze.artifacts(id,source_id,kind,parent_id,sha256,storage_bucket,storage_path,media_type,byte_length,usage_terms,provenance_status,edition)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`, [row.id, row.source_id, row.kind, row.parent_id,
    row.sha256, row.storage_bucket, row.storage_path, row.media_type, row.byte_length, row.usage_terms, row.provenance_status, row.edition])).rows[0];
}
async function leaseFor(pool, prepared, operation = 'normalize') {
  const run = await createRun(pool, { operation, idempotencyKey: randomUUID() });
  await enqueue(pool, { runId: run.id, operation, idempotencyKey: prepared.batchKey, payload: { identity: prepared.identity, batchKey: prepared.batchKey } });
  return claimTask(pool, { runId: run.id, workerId: 'silver-proof', leaseMs: 300000 });
}
const finish = (pool, lease) => finishTask(pool, { taskId: lease.task.id, attemptId: lease.attempt.id, token: lease.token, requiredRunOperation: 'normalize' });
const defer = (candidate, reviewKey) => ({ reviewKey, candidateId: candidate.id, candidateSha256: candidate.candidate_sha256,
  policyVersion: 'inmetro-liquid-2013-v1', expectedPreviousReviewId: null, action: 'defer', reason: 'Insufficient documentary identity', identity: null, fields: [] });

try {
  await admin.connect();
  principalBefore = await principalSnapshot(); roleBefore = await roleSnapshot();
  assert.equal(principalBefore.migrations.length, 4, 'Principal must still have exactly four migrations');
  const migrationDir = new URL('../supabase/migrations/', import.meta.url);
  const names = (await readdir(migrationDir)).filter((name) => /^\d{14}_[a-z0-9_]+\.sql$/.test(name)).sort();
  assert.equal(names.length, 5);
  migrationHashes = await Promise.all(names.map(async (name) => candidateHash(await readFile(new URL(name, migrationDir)))));
  const { rows: [lineage] } = await admin.query(`SELECT to_jsonb(e) AS extraction,to_jsonb(o) AS original,to_jsonb(s) AS source
    FROM bronze.artifacts e JOIN bronze.artifacts o ON o.id=e.parent_id JOIN bronze.sources s ON s.id=o.source_id WHERE e.id=$1`, [extractionId]);
  assert(lineage, 'Preserved PDF2013 extraction is required');
  const settings = parse(await readFile(new URL('../.env.catalogo.local', import.meta.url), 'utf8'));
  const storage = new PrivateLocalStorage({ url: LOCAL_SUPABASE_URL, key: settings.SUPABASE_SERVICE_ROLE_KEY });
  await storage.assertPrivateLocal();
  await admin.query(`CREATE DATABASE ${database}`); created = true;
  const dbUrl = new URL(LOCAL_DATABASE_URL); dbUrl.pathname = `/${database}`;
  db = new pg.Client({ connectionString: dbUrl.href }); await db.connect();
  await db.query(`CREATE SCHEMA storage;
    CREATE TABLE storage.buckets(id text PRIMARY KEY,name text NOT NULL,public boolean,file_size_limit bigint);
    CREATE TABLE storage.objects(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),bucket_id text REFERENCES storage.buckets,name text);
    ALTER TABLE storage.buckets ENABLE ROW LEVEL SECURITY; ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;`);
  for (const name of names) {
    let sql = await readFile(new URL(name, migrationDir), 'utf8');
    // Existing nonadmin role credentials are reused unchanged. As in the
    // extraction verifier, omit only the foundation's global role creation.
    if (name.endsWith('_catalogo_foundation.sql')) {
      assert(sql.includes("RAISE EXCEPTION 'Reserved catalogue role already exists:"));
      sql = sql.replace(/DO \$\$[\s\S]*?END \$\$;/, '-- Reuse installed cluster roles unchanged.');
    }
    await db.query('BEGIN');
    try { await db.query(sql); await db.query('COMMIT'); }
    catch (error) { await db.query('ROLLBACK'); throw error; }
  }
  for (const kind of ['ingest', 'reviewer']) {
    const options = await loadLocalRoleOptions(kind);
    const target = new URL(options.connectionString); target.pathname = `/${database}`;
    const pool = new pg.Pool({ ...options, connectionString: target.href, max: 4, connectionTimeoutMillis: 5000 });
    pools.push(pool);
    assert.equal(await scalar('SELECT current_user', [], pool), `catalogo_${kind}`);
    assert.equal(await scalar('SELECT session_user', [], pool), `catalogo_${kind}_local`);
  }
  const [ingest, reviewer] = pools;
  const runIds = [...new Set([lineage.original.run_id, lineage.extraction.run_id].filter(Boolean))];
  for (const row of (await admin.query('SELECT to_jsonb(r) AS record FROM catalogo_ops.runs r WHERE id=ANY($1::uuid[])', [runIds])).rows) {
    await insertRecord('catalogo_ops.runs', row.record);
  }
  await insertRecord('bronze.sources', lineage.source);
  await insertRecord('bronze.artifacts', lineage.original);
  await insertRecord('bronze.artifacts', lineage.extraction);
  const repository = new CandidateRepository(ingest), reviews = new SilverReviewRepository(reviewer);
  const runtime = createCatalogRuntime({ pool: ingest, inventory: [], storage, candidateRepository: repository });
  const reviewRuntime = createCandidateRuntime({ pool: reviewer, storage, silverReviewRepository: reviews });
  const host = { repository, storage }, reviewHost = { repository: reviews, storage };
  let prepared, staged, selected;
  await check('real Storage: 448 durable candidates, completed normalize and full canonical reconstruction', async () => {
    prepared = await prepareCandidateBatch({ extractionArtifactId: extractionId, ...host });
    assert.equal(prepared.output.candidates.length, 448);
    const queued = await runtime.enqueueCandidates({ extractionArtifactId: extractionId, runKey: `real-${suffix}` });
    staged = (await runtime.candidatesAll({ runId: queued.runId })).results[0];
    assert.equal(staged.status, 'succeeded'); assert(staged.batchId);
    const batch = await scalar('SELECT to_jsonb(b) FROM silver.candidate_batches b WHERE id=$1', [staged.batchId]);
    const candidates = (await db.query('SELECT * FROM silver.candidates WHERE batch_id=$1 ORDER BY ordinal', [staged.batchId])).rows;
    assert.equal(candidates.length, 448);
    assert.equal(canonicalJson({ ...batch.report, candidates: candidates.map((c) => c.payload) }), canonicalJson(prepared.output));
    assert.equal(candidateHash(canonicalJson(prepared.output)), batch.output_sha256);
    const status = await runtime.status({ runId: queued.runId });
    assert.equal(status.semantic.candidateCount, 448); assert.equal(status.semantic.states.pending_review, 448);
    assert.equal(await scalar('SELECT count(*)::int FROM silver.observations'), 0);
    selected = candidates.filter((c) => /uno/i.test(c.payload.fields.modelLabel.text));
    assert(selected.some((c) => /2\s*p/i.test(c.payload.fields.versionLabel.text)));
    assert(selected.some((c) => /4\s*p/i.test(c.payload.fields.versionLabel.text)));
    selected = [selected.find((c) => /2\s*p/i.test(c.payload.fields.versionLabel.text)),
      selected.find((c) => /4\s*p/i.test(c.payload.fields.versionLabel.text)), candidates.find((c) => !selected.includes(c))];
    assert.equal(new Set(selected.map((c) => c.id)).size, 3);
  });
  await check('new run reuses batch and reports all 448 semantic pending candidates', async () => {
    const queued = await runtime.enqueueCandidates({ extractionArtifactId: extractionId, runKey: `reuse-${suffix}` });
    const result = (await runtime.candidatesAll({ runId: queued.runId })).results[0];
    assert.equal(result.batchId, staged.batchId); assert.equal(result.reused, true); assert.equal(result.status, 'succeeded');
    assert.equal((await runtime.status({ runId: queued.runId })).semantic.states.pending_review, 448);
    let cursor = -1, ids = [];
    do { const page = await runtime.candidatesList({ batchId: staged.batchId, afterOrdinal: cursor, limit: 100 });
      assert(page.candidates.every((c) => c.state === 'pending_review' && c.pendingFields.length));
      ids.push(...page.candidates.map((c) => c.id)); cursor = page.nextAfterOrdinal;
    } while (cursor !== null);
    assert.equal(new Set(ids).size, 448); assert.equal(ids.length, 448);
  });
  await check('four concurrent workers reuse one batch and finish with pool max four', async () => {
    const leases = await Promise.all(Array.from({ length: 4 }, () => leaseFor(ingest, prepared)));
    const results = await Promise.all(leases.map((lease) => persistCandidateBatch({ lease, payload: lease.task.payload, ...host })));
    assert(results.every((result) => result.batchId === staged.batchId && result.reused));
    assert.equal(await scalar('SELECT count(*)::int FROM silver.candidate_batches'), 1);
    assert.equal(await scalar('SELECT count(*)::int FROM silver.candidates'), 448);
    const completions = await Promise.all(leases.map((lease) => finish(ingest, lease)));
    assert(completions.every((result) => result.status === 'succeeded'));
    assert.equal(ingest.options.max, 4); assert.equal(ingest.waitingCount, 0);
  });
  await check('three real candidates: inspection and check read only; defer creates no canonical identity', async () => {
    for (const candidate of selected) {
      const shown = await runtime.candidateShow({ candidateId: candidate.id }); assert.equal(shown.state, 'pending_review');
      const proposal = defer(candidate, `defer-${candidate.id}`);
      const before = await writeCounts();
      await reviewRuntime.reviewCheck({ proposal });
      assert.deepEqual(await writeCounts(), before);
      const applied = await applySilverReview({ ...reviewHost, proposal });
      assert.deepEqual(await applySilverReview({ ...reviewHost, proposal }), { ...applied, reused: true });
      assert.equal((await runtime.candidateShow({ candidateId: candidate.id })).state, 'deferred');
    }
    assert.equal(await scalar('SELECT count(*)::int FROM silver.vehicles'), 0);
    assert.equal(await scalar('SELECT count(*)::int FROM silver.observations'), 0);
  });
  await check('concurrent proposals reject stale head and same review key rejects changed request', async () => {
    const candidate = selected[0];
    const { latestReview } = await repository.getCandidate(candidate.id);
    const proposals = [0, 1].map((n) => ({ ...defer(candidate, `concurrent-${suffix}-${n}`), expectedPreviousReviewId: latestReview.id }));
    const results = await Promise.allSettled(proposals.map((proposal) => reviewRuntime.reviewApply({ proposal })));
    assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
    const failed = results.find((result) => result.status === 'rejected').reason;
    assert(['SILVER_STALE_PROPOSAL', 'SILVER_PROPOSAL_STALE'].includes(failed.code ?? failed.message)
      || failed.message === 'SILVER_PROPOSAL_STALE');
    const winner = proposals[results.findIndex((result) => result.status === 'fulfilled')];
    const before = await writeCounts();
    await assert.rejects(reviewRuntime.reviewApply({ proposal: { ...winner, reason: 'Changed request under committed key' } }), { code: 'SILVER_REVIEW_CONFLICT' });
    assert.deepEqual(await writeCounts(), before);
  });
  // Synthetic and fenced transaction checks are appended below; no real row is promoted.
  await check('normalize mismatch/cancellation/expired lease roll back staging and completion', async () => {
    const cases = ['mismatch', 'cancelled', 'expired'];
    for (const mode of cases) {
      const lease = await leaseFor(ingest, prepared, mode === 'mismatch' ? 'extract' : 'normalize');
      if (mode === 'cancelled') await db.query("UPDATE catalogo_ops.runs SET status='cancelled' WHERE id=$1", [lease.task.run_id]);
      if (mode === 'expired') await db.query("UPDATE catalogo_ops.tasks SET leased_until=clock_timestamp()-interval '1 second' WHERE id=$1", [lease.task.id]);
      await assert.rejects(persistCandidateBatch({ lease, payload: lease.task.payload, ...host }));
      await assert.rejects(finish(ingest, lease));
      assert.equal(await scalar('SELECT status FROM catalogo_ops.attempts WHERE id=$1', [lease.attempt.id]), 'running');
      assert.equal(await scalar('SELECT count(*)::int FROM silver.candidate_batches'), 1);
    }
  });
  await check('synthetic promotion through host and SQL is atomic, idempotent and evidence linked', async () => {
    const f = await silverFixture();
    await db.query("INSERT INTO bronze.sources(id,source_key,kind,name,terms,retention_allowed) VALUES($1,$2,'local','Synthetic only',$3,true)", [f.source.id, f.source.source_key, f.source.terms]);
    await addArtifact(f.original); await addArtifact(f.extraction);
    const syntheticStorage = { get: async ({ path }) => { assert(f.objects.has(path)); return Buffer.from(f.objects.get(path)); } };
    const synthetic = { repository, storage: syntheticStorage, descriptor: f.descriptor, extractorDescriptor: f.extractorDescriptor };
    const ready = await prepareCandidateBatch({ extractionArtifactId: f.extraction.id, ...synthetic });
    const lease = await leaseFor(ingest, ready);
    const persisted = await persistCandidateBatch({ ...synthetic, lease, payload: lease.task.payload }); await finish(ingest, lease);
    const candidate = (await db.query('SELECT * FROM silver.candidates WHERE batch_id=$1', [persisted.batchId])).rows[0];
    const text = 'SYNTHETIC Fixture Distinct Version Engine 1.0 Manual 5 BR 2014 technical-cycle controlled-mode reference-fuel';
    const bytes = Buffer.from(text), proofId = randomUUID();
    const complement = await addArtifact({ ...f.original, id: randomUUID(), storage_path: `fixtures/${randomUUID()}.txt`, media_type: 'text/plain', sha256: candidateHash(bytes), byte_length: bytes.length });
    f.objects.set(complement.storage_path, bytes);
    await db.query("INSERT INTO bronze.evidence(id,artifact_id,locator_kind,locator,excerpt) VALUES($1,$2,'excerpt',$3,$4)", [proofId, complement.id, JSON.stringify({ startByte: 0, endByte: bytes.length }), text]);
    const attributes = { brandName: 'SYNTHETIC', familyName: 'Fixture', versionName: 'Distinct Version', modelYear: 2014,
      manufactureYear: null, powertrain: null, engineName: 'Engine 1.0', transmission: 'Manual 5', market: 'BR' };
    const proposal = { ...defer(candidate, `synthetic-${suffix}`), action: 'approve_fields', reason: 'Synthetic only, no real promotion',
      identity: { vehicleId: randomUUID(), familyId: randomUUID(), expectedVehicle: null, expectedFamily: null, attributes,
        evidence: Object.fromEntries(Object.entries(attributes).filter(([, value]) => value !== null).map(([key]) => [key, [proofId]])), reason: 'Explicit synthetic evidence' },
      fields: [{ sourceFieldKey: 'ethanolCity', decision: 'approve', reason: 'Synthetic verified decimal', state: 'confirmed', value: '10.25',
        context: { unit: 'km/l', fuel: 'ethanol', scenario: 'city', cycle: 'technical-cycle', mode: 'controlled-mode',
          qualifiers: { testProtocolLabel: 'NBR7024', referenceFuelLabel: 'reference-fuel', fuelGroup: null, applicabilityLabel: null, documentEdition: '2013' } },
        contextEvidence: { ...suggestedContextEvidence(ready, candidate.payload).ethanolCity,
          cycle: [proofId], mode: [proofId], referenceFuelLabel: [proofId] }, comparedObservationIds: [] }] };
    const review = { ...synthetic, repository: reviews };
    const before = await scalar('SELECT count(*)::int FROM bronze.evidence');
    const validated = await prepareSilverReview({ ...review, proposal }); assert(validated.pendingEvidence.length);
    assert.equal(await scalar('SELECT count(*)::int FROM bronze.evidence'), before);
    const bad = structuredClone(proposal); bad.reviewKey += '-rollback'; bad.fields[0].contextEvidence.unit = [randomUUID()];
    await assert.rejects(reviews.applyReview({ proposal: bad, pendingEvidence: validated.pendingEvidence }));
    assert.equal(await scalar('SELECT count(*)::int FROM bronze.evidence'), before);
    assert.equal(await scalar('SELECT count(*)::int FROM silver.vehicles'), 0);
    const applied = await applySilverReview({ ...review, proposal });
    const replay = await applySilverReview({ ...review, proposal });
    assert.deepEqual(replay, { ...applied, reused: true });
    assert.equal(await scalar('SELECT count(*)::int FROM silver.observations'), 1);
    assert.equal(await scalar('SELECT state FROM silver.observations'), 'confirmed');
    assert.equal(await scalar("SELECT normalized_value #>> '{}' FROM silver.observations"), '10.25');
    assert.equal(await scalar('SELECT count(*)::int FROM catalogo_ops.silver_review_fields WHERE observation_id IS NOT NULL'), 1);
    assert.equal(await scalar('SELECT actor FROM catalogo_ops.silver_reviews WHERE id=$1', [applied.reviewId]), 'catalogo_reviewer_local');
    assert.equal(await scalar('SELECT count(*)::int FROM gold.revisions'), 0);
    assert.equal(await scalar(`SELECT count(*)::int FROM silver.observations o JOIN bronze.evidence e ON e.id=o.evidence_id
      JOIN catalogo_ops.silver_review_fields f ON f.observation_id=o.id AND f.evidence_id=e.id
      JOIN catalogo_ops.silver_reviews r ON r.id=f.review_id WHERE r.id=$1 AND o.id=ANY($2::uuid[])`, [applied.reviewId, applied.observationIds]), 1);
  });
  assert.deepEqual(await principalSnapshot(), principalBefore);
  assert.deepEqual(await roleSnapshot(), roleBefore);
  assert.deepEqual(await Promise.all(names.map(async (name) => candidateHash(await readFile(new URL(name, migrationDir))))), migrationHashes);
} finally {
  await Promise.all(pools.map((pool) => pool.end()));
  if (db) await db.end();
  if (created) await admin.query(`DROP DATABASE ${database} WITH (FORCE)`);
  if (principalBefore) {
    assert.deepEqual(await principalSnapshot(), principalBefore);
    assert.deepEqual(await roleSnapshot(), roleBefore);
    assert.equal(await scalar('SELECT count(*)::int FROM pg_database WHERE datname=$1', [database], admin), 0);
  }
  await admin.end();
}
const report = { passed: true, checkedAt: new Date().toISOString(), checks, candidateCount: 448,
  realStorageReadOnly: true, syntheticPromotion: true, principalPreserved: true, temporaryDatabaseRemoved: true,
  migrations: migrationHashes, parserCalls: 0, downloads: 0, paidCalls: 0 };
await mkdir(new URL('../../.catalogo-local/silver/', import.meta.url), { recursive: true });
await writeFile(new URL('../../.catalogo-local/silver/verification.json', import.meta.url), `${JSON.stringify(report, null, 2)}\n`);
process.stdout.write(`${JSON.stringify(report)}\n`);
