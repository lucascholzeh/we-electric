// Disposable SQL-only proof. Never loads .env, Storage, parser, or remote services.
import assert from 'node:assert/strict';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import pg from 'pg';
import { parse } from 'dotenv';
import { assertLocalUrl, LOCAL_DATABASE_URL } from '../src/localSafety.js';
import { canonicalJson } from '../src/catalogo/extraction/persist.js';
import { importLegacyBaseline } from '../src/catalogo/legacyBaseline.js';

const config = parse(await readFile(new URL('../.env.catalogo.local', import.meta.url), 'utf8'));
const adminUrl = new URL(assertLocalUrl(config.DATABASE_URL ?? LOCAL_DATABASE_URL, 'DATABASE_URL'));
assert.equal(adminUrl.port, '15422');
assert.equal(adminUrl.pathname, '/postgres');
const hash = (text) => createHash('sha256').update(text).digest('hex');
const checks = [];
const migrationDir = new URL('../supabase/migrations/', import.meta.url);
const names = (await readdir(migrationDir)).filter((name) => /^\d{14}_[a-z0-9_]+\.sql$/.test(name)).sort();
assert.equal(names.length, 5, 'Expected four installed migrations plus silver');
assert.match(names.at(-1), /catalogo_silver_candidates/);
const originals = await Promise.all(names.slice(0, 4).map(async (name) => hash(await readFile(new URL(name, migrationDir), 'utf8'))));
const admin = new pg.Client({ connectionString: adminUrl.href });
await admin.connect();
const principalBefore = (await admin.query('SELECT version FROM supabase_migrations.schema_migrations ORDER BY version')).rows;
assert.equal(principalBefore.length, 4);

async function scalar(client, sql, values = []) { return Object.values((await client.query(sql, values)).rows[0])[0]; }
async function rejects(client, sql, values = [], pattern = /./, code) {
  await assert.rejects(client.query(sql, values), (error) => {
    assert.match(error.message, pattern);
    if (code) assert.equal(error.code, code);
    return true;
  });
}
async function transaction(client, sql, values = []) {
  await client.query('BEGIN');
  try {
    await client.query("SET LOCAL lock_timeout='10s'; SET LOCAL statement_timeout='60s'");
    const result = await scalar(client, sql, values);
    await client.query('COMMIT');
    return result;
  } catch (error) { await client.query('ROLLBACK'); throw error; }
}

async function fixture(mode) {
  const suffix = randomBytes(5).toString('hex');
  const database = `catalogo_silver_${mode}_${suffix}`;
  const roles = Object.fromEntries(['api', 'ingest', 'reviewer', 'publisher'].map((kind) => [kind, `catalogo_${kind}_${suffix}`]));
  const logins = [];
  const clients = [];
  let db;
  await admin.query(`CREATE DATABASE ${database}`);
  try {
    const url = new URL(adminUrl); url.pathname = `/${database}`;
    db = new pg.Client({ connectionString: url.href }); await db.connect();
    await db.query(`CREATE SCHEMA storage;
      CREATE TABLE storage.buckets(id text PRIMARY KEY,name text NOT NULL,public boolean,file_size_limit bigint);
      CREATE TABLE storage.objects(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),bucket_id text REFERENCES storage.buckets,name text);
      ALTER TABLE storage.buckets ENABLE ROW LEVEL SECURITY; ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;`);
    if (mode === 'upgrade') {
      await db.query(await readFile(new URL('../../BackEnd-WEElectric/src/database/init.sql', import.meta.url), 'utf8'));
      await db.query(`INSERT INTO public.brands(id,nome,slug) VALUES(1,'Synthetic','synthetic');
        INSERT INTO public.cars(id,brand_id,modelo,ano,combustivel) VALUES(1,1,'Synthetic',2010,'hibrido');
        INSERT INTO public.combustion_vehicles(id,nome,marca,consumo,ano) VALUES(1,'Synthetic','Synthetic',10,NULL);
        INSERT INTO public.usuarios(id,nome_completo,sexo,data_nascimento,email,senha_hash,rua,numero,bairro,cidade,estado,cep)
        VALUES('10000000-0000-0000-0000-000000000001','Fixture','outro','1990-01-01','silver@example.invalid','fixture-only','Rua','1','Bairro','Cidade','SP','00000000');
        INSERT INTO public.usuario_tipos_veiculo(usuario_id,tipo) VALUES('10000000-0000-0000-0000-000000000001','combustao');
        INSERT INTO public.perfis_condutor(usuario_id,possui_carro,perfil_deslocamento,km_mensal_medio,frequencia_viagens_longas,faixa_investimento,passageiros_frequentes,prioridade,uso_principal)
        VALUES('10000000-0000-0000-0000-000000000001','sim','cidade_curta',1000,'nunca','nao_definido',2,'economia','misto');`);
    }
    const migrate = async (name) => {
      let sql = await readFile(new URL(name, migrationDir), 'utf8');
      for (const [kind, role] of Object.entries(roles)) sql = sql.replace(new RegExp(`\\bcatalogo_${kind}\\b`, 'g'), role);
      await db.query('BEGIN');
      try { await db.query(sql); await db.query('COMMIT'); }
      catch (error) { await db.query('ROLLBACK'); throw error; }
    };
    for (const name of names.slice(0, 4)) await migrate(name);
    async function login(kind) {
      const loginName = `silver_${kind}_${suffix}_${logins.length}`;
      const password = randomBytes(32).toString('hex');
      await admin.query(`CREATE ROLE ${loginName} LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD '${password}'`);
      logins.push(loginName);
      await admin.query(`GRANT ${roles[kind]} TO ${loginName}`);
      const target = new URL(url); target.username = loginName; target.password = password;
      const client = new pg.Client({ connectionString: target.href, options: `-c role=${roles[kind]}`, statement_timeout: 60000 });
      clients.push(client); await client.connect(); return client;
    }
    const ingest = await login('ingest'); const reviewer = await login('reviewer');
    const source = randomUUID(), orig = randomUUID(), extraction = randomUUID(), complement = randomUUID();
    const proof = randomUUID(), oldVehicle = randomUUID(), oldContext = randomUUID();
    const sha = hash('synthetic source'), extractionSha = hash('synthetic envelope');
    await db.query("INSERT INTO bronze.sources(id,source_key,kind,name,terms,retention_allowed) VALUES($1,'silver-fixture','local','Synthetic only','fixture terms',true)", [source]);
    for (const [id, kind, parent, media, digest] of [[orig, 'original', null, 'application/pdf', sha], [extraction, 'extraction', orig, 'application/json', extractionSha], [complement, 'original', null, 'text/plain', hash('complement')]]) {
      await ingest.query(`INSERT INTO bronze.artifacts(id,source_id,kind,parent_id,sha256,storage_path,media_type,byte_length,usage_terms,provenance_status,edition)
        VALUES($1::uuid,$2,$3,$4,$5,$1::text,$6,10,'fixture terms','documented','2013')`, [id, source, kind, parent, digest, media]);
    }
    await ingest.query("INSERT INTO bronze.evidence(id,artifact_id,locator_kind,locator,excerpt) VALUES($1,$2,'excerpt','synthetic identity and context','Synthetic fixture only')", [proof, complement]);
    // Reproduce the old permission hole using a real nonadmin ingestion login.
    await ingest.query("INSERT INTO silver.subjects(id,kind) VALUES($1,'vehicle')", [oldVehicle]);
    await ingest.query("INSERT INTO silver.vehicles(id,resolution_state,identity_evidence_id) VALUES($1,'resolved',$2)", [oldVehicle, proof]);
    await ingest.query("INSERT INTO silver.contexts(id,unit) VALUES($1,'km/l')", [oldContext]);
    await ingest.query(`INSERT INTO silver.observations(subject_id,field,context_id,state,original_value,normalized_value,evidence_id)
      VALUES($1,'fuel_consumption',$2,'confirmed','"10"','"10"',$3)`, [oldVehicle, oldContext, proof]);
    await reviewer.query("INSERT INTO gold.revisions(description) VALUES('Preserved pre-upgrade draft')");
    if (mode === 'upgrade') {
      await db.query(`GRANT SELECT ON ALL TABLES IN SCHEMA public TO ${roles.ingest}`);
      await importLegacyBaseline(ingest, { captureKey: 'before-silver' });
    }
    const preservedTables = ['silver.vehicles', 'silver.legacy_map', 'bronze.legacy_snapshots', 'gold.revisions', 'silver.observations',
      ...(mode === 'upgrade' ? ['public.usuarios', 'public.usuario_tipos_veiculo', 'public.perfis_condutor'] : [])];
    const snapshots = async () => {
      const captured = {};
      for (const table of preservedTables) captured[table] = await scalar(db, `SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),'[]') FROM ${table} t`);
      return captured;
    };
    const before = await snapshots();
    await migrate(names.at(-1));
    assert.deepEqual(await snapshots(), before);
    if (mode === 'upgrade') {
      const replay = await importLegacyBaseline(ingest, { captureKey: 'before-silver' }); assert.equal(replay.newVehicles, 0);
      const next = await importLegacyBaseline(ingest, { captureKey: 'after-silver' }); assert.equal(next.newVehicles, 0);
      assert.equal(await scalar(db, 'SELECT count(DISTINCT vehicle_id)::int FROM silver.legacy_map'), 2);
    }
    checks.push(`${mode}: migration preserves old rows and baseline`);
    await rejects(ingest, 'SELECT catalogo_ops.apply_silver_review($1)', ['{}'], /permission denied/, '42501');
    await rejects(reviewer, 'INSERT INTO silver.observations DEFAULT VALUES', [], /permission denied/, '42501');
    await rejects(ingest, 'INSERT INTO silver.candidate_batches DEFAULT VALUES', [], /permission denied/, '42501');
    await rejects(reviewer, 'UPDATE silver.vehicles SET model_year=2020', [], /permission denied/, '42501');
    const pending = randomUUID();
    await ingest.query("INSERT INTO silver.subjects(id,kind) VALUES($1,'vehicle')", [pending]);
    await rejects(ingest, "INSERT INTO silver.vehicles(id,resolution_state,identity_evidence_id) VALUES($1,'resolved',$2)", [pending, proof], /row-level security/, '42501');
    await ingest.query('INSERT INTO silver.vehicles(id) VALUES($1)', [pending]);
    await db.query(`GRANT INSERT ON silver.observations TO ${roles.ingest}`);
    await rejects(ingest, `INSERT INTO silver.observations(subject_id,field,context_id,state,evidence_id)
      VALUES($1,'fuel_consumption',$2,'pending',$3)`, [oldVehicle, oldContext, proof], /row-level security/, '42501');
    await db.query(`REVOKE INSERT ON silver.observations FROM ${roles.ingest}`);
    await ingest.query('RESET ROLE');
    assert.equal(await scalar(ingest, 'SELECT current_user'), roles.ingest);
    await rejects(ingest, 'SELECT catalogo_ops.apply_silver_review($1)', ['{}'], /permission denied/, '42501');
    await rejects(ingest, `SET ROLE ${roles.reviewer}`, [], /permission denied/, '42501');
    await ingest.query(`SET ROLE ${roles.ingest}`);
    for (const kind of ['api', 'publisher']) {
      const client = await login(kind);
      await rejects(client, 'SELECT * FROM silver.candidates', [], /permission denied/, '42501');
      await db.query(`GRANT USAGE ON SCHEMA silver TO ${roles[kind]}; GRANT SELECT ON silver.candidates TO ${roles[kind]}`);
      assert.equal(await scalar(client, 'SELECT count(*)::int FROM silver.candidates'), 0);
    }
    checks.push(`${mode}: dedicated roles, old bypass closed, RLS and RESET ROLE`);
    const keys = ['ethanolCity', 'ethanolHighway', 'gasolineCity', 'gasolineHighway'];
    const makeCandidate = (n, value = '10.25') => ({ id: hash(`row${n}`), locator: { pageNumber: 1, brandAnchorItemIndex: n },
      subjectId: null, canonicalIdentity: null, modelYear: null, canonicalPropulsion: null, identityStatus: 'pending_review', publicationStatus: 'pending_review',
      pilotRoute: null, diagnostics: [], fields: Object.fromEntries(keys.map((key, index) => [key, { key, text: value.replace('.', ','),
        value, readingState: 'parsed', diagnostics: [], evidence: { pageNumber: 1, itemIndexes: [index] },
        header: { pageNumber: 1, itemIndexes: [index], texts: ['Synthetic header'] },
        context: { unit: 'km/l', fuel: key.startsWith('ethanol') ? 'ethanol' : 'gasoline', scenario: key.endsWith('City') ? 'city' : 'highway',
          cycle: null, mode: null, testProtocolLabel: 'NBR7024', referenceFuelLabel: null, fuelGroup: null, applicabilityLabel: null },
        contextEvidence: {}, publicationStatus: 'pending_review', calculationEligible: false }])) });
    const candidates = [makeCandidate(0), makeCandidate(1, '11.75'), makeCandidate(2), makeCandidate(3)];
    const output = { schemaVersion: 1, adapter: { name: 'inmetro-pdf-candidates', version: '1' }, contractId: 'inmetro-pdf-text-candidates-v1',
      layoutId: 'inmetro-pdf-2013-23-v1', classification: 'supported_layout', publicationStatus: 'pending_review', diagnostics: [],
      extraction: { sourceSha256: sha, originalArtifactId: orig, canonicalResultSha256: hash('synthetic result'), rawSha256: hash('raw') },
      pages: [{ pageNumber: 1, items: keys.map((_, itemIndex) => ({ itemIndex })), rows: [], fields: {}, diagnostics: [] }],
      reconciliation: { candidates: candidates.length }, candidates };
    const identity = { stagingContractVersion: 1, extractionArtifactId: extraction, extractionArtifactSha256: extractionSha,
      canonicalResultSha256: output.extraction.canonicalResultSha256, adapterDescriptor: { name: 'inmetro-pdf-candidates', version: '1', contract: { fixture: true } }, layoutDescriptorSha256: hash('layout') };
    const batchKey = hash(canonicalJson(identity));
    async function lease() {
      const run = randomUUID(), task = randomUUID(), attempt = randomUUID(), token = randomUUID();
      await ingest.query("INSERT INTO catalogo_ops.runs(id,operation,idempotency_key,status) VALUES($1::uuid,'normalize',$1::text,'running')", [run]);
      await ingest.query(`INSERT INTO catalogo_ops.tasks(id,run_id,operation,idempotency_key,payload,status,lease_token,leased_until,attempt_count)
        VALUES($1,$2,'normalize',$3,$4,'running',$5,clock_timestamp()+interval '5 minutes',1)`, [task, run, batchKey, { batchKey, identity }, token]);
      await ingest.query("INSERT INTO catalogo_ops.attempts(id,task_id,attempt_number,status) VALUES($1,$2,1,'running')", [attempt, task]);
      return [task, attempt, token];
    }
    const sql = 'SELECT catalogo_ops.persist_candidate_batch($1,$2,$3,$4,$5,$6)';
    const l1 = await lease(), l2 = await lease();
    const args = (l, out = output, rows = out.candidates) => [...l, canonicalJson(identity), canonicalJson(out), JSON.stringify(rows.map(canonicalJson))];
    const subjectsBefore = await scalar(db, 'SELECT count(*) FROM silver.subjects');
    const parallelIngest = await login('ingest');
    const [saved, replay] = await Promise.all([transaction(ingest, sql, args(l1)), transaction(parallelIngest, sql, args(l2))]);
    assert.equal(saved.batchId, replay.batchId); assert.notEqual(saved.reused, replay.reused);
    assert.equal(await scalar(db, 'SELECT count(*) FROM silver.subjects'), subjectsBefore);
    const rows = (await ingest.query('SELECT * FROM silver.candidates ORDER BY ordinal')).rows;
    const report = await scalar(ingest, 'SELECT report FROM silver.candidate_batches WHERE id=$1', [saved.batchId]);
    assert.equal(canonicalJson({ ...report, candidates: rows.map((row) => row.payload) }), canonicalJson(output));
    await assert.rejects(transaction(ingest, sql, args(l1, { ...output, diagnostics: ['changed'] })), /CANDIDATE_CONFLICT/);
    await assert.rejects(transaction(ingest, sql, args(l1, output, [...candidates].reverse())), /CANDIDATE_INVALID_ROW/);
    await ingest.query("UPDATE catalogo_ops.tasks SET leased_until=clock_timestamp()-interval '1 second' WHERE id=$1", [l1[0]]);
    await assert.rejects(transaction(ingest, sql, args(l1)), /CANDIDATE_LEASE_REJECTED/);
    checks.push(`${mode}: concurrent staging, reconstruction, conflicts and expired lease`);

    const apply = (request) => transaction(reviewer, 'SELECT catalogo_ops.apply_silver_review($1)', [canonicalJson(request)]);
    const reviewRequest = (row = rows[0]) => ({ reviewKey: randomUUID(), candidateId: row.id, candidateSha256: row.candidate_sha256,
      policyVersion: 'inmetro-liquid-2013-v1', expectedPreviousReviewId: null, action: 'defer', reason: 'IDENTITY_EVIDENCE_REQUIRED', identity: null, fields: [] });
    const deferred = reviewRequest(); const def = await apply(deferred); assert.equal((await apply(deferred)).reviewId, def.reviewId);
    await assert.rejects(apply({ ...deferred, reason: 'altered' }), /SILVER_REVIEW_CONFLICT/);
    await assert.rejects(apply({ ...deferred, reviewKey: randomUUID() }), /SILVER_PROPOSAL_STALE/);
    const vehicleId = pending, familyId = randomUUID();
    async function identitySnapshot() {
      return { vehicleId, familyId, expectedVehicle: await scalar(db, 'SELECT to_jsonb(v) FROM silver.vehicles v WHERE id=$1', [vehicleId]),
        expectedFamily: (await db.query('SELECT to_jsonb(f) AS snapshot FROM silver.families f WHERE id=$1', [familyId])).rows[0]?.snapshot ?? null,
        attributes: { brandName: 'Synthetic', familyName: 'SQL fixture', versionName: 'Synthetic 1', modelYear: 2014, manufactureYear: null,
          powertrain: 'ICE', engineName: 'Synthetic engine', transmission: 'Synthetic manual', market: 'BR' },
        evidence: Object.fromEntries(['brandName', 'familyName', 'versionName', 'modelYear', 'powertrain', 'engineName', 'transmission', 'market'].map((key) => [key, [proof]])),
        reason: 'Explicit synthetic identity, never a real PDF association' };
    }
    function field(key = 'ethanolCity', value = '10.25', known = true) {
      const sourceContext = candidates[0].fields[key].context;
      const context = { unit: sourceContext.unit, fuel: sourceContext.fuel, scenario: sourceContext.scenario,
        cycle: known ? 'synthetic-cycle' : null, mode: known ? 'synthetic-mode' : null,
        qualifiers: { testProtocolLabel: 'NBR7024', referenceFuelLabel: known ? 'synthetic-fuel' : null, fuelGroup: null, applicabilityLabel: null, documentEdition: '2013' } };
      const contextEvidence = Object.fromEntries(Object.entries({ ...context, ...context.qualifiers }).filter(([key, value]) => key !== 'qualifiers' && value !== null).map(([key]) => [key, [proof]]));
      return { sourceFieldKey: key, decision: 'approve', reason: 'Synthetic review', state: 'confirmed', value, context, contextEvidence, comparedObservationIds: [] };
    }
    const approval = { ...reviewRequest(), expectedPreviousReviewId: def.reviewId, action: 'approve_fields', identity: await identitySnapshot(), fields: [field()] };
    await assert.rejects(apply({ ...approval, reviewKey: randomUUID(), identity: null }), /IDENTITY_EVIDENCE_REQUIRED/);
    const invalidIdentity = structuredClone(approval.identity); delete invalidIdentity.evidence.modelYear;
    await assert.rejects(apply({ ...approval, reviewKey: randomUUID(), identity: invalidIdentity }), /SILVER_EVIDENCE_REQUIRED/);
    await assert.rejects(apply({ ...approval, reviewKey: randomUUID(), identity: { ...approval.identity, reason: null } }), /IDENTITY_EVIDENCE_REQUIRED/);
    const grandchild = randomUUID(), grandchildProof = randomUUID();
    await ingest.query(`INSERT INTO bronze.artifacts(id,source_id,kind,parent_id,sha256,storage_path,media_type,byte_length,usage_terms,provenance_status)
      VALUES($1::uuid,$2,'derived',$3,$4,$1::text,'text/plain',10,'fixture terms','documented')`, [grandchild, source, extraction, hash('grandchild')]);
    await ingest.query("INSERT INTO bronze.evidence(id,artifact_id,locator_kind,locator) VALUES($1,$2,'excerpt','Same PDF through two parents')", [grandchildProof, grandchild]);
    const inheritedYear = structuredClone(approval.identity); inheritedYear.evidence.modelYear = [grandchildProof];
    await assert.rejects(apply({ ...approval, reviewKey: randomUUID(), identity: inheritedYear }), /SILVER_EVIDENCE_REQUIRED/);
    const inheritedCycle = field(); inheritedCycle.contextEvidence.cycle = [grandchildProof];
    await assert.rejects(apply({ ...approval, reviewKey: randomUUID(), fields: [inheritedCycle] }), /SILVER_EVIDENCE_REQUIRED/);
    // Failure after review/identity/first observation must roll back all writes.
    const counts = async () => scalar(db, `SELECT jsonb_build_array((SELECT count(*) FROM catalogo_ops.silver_reviews),
      (SELECT count(*) FROM silver.observations),(SELECT count(*) FROM bronze.evidence),(SELECT count(*) FROM silver.contexts))`);
    const beforeFailure = await counts();
    await assert.rejects(apply({ ...approval, reviewKey: randomUUID(), fields: [field(), { ...field('gasolineCity'), value: '0' }] }), /SILVER_VALUE_INVALID/);
    assert.deepEqual(await counts(), beforeFailure); assert.equal(await scalar(db, 'SELECT resolution_state FROM silver.vehicles WHERE id=$1', [vehicleId]), 'pending');
    const approved = await apply(approval); assert.equal(approved.observationIds.length, 1); assert.equal((await apply(approval)).reviewId, approved.reviewId);
    assert.equal(await scalar(db, 'SELECT actor FROM catalogo_ops.silver_reviews WHERE id=$1', [approved.reviewId]), reviewer.connectionParameters.user);
    const firstObservation = approved.observationIds[0];
    // A different ID for identical known context must not hide old evidence.
    // Lower UUID forces selection of the empty duplicate rather than the first
    // observation's context. Comparing only one context_id would fail this test.
    const duplicateContext = '00000000-0000-0000-0000-000000000001';
    await ingest.query(`INSERT INTO silver.contexts(id,unit,fuel,scenario,cycle,mode,qualifiers)
      SELECT $1,unit,fuel,scenario,cycle,mode,qualifiers FROM silver.contexts
      WHERE id=(SELECT context_id FROM silver.observations WHERE id=$2)`, [duplicateContext, firstObservation]);
    const conflicting = { ...reviewRequest(rows[1]), action: 'approve_fields', identity: await identitySnapshot(), fields: [{ ...field('ethanolCity', '11.75'), comparedObservationIds: [firstObservation] }] };
    const conflict = await apply(conflicting);
    assert.equal(await scalar(db, 'SELECT context_id FROM silver.observations WHERE id=$1', [conflict.observationIds[0]]), duplicateContext);
    assert.equal(await scalar(db, 'SELECT state FROM silver.observations WHERE id=$1', [conflict.observationIds[0]]), 'conflicting');
    const resolution = { ...reviewRequest(rows[1]), expectedPreviousReviewId: conflict.reviewId, action: 'resolve_conflict', identity: await identitySnapshot(),
      fields: [{ ...field(), decision: 'resolve_conflict', valueEvidenceIds: [proof], comparedObservationIds: [firstObservation, conflict.observationIds[0]] }] };
    const resolved = await apply(resolution);
    assert.equal(await scalar(db, 'SELECT state FROM silver.observations WHERE id=$1', [resolved.observationIds[0]]), 'confirmed');
    const correct = { ...reviewRequest(rows[1]), expectedPreviousReviewId: resolved.reviewId, action: 'correct_fields', identity: await identitySnapshot(),
      fields: [{ ...field('ethanolCity', '10.50'), decision: 'correct', valueEvidenceIds: [proof], supersedesId: resolved.observationIds[0], comparedObservationIds: resolved.observationIds }] };
    const corrected = await apply(correct);
    assert.equal(await scalar(db, 'SELECT supersedes_id FROM silver.observations WHERE id=$1', [corrected.observationIds[0]]), resolved.observationIds[0]);
    for (const row of rows.slice(2)) await apply({ ...reviewRequest(row), action: 'approve_fields', identity: await identitySnapshot(), fields: [field('gasolineCity', '10.25', false)] });
    assert.equal(await scalar(db, "SELECT count(DISTINCT context_id)::int FROM silver.observations WHERE subject_id=$1 AND context_id IN (SELECT id FROM silver.contexts WHERE scenario='city' AND fuel='gasoline')", [vehicleId]), 2);
    const immutable = await identitySnapshot(); immutable.attributes.versionName = 'different';
    await assert.rejects(apply({ ...reviewRequest(rows[1]), expectedPreviousReviewId: corrected.reviewId, action: 'approve_fields', identity: immutable, fields: [field()] }), /SILVER_IDENTITY_IMMUTABLE/);
    await db.query('UPDATE bronze.sources SET retention_allowed=false WHERE id=$1', [source]);
    await assert.rejects(apply({ ...reviewRequest(), expectedPreviousReviewId: approved.reviewId }), /retention is not authorized/);
    await assert.rejects(transaction(ingest, sql, args(l2)), /retention is not authorized/);
    await db.query('UPDATE bronze.sources SET retention_allowed=true WHERE id=$1', [source]);
    // Live lease before waiting, expired after source lock: rejected after wait.
    const waitingLease = await lease();
    await ingest.query("UPDATE catalogo_ops.tasks SET leased_until=clock_timestamp()+interval '100 milliseconds' WHERE id=$1", [waitingLease[0]]);
    await db.query('BEGIN'); await db.query('SELECT id FROM bronze.sources WHERE id=$1 FOR UPDATE', [source]);
    const waiting = assert.rejects(transaction(ingest, sql, args(waitingLease)), /CANDIDATE_LEASE_REJECTED/);
    await new Promise((resolve) => setTimeout(resolve, 200));
    await db.query('COMMIT'); await waiting;
    for (const role of ['anon', 'authenticated', 'service_role']) {
      assert.equal(await scalar(db, 'SELECT has_table_privilege($1,\'silver.candidates\',\'SELECT\')', [role]), false);
      assert.equal(await scalar(db, "SELECT has_function_privilege($1,'catalogo_ops.apply_silver_review(text)','EXECUTE')", [role]), false);
    }
    checks.push(`${mode}: original evidence allowed, descendant evidence rejected, semantic duplicate contexts, null reason rollback, lease after lock wait`);
    assert.equal(await scalar(db, 'SELECT count(*)::int FROM gold.revisions'), 1);
    assert.equal(await scalar(db, 'SELECT count(*)::int FROM gold.vehicles'), 0);
    checks.push(`${mode}: defer, promotion, rollback, actor, conflicts, resolution, correction, unknown contexts, source revocation`);
    process.stdout.write(JSON.stringify({ mode, checks: checks.filter((check) => check.startsWith(mode)), status: 'PASS' }) + '\n');
  } finally {
    await Promise.allSettled(clients.map((client) => client.end()));
    if (db) await db.end();
    await admin.query(`DROP DATABASE ${database} WITH (FORCE)`);
    for (const role of [...logins, ...Object.values(roles)]) await admin.query(`DROP ROLE IF EXISTS ${role}`);
  }
}

try {
  await fixture('empty');
  await fixture('upgrade');
  assert.deepEqual((await admin.query('SELECT version FROM supabase_migrations.schema_migrations ORDER BY version')).rows, principalBefore);
  assert.deepEqual(await Promise.all(names.slice(0, 4).map(async (name) => hash(await readFile(new URL(name, migrationDir), 'utf8')))), originals);
  process.stdout.write(JSON.stringify({ at: new Date().toISOString(), target: 'disposable databases on loopback:15422', status: 'PASS', checks: checks.length,
    principalMigrations: principalBefore.length, originalMigrationFiles: 'unchanged', temporaryDatabasesAndRoles: 'removed', externalCalls: 0 }) + '\n');
} finally { await admin.end(); }
