// Isolated SQL/host proof. Reads preserved bronze bytes; no parser, downloads or paid calls.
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
import { createCatalogRuntime } from '../src/catalogo/runtime.js';
import { prepareCandidateBatch } from '../src/catalogo/candidates/persist.js';
import { prepareSilverReview, applySilverReview, suggestedContextEvidence } from '../src/catalogo/candidates/review.js';
import { canonicalJson, candidateHash, numericFields, validNumericValue, POLICY_VERSION, NUMERIC_POLICY_VERSION, LAYOUT_ID, NUMERIC_LAYOUT_ID } from '../src/catalogo/candidates/contract.js';

assert.equal(new URL(assertLocalUrl(LOCAL_DATABASE_URL, 'DATABASE_URL')).port, '15422');
assert.equal(new URL(LOCAL_DATABASE_URL).pathname, '/postgres');
const admin = new pg.Client({ connectionString: LOCAL_DATABASE_URL, connectionTimeoutMillis: 5000 });
const checks = [], databases = [], pools = [];
const dir = new URL('../supabase/migrations/', import.meta.url);
const names = (await readdir(dir)).filter((n) => /^\d{14}_[a-z0-9_]+\.sql$/.test(n)).sort();
assert.equal(names.length, 6); assert.equal(names.at(-1), '20261112124853_catalogo_numeric_pdf.sql');
const migrationHashes = await Promise.all(names.map(async (n) => candidateHash(await readFile(new URL(n, dir)))));
const scalar = async (client, sql, params = []) => Object.values((await client.query(sql, params)).rows[0])[0];
const check = async (name, fn) => { await fn(); checks.push(name); process.stdout.write(`PASS ${name}\n`); };
const snapshot = async () => ({
  migrations: (await admin.query('SELECT version FROM supabase_migrations.schema_migrations ORDER BY version')).rows,
  counts: await scalar(admin, `SELECT jsonb_build_object('artifacts',(SELECT count(*) FROM bronze.artifacts),
   'evidence',(SELECT count(*) FROM bronze.evidence),'batches',(SELECT count(*) FROM silver.candidate_batches),
   'candidates',(SELECT count(*) FROM silver.candidates),'reviews',(SELECT count(*) FROM catalogo_ops.silver_reviews),
   'fields',(SELECT count(*) FROM catalogo_ops.silver_review_fields),'vehicles',(SELECT count(*) FROM silver.vehicles),
   'observations',(SELECT count(*) FROM silver.observations),'gold',(SELECT count(*) FROM gold.revisions),
   'storage',(SELECT count(*) FROM storage.objects))`),
  roles: (await admin.query(`SELECT rolname,rolsuper,rolinherit,rolcreaterole,rolcreatedb,rolcanlogin,rolbypassrls,rolconfig
    FROM pg_roles WHERE rolname LIKE 'catalogo_%' ORDER BY rolname`)).rows,
});
const copy = async (client, table, row) => {
  assert(['catalogo_ops.runs', 'bronze.sources', 'bronze.artifacts', 'bronze.evidence', 'silver.candidate_batches', 'silver.candidates'].includes(table));
  await client.query(`INSERT INTO ${table} SELECT (jsonb_populate_record(NULL::${table},$1::jsonb)).*`, [JSON.stringify(row)]);
};
async function migrate(client, name) {
  let sql = await readFile(new URL(name, dir), 'utf8');
  if (name.endsWith('_catalogo_foundation.sql')) {
    assert(sql.includes("RAISE EXCEPTION 'Reserved catalogue role already exists:"));
    sql = sql.replace(/DO \$\$[\s\S]*?END \$\$;/, '-- Reuse existing cluster roles without modification.');
  }
  await client.query('BEGIN');
  try { await client.query(sql); await client.query('COMMIT'); }
  catch (error) { await client.query('ROLLBACK'); throw error; }
}
async function disposable(mode, count) {
  const name = `catalogo_numeric_${mode}_${randomBytes(6).toString('hex')}`;
  assert.match(name, /^catalogo_numeric_(empty|upgrade)_[a-f0-9]{12}$/);
  await admin.query(`CREATE DATABASE ${name}`); databases.push(name);
  const url = new URL(LOCAL_DATABASE_URL); url.pathname = `/${name}`;
  const client = new pg.Client({ connectionString: url.href }); await client.connect(); pools.push(client);
  await client.query(`CREATE SCHEMA storage; CREATE TABLE storage.buckets(id text PRIMARY KEY,name text NOT NULL,public boolean,file_size_limit bigint);
   CREATE TABLE storage.objects(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),bucket_id text REFERENCES storage.buckets,name text);
   ALTER TABLE storage.buckets ENABLE ROW LEVEL SECURITY; ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;`);
  for (const n of names.slice(0, count)) await migrate(client, n);
  return { client, name };
}
async function rolePool(kind, database) {
  const options = await loadLocalRoleOptions(kind); const url = new URL(options.connectionString); url.pathname = `/${database}`;
  const pool = new pg.Pool({ ...options, connectionString: url.href, max: 4, connectionTimeoutMillis: 5000 }); pools.push(pool);
  assert.equal(await scalar(pool, 'SELECT current_user'), `catalogo_${kind}`);
  assert.equal(await scalar(pool, 'SELECT session_user'), `catalogo_${kind}_local`);
  return pool;
}
const deferred = (row, policyVersion = POLICY_VERSION) => ({ reviewKey: randomUUID(), candidateId: row.id, candidateSha256: row.candidate_sha256,
  policyVersion, expectedPreviousReviewId: null, action: 'defer', reason: 'Documentary identity unresolved', identity: null, fields: [] });

let before;
try {
  await admin.connect(); before = await snapshot(); assert.equal(before.migrations.length, 5);
  await check('empty database: all six migrations install with private helper permissions', async () => {
    const { client } = await disposable('empty', 6);
    const rows = (await client.query(`SELECT p.oid::regprocedure::text AS signature FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
     WHERE n.nspname='catalogo_ops' AND p.proname LIKE 'silver_numeric_%'`)).rows;
    assert.equal(rows.length, 6);
    for (const { signature } of rows) for (const role of ['catalogo_ingest', 'catalogo_reviewer', 'anon', 'authenticated', 'service_role'])
      assert.equal(await scalar(client, 'SELECT has_function_privilege($1,$2,\'EXECUTE\')', [role, signature]), false);
    assert.equal(await scalar(client, 'SELECT count(*)::int FROM silver.observations'), 0);
  });
  const { client: db, name } = await disposable('upgrade', 5);
  const ingest = await rolePool('ingest', name), reviewer = await rolePool('reviewer', name);
  const settings = parse(await readFile(new URL('../.env.catalogo.local', import.meta.url), 'utf8'));
  const realStorage = new PrivateLocalStorage({ url: LOCAL_SUPABASE_URL, key: settings.SUPABASE_SERVICE_ROLE_KEY });
  await realStorage.assertPrivateLocal();
  const memory = new Map(), storage = { get: (arg) => memory.has(arg.path) ? Buffer.from(memory.get(arg.path)) : realStorage.get(arg) };
  const repository = new CandidateRepository(ingest), reviews = new SilverReviewRepository(reviewer);
  const persistBatch = repository.persistBatch.bind(repository);
  repository.persistBatch = async (input) => {
    try { return await persistBatch(input); }
    catch (error) { process.stderr.write(`SQL staging diagnostic: ${error.code} ${error.message}\n`); throw error; }
  };
  const runtime = createCatalogRuntime({ pool: ingest, inventory: [], storage, candidateRepository: repository });
  const host = { repository: reviews, storage };
  const prepared = {}, rows = {};
  async function importBronze(id) {
    const lineage = await scalar(admin, `SELECT jsonb_build_object('extraction',to_jsonb(e),'original',to_jsonb(o),'source',to_jsonb(s))
      FROM bronze.artifacts e JOIN bronze.artifacts o ON o.id=e.parent_id JOIN bronze.sources s ON s.id=o.source_id WHERE e.id=$1`, [id]);
    assert(lineage);
    for (const runId of [...new Set([lineage.original.run_id, lineage.extraction.run_id].filter(Boolean))]) {
      if (!await scalar(db, 'SELECT EXISTS(SELECT 1 FROM catalogo_ops.runs WHERE id=$1)', [runId]))
        await copy(db, 'catalogo_ops.runs', await scalar(admin, 'SELECT to_jsonb(r) FROM catalogo_ops.runs r WHERE id=$1', [runId]));
    }
    if (!await scalar(db, 'SELECT EXISTS(SELECT 1 FROM bronze.sources WHERE id=$1)', [lineage.source.id])) await copy(db, 'bronze.sources', lineage.source);
    await copy(db, 'bronze.artifacts', lineage.original); await copy(db, 'bronze.artifacts', lineage.extraction);
    const p = await prepareCandidateBatch({ extractionArtifactId: id, repository, storage });
    const queued = await runtime.enqueueCandidates({ extractionArtifactId: id, runKey: randomUUID() });
    const result = (await runtime.candidatesAll({ runId: queued.runId })).results[0]; assert.equal(result.status, 'succeeded', JSON.stringify(result));
    prepared[p.layout.layoutId] = p;
    rows[p.layout.layoutId] = (await db.query('SELECT * FROM silver.candidates WHERE batch_id=$1 ORDER BY ordinal', [result.batchId])).rows;
    assert.equal(rows[p.layout.layoutId].length, p.output.candidates.length);
    assert.equal(await scalar(db, 'SELECT output_sha256 FROM silver.candidate_batches WHERE id=$1', [result.batchId]), candidateHash(canonicalJson(p.output)));
    return result;
  }
  let oldProposal, oldResult, oldHistory;
  await check('upgrade5: stage preserved real2013 and save immutable old-policy request before migration6', async () => {
    await importBronze('0e1a609c-6443-420a-9e67-f9845a3c4247'); assert.equal(rows[LAYOUT_ID].length, 448);
    oldProposal = deferred(rows[LAYOUT_ID][0]); oldResult = await applySilverReview({ ...host, proposal: oldProposal });
    oldHistory = await scalar(db, 'SELECT to_jsonb(r) FROM catalogo_ops.silver_reviews r WHERE id=$1', [oldResult.reviewId]);
    await migrate(db, names.at(-1));
    assert.deepEqual(await scalar(db, 'SELECT to_jsonb(r) FROM catalogo_ops.silver_reviews r WHERE id=$1', [oldResult.reviewId]), oldHistory);
    assert.deepEqual(await applySilverReview({ ...host, proposal: oldProposal }), { ...oldResult, reused: true });
    await applySilverReview({ ...host, proposal: deferred(rows[LAYOUT_ID][1]) });
    const queued = await runtime.enqueueCandidates({ extractionArtifactId: prepared[LAYOUT_ID].extraction.id, runKey: randomUUID() });
    const reused = (await runtime.candidatesAll({ runId: queued.runId })).results[0]; assert.equal(reused.reused, true);
    assert.equal(reused.batchId, rows[LAYOUT_ID][0].batch_id);
  });
  await check('real2026: durable bronze bytes stage exactly968 with declared976 discrepancy', async () => {
    await importBronze('e725e444-4337-49d2-9d8c-2df07891cbf2'); assert.equal(rows[NUMERIC_LAYOUT_ID].length, 968);
    const sourcePrepared = prepared[NUMERIC_LAYOUT_ID]; assert.equal(sourcePrepared.layout.declaredTotal.value, 976);
    assert(JSON.stringify(sourcePrepared.output.diagnostics).includes('976'));
    await assert.rejects(applySilverReview({ ...host, proposal: deferred(rows[NUMERIC_LAYOUT_ID][0]) }), /SILVER_POLICY_LAYOUT_INCOMPATIBLE/);
    await assert.rejects(reviews.applyReview({ proposal: deferred(rows[NUMERIC_LAYOUT_ID][0]) }), /SILVER_POLICY_LAYOUT_INCOMPATIBLE/);
    const p = deferred(rows[NUMERIC_LAYOUT_ID][0], NUMERIC_POLICY_VERSION);
    p.fields = Object.keys(rows[NUMERIC_LAYOUT_ID][0].payload.fields).map((sourceFieldKey) => ({ sourceFieldKey, decision: 'defer', reason: 'Preserved pending field' }));
    assert.equal(p.fields.length, 33);
    await applySilverReview({ ...host, proposal: p });
    const extra = { ...p, reviewKey: randomUUID(), fields: [...p.fields, { sourceFieldKey: 'extra', decision: 'defer', reason: 'wait' }] };
    await assert.rejects(reviews.applyReview({ proposal: extra }), /SILVER_INVALID_REQUEST/);
    await assert.rejects(prepareSilverReview({ ...host, proposal: extra }), /INVALID_REVIEW_PROPOSAL/);
    await assert.rejects(reviews.applyReview({ proposal: { ...p, reviewKey: randomUUID(), policyVersion: POLICY_VERSION } }), /SILVER_INVALID_REQUEST/);
  });
  const text = 'SYNTHETIC Numeric Example Version Engine Manual BR 2014 technical-cycle controlled-mode reference-fuel gasoline city test-protocol';
  const bytes = Buffer.from(text), proofId = randomUUID(), artifactId = randomUUID(), sourceId = randomUUID();
  await db.query("INSERT INTO bronze.sources(id,source_key,kind,name,terms,retention_allowed) VALUES($1,$2,'local','Synthetic numeric identity','Synthetic evidence only',true)", [sourceId, randomUUID()]);
  const artifact = { ...prepared[LAYOUT_ID].original, id: artifactId, source_id: sourceId, run_id: null, edition: null,
    storage_path: `synthetic/${artifactId}.txt`, media_type: 'text/plain', sha256: candidateHash(bytes), byte_length: bytes.length, usage_terms: 'Synthetic evidence only' };
  await copy(db, 'bronze.artifacts', artifact); memory.set(artifact.storage_path, bytes);
  await db.query("INSERT INTO bronze.evidence(id,artifact_id,locator_kind,locator,excerpt) VALUES($1,$2,'excerpt',$3,$4)", [proofId, artifactId, JSON.stringify({ startByte: 0, endByte: bytes.length }), text]);
  const vehicleId = randomUUID(), familyId = randomUUID();
  const attributes = { brandName: 'SYNTHETIC', familyName: 'Numeric Example', versionName: 'Version', modelYear: 2014,
    manufactureYear: null, powertrain: null, engineName: 'Engine', transmission: 'Manual', market: 'BR' };
  async function identity() {
    const snapshot = await reviews.getIdentitySnapshot({ vehicleId, familyId });
    return { vehicleId, familyId, expectedVehicle: snapshot.vehicle, expectedFamily: snapshot.family, attributes,
      evidence: Object.fromEntries(Object.entries(attributes).filter(([, v]) => v !== null).map(([k]) => [k, [proofId]])), reason: 'Synthetic association solely for isolated acceptance tests' };
  }
  async function proposal(row, key, complete = false) {
    const layoutId = Object.keys(rows).find((id) => rows[id].some((r) => r.batch_id === row.batch_id));
    const source = row.payload.fields[key]; const { unit, fuel, scenario, cycle, mode, ...qualifiers } = source.context;
    const context = { unit, fuel, scenario, cycle, mode, qualifiers: { ...qualifiers, documentEdition: prepared[layoutId].layout.edition.value } };
    const contextEvidence = suggestedContextEvidence(prepared[layoutId], row.payload, NUMERIC_POLICY_VERSION)[key];
    if (complete) {
      for (const [k, v] of Object.entries({ fuel: 'gasoline', scenario: 'city', cycle: 'technical-cycle', mode: 'controlled-mode' })) if (context[k] === null) { context[k] = v; contextEvidence[k] = [proofId]; }
      for (const [k, v] of Object.entries({ testProtocolLabel: 'test-protocol', referenceFuelLabel: 'reference-fuel' })) if (context.qualifiers[k] === null) { context.qualifiers[k] = v; contextEvidence[k] = [proofId]; }
    }
    return { ...deferred(row, NUMERIC_POLICY_VERSION), expectedPreviousReviewId: await scalar(db, 'SELECT (SELECT id FROM catalogo_ops.silver_reviews WHERE candidate_id=$1 ORDER BY sequence DESC LIMIT 1)', [row.id]),
      action: 'approve_fields', identity: await identity(), fields: [{ sourceFieldKey: key, decision: 'approve', reason: 'Synthetic isolated review of preserved source value',
        state: 'confirmed', value: source.value, context, contextEvidence, comparedObservationIds: [] }] };
  }
  const promoted = [];
  await check('host+SQL: synthetic identity proves all10+19 fields without filling unknown source context; check is read only', async () => {
    for (const [layoutId, fields] of Object.entries(numericFields)) {
     const pending = new Set(Object.keys(fields));
     while (pending.size) {
      const validKeys = (r) => [...pending].filter((key) => { const s = r.payload.fields[key]; return s.readingState === 'parsed' && !s.diagnostics.length && validNumericValue(s.value, fields[key].domain); });
      const row = rows[layoutId].reduce((a, b) => validKeys(b).length > validKeys(a).length ? b : a);
      const keys = validKeys(row); assert(keys.length, `No real valid source for ${layoutId}/${[...pending]}`);
      const p = await proposal(row, keys[0]);
      for (const key of keys.slice(1)) p.fields.push((await proposal(row, key)).fields[0]);
      const count = await scalar(db, 'SELECT count(*)::int FROM bronze.evidence');
      const ready = await prepareSilverReview({ ...host, proposal: p });
      assert.equal(await scalar(db, 'SELECT count(*)::int FROM bronze.evidence'), count);
      const applied = await applySilverReview({ ...host, proposal: p });
      assert.deepEqual(await applySilverReview({ ...host, proposal: p }), { ...applied, reused: true });
      assert.equal(ready.summary.policyVersion, NUMERIC_POLICY_VERSION);
      for (const key of keys) {
       const observed = await scalar(db, `SELECT to_jsonb(o) FROM silver.observations o JOIN catalogo_ops.silver_review_fields f ON f.observation_id=o.id
        WHERE f.review_id=$1 AND f.source_field_key=$2`, [applied.reviewId, key]);
       assert.equal(observed.field, fields[key].domain); assert.equal(observed.normalized_value, row.payload.fields[key].value);
       assert.deepEqual(observed.original_value, row.payload.fields[key]);
       promoted.push({ layoutId, key, proposal: { ...p, fields: [p.fields.find((f) => f.sourceFieldKey === key)] },
        result: { ...applied, observationIds: [observed.id] }, row }); pending.delete(key);
      }
      process.stdout.write(`PASS numeric source group ${layoutId}: ${keys.length} fields\n`);
     }
    }
    assert.equal(promoted.length, 29); assert.equal(await scalar(db, 'SELECT count(*)::int FROM silver.observations'), 29);
    assert.equal(await scalar(db, 'SELECT count(*)::int FROM gold.revisions'), 0);
  });
  await check('direct SQL: permissions, append-only, descriptor/layout/domain/context/evidence tampering and atomic rollback', async () => {
    await assert.rejects(ingest.query('SELECT catalogo_ops.apply_silver_review($1)', ['{}']), /permission denied/);
    await assert.rejects(reviewer.query('INSERT INTO silver.observations DEFAULT VALUES'), /permission denied/);
    await assert.rejects(db.query("UPDATE catalogo_ops.silver_reviews SET reason='mutated' WHERE id=$1", [oldResult.reviewId]), /immutable|append|mutation/i);
    const base = promoted.find((x) => x.layoutId === NUMERIC_LAYOUT_ID && x.key === 'co');
    for (const mutate of [(p) => { p.fields[0].context.unit = 'g/km'; }, (p) => { p.fields[0].context.qualifiers.documentEdition = '2013'; },
      (p) => { p.fields[0].contextEvidence.unit = [proofId]; }, (p) => { p.fields[0].contextEvidence.cycle = [proofId]; },
      (p) => { p.fields[0].domain_field = 'fuel_consumption'; }, (p) => { p.fields[0].value = '1e2'; }]) {
      const p = await proposal(base.row, base.key); mutate(p);
      const count = await scalar(db, 'SELECT count(*)::int FROM catalogo_ops.silver_reviews');
      await assert.rejects(reviews.applyReview({ proposal: p })); assert.equal(await scalar(db, 'SELECT count(*)::int FROM catalogo_ops.silver_reviews'), count);
    }
    const commonEquivalent = promoted.find((x) => x.layoutId === NUMERIC_LAYOUT_ID && x.key === 'equivalentElectricCity');
    const equivalent = await proposal(commonEquivalent.row, commonEquivalent.key);
    equivalent.fields[0].context.qualifiers.referenceFuelLabel = 'Gasolina'; equivalent.fields[0].contextEvidence.referenceFuelLabel = [proofId];
    await assert.rejects(prepareSilverReview({ ...host, proposal: equivalent }), /SILVER_CONTEXT_INCOMPATIBLE/);
    await assert.rejects(reviews.applyReview({ proposal: equivalent }), /SILVER_CONTEXT_INCOMPATIBLE/);
    const ambiguousRow = rows[NUMERIC_LAYOUT_ID].find((r) => ['E', 'E100'].includes(r.payload.fields.fuelCode.text)
      && r.payload.fields.gasolineOrDieselCity.context.fuel === null
      && ['absent_text', 'empty_text', 'invalid_value'].includes(r.payload.fields.gasolineOrDieselCity.readingState));
    assert(ambiguousRow);
    const ambiguous = await proposal(ambiguousRow, 'gasolineOrDieselCity');
    ambiguous.fields[0].state = ['absent_text', 'empty_text'].includes(ambiguousRow.payload.fields.gasolineOrDieselCity.readingState) ? 'missing' : 'invalid';
    ambiguous.fields[0].value = null;
    const ambiguousReady = await prepareSilverReview({ ...host, proposal: ambiguous });
    assert(ambiguousReady.pendingEvidence.length > 0, 'The other-page header must exercise pending evidence');
    const ambiguousBefore = await scalar(db, `SELECT jsonb_build_array((SELECT count(*) FROM bronze.evidence),
      (SELECT count(*) FROM catalogo_ops.silver_reviews),(SELECT count(*) FROM catalogo_ops.silver_review_fields),
      (SELECT count(*) FROM silver.observations),(SELECT count(*) FROM silver.contexts))`);
    ambiguous.fields[0].context.fuel = 'electricity'; ambiguous.fields[0].contextEvidence.fuel = [proofId];
    await assert.rejects(prepareSilverReview({ ...host, proposal: ambiguous }), /SILVER_CONTEXT_INCOMPATIBLE/);
    await assert.rejects(reviews.applyReview({ proposal: ambiguous, pendingEvidence: ambiguousReady.pendingEvidence }), /SILVER_CONTEXT_INCOMPATIBLE/);
    assert.deepEqual(await scalar(db, `SELECT jsonb_build_array((SELECT count(*) FROM bronze.evidence),
      (SELECT count(*) FROM catalogo_ops.silver_reviews),(SELECT count(*) FROM catalogo_ops.silver_review_fields),
      (SELECT count(*) FROM silver.observations),(SELECT count(*) FROM silver.contexts))`), ambiguousBefore);
    for (const key of ['layout_descriptor_sha256', 'report', 'adapter_descriptor']) {
      const batch = await scalar(db, 'SELECT to_jsonb(b) FROM silver.candidate_batches b WHERE id=$1', [base.row.batch_id]);
      batch.id = randomUUID(); batch.batch_key = candidateHash(randomUUID());
      if (key === 'layout_descriptor_sha256') batch[key] = '0'.repeat(64);
      if (key === 'report') batch.report.layoutId = LAYOUT_ID;
      if (key === 'adapter_descriptor') batch.adapter_descriptor.contract.scope = 'tampered';
      await copy(db, 'silver.candidate_batches', batch);
      const row = { ...base.row, id: randomUUID(), batch_id: batch.id }; await copy(db, 'silver.candidates', row);
      const p = await proposal(base.row, base.key); p.candidateId = row.id; p.expectedPreviousReviewId = null;
      await assert.rejects(reviews.applyReview({ proposal: p }), /SILVER_POLICY_LAYOUT_INCOMPATIBLE/);
    }
    const p = await proposal(base.row, base.key);
    p.fields.push({ ...structuredClone(p.fields[0]), sourceFieldKey: 'nox', context: { ...p.fields[0].context, unit: 'wrong' } });
    const ready = await prepareSilverReview({ ...host, proposal: await proposal(base.row, base.key) });
    const count = await scalar(db, 'SELECT jsonb_build_array((SELECT count(*) FROM bronze.evidence),(SELECT count(*) FROM silver.observations),(SELECT count(*) FROM catalogo_ops.silver_reviews))');
    await assert.rejects(reviews.applyReview({ proposal: p, pendingEvidence: ready.pendingEvidence }));
    assert.deepEqual(await scalar(db, 'SELECT jsonb_build_array((SELECT count(*) FROM bronze.evidence),(SELECT count(*) FROM silver.observations),(SELECT count(*) FROM catalogo_ops.silver_reviews))'), count);
  });
  await check('direct SQL numeric matrix: all domains, lexical precision, zero/negative/invalid/missing/marker and correct limits', async () => {
    const base = promoted.find((x) => x.layoutId === LAYOUT_ID && x.key === 'co');
    const batch = await scalar(db, 'SELECT to_jsonb(b) FROM silver.candidate_batches b WHERE id=$1', [base.row.batch_id]);
    async function event(key, token, state = 'confirmed', decision = 'approve', alterSource) {
      const row = structuredClone(base.row); row.id = randomUUID();
      // Synthetic events are admin-seeded, not claimed to match bronze bytes. Reuse
      // the original payload ID so real report disposition still proves field locators.
      row.source_candidate_key = base.row.source_candidate_key;
      row.payload.id = base.row.payload.id;
      const source = row.payload.fields[key]; source.text = token; source.value = /^[+-]?[0-9]+(?:[.,][0-9]+)?$/.test(token) ? token.replace(',', '.') : null;
      source.readingState = ['ND', '-', '\\'].includes(token) ? 'marker_unresolved' : !token.trim() ? 'empty_text' : source.value === null || token.startsWith('-') && /[1-9]/.test(token) ? 'invalid_value' : 'parsed';
      if (source.readingState !== 'parsed') source.value = null;
      source.diagnostics = source.readingState === 'invalid_value' ? ['invalid_nonnegative_decimal'] : [];
      const requestValue = source.value;
      if (alterSource) alterSource(source);
      row.candidate_sha256 = candidateHash(canonicalJson(row.payload));
      // A separate batch avoids the unique source-candidate constraint, preserving
      // original candidate events and proving that null contexts never merge.
      const b = { ...structuredClone(batch), id: randomUUID(), batch_key: candidateHash(randomUUID()) }; row.batch_id = b.id; row.ordinal = 0;
      await copy(db, 'silver.candidate_batches', b); await copy(db, 'silver.candidates', row);
      const p = await proposal(base.row, key); p.candidateId = row.id; p.candidateSha256 = row.candidate_sha256; p.expectedPreviousReviewId = null;
      Object.assign(p.fields[0], { value: state === 'confirmed' ? requestValue : null, state, decision });
      if (decision === 'correct') { p.action = 'correct_fields'; p.fields[0].supersedesId = base.result.observationIds[0]; p.fields[0].valueEvidenceIds = [proofId]; }
      if (decision === 'resolve_conflict') { p.action = 'resolve_conflict'; p.fields[0].valueEvidenceIds = [proofId]; }
      return reviews.applyReview({ proposal: p });
    }
    for (const token of ['0', '+0', '-0', '0.00000', '0.123456789012345678901234567890']) {
      const result = await event('co', token); assert.equal(await scalar(db, "SELECT normalized_value#>>'{}' FROM silver.observations WHERE id=$1", [result.observationIds[0]]), token);
    }
    for (const key of ['ethanolCity', 'energyConsumption']) for (const token of ['0', '+0', '-0']) await assert.rejects(event(key, token), /SILVER_VALUE_INVALID/);
    for (const token of ['-1', '#####', '1e2', '1 km', 'ND', '-', '\\']) await assert.rejects(event('co', token), /SILVER_VALUE_INVALID|SILVER_VALUE_REQUIRES_CORRECTION/);
    for (const [token, state] of [['', 'missing'], [' ', 'missing'], ['#####', 'invalid'], ['-1', 'invalid']]) await event('co', token, state);
    await assert.rejects(event('co', 'ND', 'missing'), /SILVER_MISSING_INVALID/);
    await assert.rejects(event('co', 'ND', 'invalid'), /SILVER_INVALID_STATE/);
    await assert.rejects(event('co', '-1', 'confirmed', 'correct'), /SILVER_VALUE_INVALID/);
    await assert.rejects(event('ethanolCity', '0', 'confirmed', 'correct'), /SILVER_VALUE_INVALID/);
    await assert.rejects(event('co', '-1', 'confirmed', 'resolve_conflict'), /SILVER_VALUE_INVALID/);
    for (const key of ['readingState', 'value', 'diagnostics', 'header', 'contextEvidence']) for (const missing of [false, true])
      await assert.rejects(event('co', '1', 'confirmed', 'approve', (source) => { if (missing) delete source[key]; else source[key] = null; }), /SILVER_FIELD_INVALID|SILVER_INVALID_REQUEST|SILVER_LOCATOR_INVALID/);
    assert.equal(await scalar(db, 'SELECT count(*)::int FROM silver.contexts WHERE qualifiers ? \'_candidateId\''), await scalar(db, 'SELECT count(*)::int FROM silver.observations'));
  });
  await check('host+SQL comparability: domain separation, audited correction/conflict/resolution and incompatible units', async () => {
    const base = promoted.find((x) => x.layoutId === LAYOUT_ID && x.key === 'co');
    const p1 = await proposal(base.row, 'co', true); const first = await applySilverReview({ ...host, proposal: p1 });
    const coContext = await scalar(db, 'SELECT context_id FROM silver.observations WHERE id=$1', [first.observationIds[0]]);
    // NMHC and NOx have identical units and source context, but independent domains.
    const p2 = await proposal(base.row, 'nox', true); const separate = await applySilverReview({ ...host, proposal: p2 });
    assert.equal(await scalar(db, 'SELECT context_id FROM silver.observations WHERE id=$1', [separate.observationIds[0]]), coContext);
    assert.equal((await prepareSilverReview({ ...host, proposal: await proposal(base.row, 'nmhc', true) })).summary.fields[0].sourceFieldKey, 'nmhc');
    const p3 = await proposal(base.row, 'co', true); p3.fields[0].comparedObservationIds = first.observationIds;
    p3.action = 'correct_fields'; Object.assign(p3.fields[0], { decision: 'correct', supersedesId: first.observationIds[0], valueEvidenceIds: [] });
    const source = base.row.payload.fields.co, eid = randomUUID();
    await db.query("INSERT INTO bronze.evidence(id,artifact_id,locator_kind,locator) VALUES($1,$2,'json_path',$3)", [eid, prepared[LAYOUT_ID].extraction.id,
      JSON.stringify(source.evidence.itemIndexes.map((idx) => `result.pages[${source.evidence.pageNumber - 1}].items[${idx}]`))]);
    p3.fields[0].valueEvidenceIds = [eid];
    const corrected = await applySilverReview({ ...host, proposal: p3 });
    assert.equal(await scalar(db, 'SELECT supersedes_id FROM silver.observations WHERE id=$1', [corrected.observationIds[0]]), first.observationIds[0]);
    const other = rows[LAYOUT_ID].find((r) => r.id !== base.row.id && r.payload.fields.co.readingState === 'parsed' && r.payload.fields.co.value !== source.value && validNumericValue(r.payload.fields.co.value, 'co_emission'));
    assert(other); const conflictProposal = await proposal(other, 'co', true); conflictProposal.fields[0].comparedObservationIds = corrected.observationIds;
    const conflicting = await applySilverReview({ ...host, proposal: conflictProposal });
    assert.equal(await scalar(db, 'SELECT state FROM silver.observations WHERE id=$1', [conflicting.observationIds[0]]), 'conflicting');
    const resolution = await proposal(base.row, 'co', true); resolution.action = 'resolve_conflict';
    Object.assign(resolution.fields[0], { decision: 'resolve_conflict', valueEvidenceIds: [eid], comparedObservationIds: [...corrected.observationIds, ...conflicting.observationIds].sort() });
    const resolved = await applySilverReview({ ...host, proposal: resolution });
    assert.equal(await scalar(db, 'SELECT cardinality(resolved_observation_ids) FROM catalogo_ops.silver_review_fields WHERE observation_id=$1', [resolved.observationIds[0]]), 2);
    const mg = promoted.find((x) => x.layoutId === NUMERIC_LAYOUT_ID && x.key === 'co');
    assert.equal(mg.proposal.fields[0].context.unit, 'mg/km'); assert.equal(p1.fields[0].context.unit, 'g/km');
  });
  assert.deepEqual(await snapshot(), before);
  assert.deepEqual(await Promise.all(names.map(async (n) => candidateHash(await readFile(new URL(n, dir))))), migrationHashes);
} finally {
  for (const pool of pools.reverse()) await pool.end();
  for (const database of databases.reverse()) {
    assert.match(database, /^catalogo_numeric_(empty|upgrade)_[a-f0-9]{12}$/);
    await admin.query(`DROP DATABASE ${database} WITH (FORCE)`);
  }
  if (before) assert.deepEqual(await snapshot(), before);
  await admin.end();
}
const report = { passed: true, checkedAt: new Date().toISOString(), checks, migrationHashes, principalPreserved: true,
  temporaryDatabasesRemoved: true, realCandidateCounts: { 2013: 448, 2026: 968 }, declared2026: 976,
  numericFieldsPromotedWithSyntheticIdentity: 29, syntheticAdminEventsSeparateFromRealBytes: true, parserCalls: 0, downloads: 0, paidCalls: 0 };
await mkdir(new URL('../../.catalogo-local/numeric-pdf/', import.meta.url), { recursive: true });
await writeFile(new URL('../../.catalogo-local/numeric-pdf/verification.json', import.meta.url), `${JSON.stringify(report, null, 2)}\n`);
process.stdout.write(`${JSON.stringify(report)}\n`);
