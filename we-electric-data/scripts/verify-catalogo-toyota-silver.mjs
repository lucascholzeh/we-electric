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
import { canonicalJson, candidateHash, uuidSchema, TOYOTA_POLICY_VERSION } from '../src/catalogo/candidates/contract.js';
import { toyotaFixture } from './fixtures/toyota.mjs';
import * as operations from '../src/catalogo/operations.js';

process.env.WE_ENV = 'local';
assert.equal(new URL(assertLocalUrl(LOCAL_DATABASE_URL, 'DATABASE_URL')).port, '15422');
const admin = new pg.Client({ connectionString: LOCAL_DATABASE_URL, options:'-c default_transaction_read_only=on', connectionTimeoutMillis: 5000 });
const management = new pg.Client({ connectionString: new URL("/template1",LOCAL_DATABASE_URL).href, connectionTimeoutMillis: 5000 });
const databases = [], connections = [], checks = [];
const directory = new URL('../supabase/migrations/', import.meta.url);
const names = (await readdir(directory)).filter((name) => /^\d{14}_[a-z0-9_]+\.sql$/u.test(name)).sort();
assert.equal(names.length, 14); assert.match(names.at(-1), /_catalogo_toyota_silver.sql$/u);
const migrationHashes = await Promise.all(names.map(async (name) => candidateHash(await readFile(new URL(name, directory)))));
const scalar = async (client, sql, parameters = []) => Object.values((await client.query(sql, parameters)).rows[0])[0];
const coreTables = ['storage.objects','storage.buckets','auth.users','supabase_migrations.schema_migrations'];
async function fingerprint(client,table) {
  const { rows:[row] }=await client.query(`SELECT count(*)::int AS count,encode(sha256(convert_to(coalesce(string_agg(digest,'' ORDER BY digest),''),'UTF8')),'hex') AS sha256
    FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS digest FROM ${table} t) hashes`);
  return row;
}
async function snapshot() {
  const tables={};
  for(const table of coreTables) tables[table]=await fingerprint(admin,table);
  return {tables,migrations:(await admin.query('SELECT version FROM supabase_migrations.schema_migrations ORDER BY version')).rows,
    roles:(await admin.query("SELECT rolname,rolsuper,rolinherit,rolcreaterole,rolcreatedb,rolcanlogin,rolbypassrls,rolconfig FROM pg_roles WHERE rolname LIKE 'catalogo_%' ORDER BY rolname")).rows};
}
const check = async (name, callback) => { await callback(); checks.push(name); process.stdout.write(`PASS ${name}\n`); };
async function migrate(client, name) {
  let sql = await readFile(new URL(name, directory), 'utf8');
  if (name.endsWith('_catalogo_foundation.sql')) sql = sql.replace(/DO \$\$[\s\S]*?END \$\$;/u, '-- Reuse unchanged existing cluster roles.');
  await client.query('BEGIN');
  try { await client.query(sql); await client.query('COMMIT'); } catch (error) { await client.query('ROLLBACK'); throw error; }
}
async function disposable(mode, count) {
  const name = `catalogo_toyota_${mode}_${randomBytes(6).toString('hex')}`;
  assert.match(name, /^catalogo_toyota_(empty|upgrade)_[a-f0-9]{12}$/u);
  await management.query(`CREATE DATABASE ${name}`); databases.push(name);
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
const evidence = new URL(`../../.catalogo-local/toyota-silver/verification-cycle1-${Date.now()}.json`, import.meta.url);
await mkdir(new URL('.', evidence), { recursive: true });
const nativeFetch = globalThis.fetch;
let before, failure, forbiddenCalls = 0;
globalThis.fetch = async () => { forbiddenCalls++; throw new Error('External transport forbidden'); };
try {
  await admin.connect(); await management.connect();
  const tableList = (await admin.query(`SELECT schemaname || '.' || tablename AS name FROM pg_tables
    WHERE schemaname IN ('bronze','silver','gold','catalogo_ops') ORDER BY schemaname,tablename`)).rows.map((r) => r.name);
  for (const name of tableList) assert.match(name, /^(bronze|silver|gold|catalogo_ops)\.[a-z_0-9]+$/u);
  coreTables.push(...tableList);
  before = await snapshot();
  assert.equal(before.migrations.length, 13);
  assert.deepEqual(before.migrations, names.slice(0, 13).map((n) => ({ version: n.slice(0, 14) })));
  await check('empty-14-migrations-no-principal-UUIDs-private-helpers-and-dispatchers', async () => {
    const { client } = await disposable('empty', 14);
    assert.equal(await scalar(client, 'SELECT count(*)::int FROM bronze.artifacts'), 0);
    const sql = await readFile(new URL(names.at(-1), directory), 'utf8');
    assert(!/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}/u.test(sql)); assert(!/ALTER FUNCTION[\s\S]*RENAME/u.test(sql));
    const helpers = (await client.query(`SELECT p.oid::regprocedure::text AS signature,p.proconfig FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='catalogo_ops' AND p.proname LIKE '%toyota%'`)).rows;
    assert.equal(helpers.length, 7);
    assert(helpers.some((h) => h.signature === 'catalogo_ops.silver_toyota_uuid(jsonb)'));
    assert(helpers.some((h) => h.signature === 'catalogo_ops.silver_toyota_text(jsonb,integer)'));
    for (const h of helpers) {
      assert(h.proconfig.some((v) => ['search_path=', 'search_path=""'].includes(v)));
      for (const role of ['anon','authenticated','service_role','catalogo_api','catalogo_publisher','catalogo_ingest','catalogo_reviewer'])
        assert.equal(await scalar(client, "SELECT has_function_privilege($1,$2,'EXECUTE')", [role,h.signature]), false);
    }
  });
  const { client: db, name } = await disposable('upgrade', 13);
  const ingest = await rolePool('ingest', name), reviewer = await rolePool('reviewer', name);
  const repository = new CandidateRepository(ingest), reviews = new SilverReviewRepository(reviewer);
  const restored = {};
  await check('restore-13-existing-rows-and-compare-all-table-fingerprints-after-upgrade', async () => {
    assert.match(await scalar(db, 'SELECT current_database()'), /^catalogo_toyota_upgrade_[a-f0-9]{12}$/u);
    await db.query('BEGIN');
    try {
      // A logical restore of completed append-only operations, confined to the new disposable database.
      await db.query("SET LOCAL session_replication_role='replica'");
      for (const table of tableList) {
        const cols = (await db.query("SELECT attname FROM pg_attribute WHERE attrelid=$1::regclass AND attnum>0 AND NOT attisdropped AND attgenerated='' ORDER BY attnum", [table])).rows.map((r) => r.attname);
        for (const c of cols) assert.match(c, /^[a-z_0-9]+$/u);
        const quoted = cols.map((c) => '"'+c+'"').join(',');
        const rows = (await admin.query(`SELECT to_jsonb(t)::text AS value FROM ${table} t`)).rows;
        await db.query(`DELETE FROM ${table}`);
        for (let i=0; i<rows.length; i+=100) {
          const data = '['+rows.slice(i,i+100).map((r) => r.value).join(',')+']';
          await db.query(`INSERT INTO ${table}(${quoted}) OVERRIDING SYSTEM VALUE SELECT ${quoted} FROM jsonb_populate_recordset(NULL::${table},$1::jsonb)`,[data]);
        }
      }
      await db.query('COMMIT');
    } catch (error) { await db.query('ROLLBACK'); throw error; }
    for (const table of tableList) { restored[table]=await fingerprint(db,table); assert.deepEqual(restored[table],before.tables[table],table); }
    const privileges = () => db.query(`SELECT p.oid::regprocedure::text AS signature,p.proacl FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='catalogo_ops' AND p.proname IN ('persist_candidate_batch','apply_silver_review','record_firecrawl_pdf','lock_response_authorization') ORDER BY p.proname`).then((r)=>r.rows);
    const previousGrants=await privileges();
    await migrate(db,names.at(-1)); assert.deepEqual(await privileges(),previousGrants);
    for (const table of tableList) assert.deepEqual(await fingerprint(db,table),restored[table],table);
  });
  const f=await toyotaFixture(), storage={ get: async ({ path, sha256 })=>{
    const bytes=f.objects.get(path); assert(Buffer.isBuffer(bytes)); assert.equal(candidateHash(bytes),sha256); return bytes;
  } };
  const runtime=createCandidateRuntime({pool:ingest,storage,candidateRepository:repository,silverReviewRepository:reviews});
  const prep=await prepareCandidateBatch({extractionArtifactId:f.extraction.id,repository,storage});
  async function newTask(leaseMs=300000) {
    const run=await operations.createRun(ingest,{operation:'normalize',idempotencyKey:randomUUID()});
    await operations.enqueue(ingest,{runId:run.id,operation:'normalize',idempotencyKey:prep.batchKey,payload:{batchKey:prep.batchKey,identity:prep.identity}});
    return operations.claimTask(ingest,{runId:run.id,workerId:'toyota-offline',leaseMs});
  }
  const state = async () => Object.fromEntries(await Promise.all(['silver.candidate_batches','silver.candidates','bronze.evidence',
    'silver.subjects','silver.families','silver.vehicles','silver.contexts','silver.observations','catalogo_ops.silver_reviews','catalogo_ops.silver_review_fields']
    .map(async (table)=>[table,await scalar(db,`SELECT count(*)::int FROM ${table}`)])));
  const directReview = async (proposal) => {
    const client=await reviewer.connect();
    try { await client.query('BEGIN'); await client.query("SET LOCAL statement_timeout='60s'");
      const result=await scalar(client,'SELECT catalogo_ops.apply_silver_review($1)',[canonicalJson(proposal)]);
      await client.query('COMMIT'); return result;
    } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
  };
  await check('direct-candidate-forgery-and-late-insert-rollback',async()=>{
    const prior=await state();
    for (const mutate of [(v)=>{v.output.candidates[0].fields.thermalPower.value='173';},(v)=>{v.identity.adapterDescriptor.contract.source.grantId=randomUUID();},
      (v)=>{v.output.candidates.reverse();},(v)=>{v.identity.adapterDescriptor.name='manufacturer-pdf-candidates';}]) {
      const v=structuredClone({identity:prep.identity,output:prep.output}); mutate(v);
      await assert.rejects(repository.persistBatch({lease:await newTask(),...v}));
    }
    await db.query("CREATE FUNCTION catalogo_ops.test_toyota_late() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.ordinal=3 THEN RAISE EXCEPTION 'TEST_LATE_BATCH'; END IF; RETURN NEW; END $$; CREATE TRIGGER test_late BEFORE INSERT ON silver.candidates FOR EACH ROW EXECUTE FUNCTION catalogo_ops.test_toyota_late()");
    try { await assert.rejects(repository.persistBatch({lease:await newTask(),...prep}),/TEST_LATE_BATCH/u); }
    finally { await db.query('DROP TRIGGER test_late ON silver.candidates; DROP FUNCTION catalogo_ops.test_toyota_late()'); }
    assert.deepEqual(await state(),prior);
  });
  let batch, candidates, proposals;
  await check('restricted-runtime-concurrent-normalizers-canonical-replay-and-four-CLI-candidates',async()=>{
    const runs=await Promise.all([0,1].map(()=>runtime.enqueueCandidates({extractionArtifactId:f.extraction.id,runKey:randomUUID()})));
    const outputs=await Promise.all(runs.map(({runId})=>runtime.candidatesAll({runId,limit:1})));
    const items=outputs.map((o)=>o.results[0]); assert(items.every((i)=>i.status==='succeeded'),JSON.stringify(items));
    assert.equal(items[0].batchId,items[1].batchId); assert.equal(items.filter((r)=>r.reused).length,1); batch=items[0].batchId;
    candidates=(await db.query('SELECT * FROM silver.candidates WHERE batch_id=$1 ORDER BY ordinal',[batch])).rows;
    assert.equal(candidates.length,4);
    const familyId=randomUUID();
    proposals=await Promise.all(candidates.map(async(row)=>{
      const shown=await runtime.candidateShow({candidateId:row.id});
      assert.equal(shown.fieldCount,129); assert.equal(shown.promotableFieldCount,8); assert.deepEqual(shown.policyVersions,[TOYOTA_POLICY_VERSION]);
      return {candidateId:row.id,candidateSha256:row.candidate_sha256,reviewKey:randomUUID(),policyVersion:TOYOTA_POLICY_VERSION,
        expectedPreviousReviewId:null,action:'approve_fields',reason:'Review MY26 and BR with the specific edition and column',
        identity:{vehicleId:randomUUID(),familyId,expectedFamily:null,expectedVehicle:null,attributes:shown.proposedIdentity,
          evidence:shown.identityEvidenceSuggestions,reason:'Joint manufacturer, market, version, engine and transmission evidence'},
        fields:Object.entries(row.payload.fields).map(([sourceFieldKey,field])=>field.promotion==='numeric'
          ? {sourceFieldKey,decision:'approve',value:field.value,state:'confirmed',context:field.context,contextEvidence:shown.contextEvidenceSuggestions[sourceFieldKey],
            reason:'Exact source value, unit, and context',comparedObservationIds:[]}
          : {sourceFieldKey,decision:'defer',reason:'Documentary cell retained'})};
    }));
  });
  await check('lease-expiration-during-lock-and-cancelled-normalization-reject-reuse',async()=>{
    const prior=await state();
    await db.query('BEGIN');
    try {
      await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,743923))',[prep.batchKey]);
      const lease=await newTask(1000), pending=assert.rejects(repository.persistBatch({lease,...prep}),/LEASE|lease/u);
      await new Promise((resolve)=>setTimeout(resolve,1250)); await db.query('COMMIT'); await pending;
    } finally { await db.query('ROLLBACK'); }
    const lease=await newTask(); await db.query("UPDATE catalogo_ops.runs SET status='cancelled' WHERE id=$1",[lease.task.run_id]);
    await assert.rejects(repository.persistBatch({lease,...prep})); assert.deepEqual(await state(),prior);
  });
  await check('SQL-direct-and-review-check-reject-cross-version-year-market-fuel-unit-context-and-forged-claims',async()=>{
    const previous=await state();
    for(const mutate of [(r)=>{r.identity.attributes.modelYear=2023;},(r)=>{r.identity.attributes.versionName='XRV Hybrid';},
      (r)=>{r.identity.evidence.market=proposals[1].identity.evidence.market;},(r)=>{r.identity.attributes.transmission=proposals[2].identity.attributes.transmission;},
      (r)=>{r.identity.evidence.modelYear=[randomUUID()];},(r)=>{r.identity.attributes.market='US';},
      (r,field)=>{field.value='173';},(r,field)=>{field.context.unit='kW';},(r,field)=>{field.context.fuel='gasoline';},
      (r,field)=>{field.context.qualifiers.fuelCondition=null;},(r,field)=>{field.contextEvidence.fuel=proposals[1].fields.find((v)=>v.sourceFieldKey==='thermalPower').contextEvidence.fuel;},
      (r,field)=>{field.sourceFieldKey='electricPower';},(r)=>{r.policyVersion='byd-manufacturer-documentary-v1';}]) {
      const q=structuredClone(proposals[0]); mutate(q,q.fields.find((v)=>v.sourceFieldKey==='thermalPower'));
      await assert.rejects(runtime.reviewCheck({proposal:q})); await assert.rejects(directReview(q));
    }
    assert.deepEqual(await state(),previous);
  });
  await check('Toyota-UUID-and-trim-lexical-parity-direct-SQL-rejections-rollback',async()=>{
    const previous=await state(), uuid=randomUUID();
    const invalidIds=[uuid.replaceAll('-',''),`{${uuid}}`,null,7,true,[],{},'FFFFFFFF-FFFF-FFFF-FFFF-FFFFFFFFFFFF',
      '11111111-1111-9111-8111-111111111111','11111111-1111-4111-7111-111111111111'];
    const validIds=[uuid,uuid.toUpperCase(),'00000000-0000-0000-0000-000000000000','ffffffff-ffff-ffff-ffff-ffffffffffff',
      '11111111-1111-8111-8111-111111111111'];
    assert.equal(await scalar(db,`SELECT bool_and(catalogo_ops.silver_toyota_uuid(value) IS NOT DISTINCT FROM expected)
      FROM (SELECT e->'value' AS value,(e->>'expected')::boolean AS expected
        FROM jsonb_array_elements($1::jsonb) e) r`,
    [JSON.stringify([...invalidIds,...validIds].map((value)=>({value,expected:uuidSchema.safeParse(value).success})))]),true);
    for(const path of [['candidateId'],['expectedPreviousReviewId'],['identity','vehicleId'],['identity','familyId']]) {
      for(const value of invalidIds.filter((v)=>v!==null||path[0]!=='expectedPreviousReviewId')) {
        const q=structuredClone(proposals[0]); let target=q; for(const key of path.slice(0,-1)) target=target[key]; target[path.at(-1)]=value;
        await assert.rejects(runtime.reviewCheck({proposal:q}),/INVALID_REVIEW_PROPOSAL/u);
        await assert.rejects(directReview(q),/SILVER_INVALID_REQUEST|IDENTITY_EVIDENCE_REQUIRED/u);
        assert.deepEqual(await state(),previous);
      }
    }
    const whitespace=['\t','\n','\u00a0','\ufeff'];
    for(const value of whitespace) for(const path of [['reason'],['reviewKey'],['identity','reason'],['fields',0,'reason'],['fields',4,'reason']]) {
      const q=structuredClone(proposals[0]); let target=q; for(const key of path.slice(0,-1)) target=target[key]; target[path.at(-1)]=value;
      await assert.rejects(runtime.reviewCheck({proposal:q}),/INVALID_REVIEW_PROPOSAL/u);
      await assert.rejects(directReview(q),/SILVER_INVALID_REQUEST|IDENTITY_EVIDENCE_REQUIRED|SILVER_FIELD_INVALID/u);
      assert.deepEqual(await state(),previous);
    }
    const texts=[...whitespace,'\u0085','\u180e','x'.repeat(200),'😀'.repeat(100),'😀'.repeat(101),null,23,true];
    assert.equal(await scalar(db,`SELECT bool_and(catalogo_ops.silver_toyota_text(value,200) IS NOT DISTINCT FROM expected)
      FROM (SELECT e->'value' AS value,(e->>'expected')::boolean AS expected
        FROM jsonb_array_elements($1::jsonb) e) r`,
    [JSON.stringify(texts.map((value)=>({value,expected:typeof value==='string'&&value.trim().length>=1&&value.trim().length<=200})))]),true);
  });
  await check('late-review-failure-rolls-back-new-evidence-subjects-contexts-observations-and-decisions',async()=>{
    const prior=await state();
    await db.query("CREATE FUNCTION catalogo_ops.test_toyota_field() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.source_field_key='wheelbase' THEN RAISE EXCEPTION 'TEST_LATE_FIELD'; END IF; RETURN NEW; END $$; CREATE TRIGGER test_late BEFORE INSERT ON catalogo_ops.silver_review_fields FOR EACH ROW EXECUTE FUNCTION catalogo_ops.test_toyota_field()");
    try { await assert.rejects(runtime.reviewApply({proposal:proposals[0]}),/TEST_LATE_FIELD/u); }
    finally { await db.query('DROP TRIGGER test_late ON catalogo_ops.silver_review_fields; DROP FUNCTION catalogo_ops.test_toyota_field()'); }
    assert.deepEqual(await state(),prior);
  });
  await check('concurrent-SQL-and-runtime-review-four-identities-one-family-32-confirmed-484-deferred',async()=>{
    for (const [i,proposal] of proposals.entries()) {
      const {family}=await reviews.getIdentitySnapshot(proposal.identity); proposal.identity.expectedFamily=family;
      const prior=await state(); await runtime.reviewCheck({proposal}); assert.deepEqual(await state(),prior);
      // Host checks the same immutable inputs independently. Race only the two atomic applies.
      const results = i===0 ? await Promise.all([directReview(proposal),reviews.applyReview({proposal})]) : [await runtime.reviewApply({proposal}),await directReview(proposal)];
      assert.equal(results[0].reviewId,results[1].reviewId); assert.equal(results.filter((r)=>r.reused).length,1); assert.equal(results[0].observationIds.length,8);
      assert.deepEqual(results[0].observationIds,results[1].observationIds);
      const replay=await runtime.reviewApply({proposal}); assert(replay.reused); assert.equal(replay.reviewId,results[0].reviewId);
      const another={...proposal,reviewKey:randomUUID()}; await assert.rejects(directReview(another),/STALE/u);
    }
    const now=await state();
    for(const [table,n] of [['silver.vehicles',4],['silver.families',1],['silver.observations',32],['silver.contexts',32],['catalogo_ops.silver_review_fields',516],['catalogo_ops.silver_reviews',4]])
      assert.equal(now[table]-restored[table].count,n,table);
    const rows=(await db.query(`SELECT v.version_name,v.model_year,v.market,v.generation_id,o.field,o.normalized_value,c.unit,c.fuel,c.qualifiers,ev.artifact_id
      FROM silver.observations o JOIN silver.vehicles v ON v.id=o.subject_id JOIN silver.contexts c ON c.id=o.context_id
      JOIN bronze.evidence ev ON ev.id=o.evidence_id WHERE o.subject_id=ANY($1::uuid[]) AND o.state='confirmed'`,[proposals.map((r)=>r.identity.vehicleId)])).rows;
    assert.equal(rows.length,32);
    for (const [i,r] of candidates.entries()) for (const [key,field] of Object.entries(r.payload.fields).filter(([,v])=>v.promotion==='numeric')) {
      const row=rows.find((o)=>o.version_name===proposals[i].identity.attributes.versionName && o.field===field.domain);
      assert(row); assert.equal(row.market,'BR'); assert.equal(row.model_year,2026); assert.equal(row.generation_id,null);
      assert.equal(row.normalized_value,field.value); assert.equal(row.unit,field.context.unit); assert.equal(row.fuel,field.context.fuel);
      assert.deepEqual(row.qualifiers,{...field.context.qualifiers,_candidateId:r.id,_sourceFieldKey:key}); assert.equal(row.artifact_id,f.extraction.id);
    }
    const counts=(await db.query(`SELECT f.decision,count(*)::int AS n FROM catalogo_ops.silver_review_fields f JOIN catalogo_ops.silver_reviews r ON r.id=f.review_id
      WHERE r.candidate_id=ANY($1::uuid[]) GROUP BY f.decision ORDER BY f.decision`,[candidates.map((r)=>r.id)])).rows;
    assert.deepEqual(counts,[{decision:'approve',n:32},{decision:'defer',n:484}]);
  });
  await check('intent-taskId-drift-is-rejected-by-the-existing-table-CHECK',async()=>{
    const previous=await state(); await db.query('BEGIN');
    try {
      await db.query("SET LOCAL session_replication_role='replica'");
      await assert.rejects(db.query("UPDATE bronze.acquisition_intents SET record=jsonb_set(record,'{taskId}',to_jsonb(gen_random_uuid()::text)) WHERE idempotency_key=$1",
        [f.intent.idempotency_key]),(error)=>error.code==='23514'&&error.constraint==='acquisition_intents_check1');
    } finally { await db.query('ROLLBACK'); }
    assert.deepEqual(await state(),previous);
  });
  await check('authorization-revocation-C2-request-lineage-source-retention-and-creation-cancellation-block-replay',async()=>{
    const previous=await state();
    const external=await db.query('SELECT run_id FROM silver.candidate_batches WHERE id=$1',[batch]);
    const attempts=[
      ['catalogo_ops.response_authorizations','revoked_at','clock_timestamp()',f.grant.id],
      ['catalogo_ops.paid_requests','context',"context - 'request'",f.reservation.id,'reservation_id'],
      ['bronze.sources','retention_allowed','false',f.source.id],
      ['bronze.sources','terms',"'Different test terms'",f.provider.id],
      ['bronze.acquisition_intents','record',"jsonb_set(record,'{http,statusCode}','201'::jsonb)",f.intent.idempotency_key,'idempotency_key'],
      ['bronze.firecrawl_pdf_derivations','manifest',"manifest - 'target'",f.derivation.bridge_key,'bridge_key'],
      ...[...new Set([f.response.run_id,f.original.run_id,f.extraction.run_id,external.rows[0].run_id])].map((id)=>['catalogo_ops.runs','status',"'cancelled'",id])
    ];
    // Fault injection only in the disposable owner connection; all calls under test use real ingest/reviewer logins.
    for (const [table,column,expression,id,pk='id'] of attempts) {
      const old=await scalar(db,`SELECT to_jsonb(t)->$2::text FROM ${table} t WHERE ${pk}=$1`,[id,column]);
      async function change(restore) {
        await db.query('BEGIN');
        try { await db.query("SET LOCAL session_replication_role='replica'");
          if (restore) await db.query(`UPDATE ${table} SET ${column}=(jsonb_populate_record(NULL::${table},$2::jsonb)).${column} WHERE ${pk}=$1`,[id,JSON.stringify({[column]:old})]);
          else await db.query(`UPDATE ${table} SET ${column}=${expression} WHERE ${pk}=$1`,[id]);
          await db.query('COMMIT');
        } catch(error){await db.query('ROLLBACK');throw error;}
      }
      try { await change(false); await assert.rejects(runtime.reviewCheck({proposal:proposals[0]})); await assert.rejects(directReview(proposals[0]));
        await assert.rejects(repository.persistBatch({lease:await newTask(),...prep})); }
      finally { await change(true); }
    }
    assert.deepEqual(await state(),previous);
  });
  await check('legacy-policy-replay-ACLs-real-roles-and-public-RLS',async()=>{
    const old=(await db.query(`SELECT DISTINCT ON (policy_version) request,id FROM catalogo_ops.silver_reviews WHERE policy_version<>$1 ORDER BY policy_version,id`,[TOYOTA_POLICY_VERSION])).rows;
    for (const r of old) { const replay=await directReview(r.request); assert.equal(replay.reviewId,r.id); assert(replay.reused); }
    assert(old.some((r)=>r.request.policyVersion==='byd-manufacturer-documentary-v1')); assert(old.some((r)=>r.request.policyVersion==='manufacturer-technical-pdf-v1'));
    for(const role of ['anon','authenticated','service_role','catalogo_api','catalogo_publisher'])
      for(const table of ['silver.candidates','silver.candidate_batches','catalogo_ops.silver_reviews','catalogo_ops.silver_review_fields'])
        assert.equal(await scalar(db,"SELECT has_table_privilege($1,$2,'SELECT')",[role,table]),false);
    await assert.rejects(ingest.query("SELECT catalogo_ops.apply_silver_review('{}')")); await assert.rejects(reviewer.query('INSERT INTO silver.observations DEFAULT VALUES'));
    await db.query('BEGIN'); try { await db.query('GRANT USAGE ON SCHEMA silver TO anon; GRANT SELECT ON silver.candidates TO anon; SET LOCAL ROLE anon');
      assert.equal(await scalar(db,'SELECT count(*)::int FROM silver.candidates'),0); } finally { await db.query('ROLLBACK'); }
    for (const table of tableList.filter((t)=>t.startsWith('gold.')||t.includes('legacy')||t.includes('paid_')||t.includes('credit_')||t==='bronze.artifacts'))
      assert.deepEqual(await fingerprint(db,table),restored[table],table);
  });
} catch (error) { failure = error; }
finally {
  try {
    for (const connection of connections.reverse()) await connection.end();
    for (const database of databases.reverse()) {
      assert.match(database,/^catalogo_toyota_(empty|upgrade)_[a-f0-9]{12}$/u);
      await management.query(`DROP DATABASE ${database} WITH (FORCE)`);
      assert.equal(await scalar(management,'SELECT count(*)::int FROM pg_database WHERE datname=$1',[database]),0);
    }
    if (before) assert.deepEqual(await snapshot(),before);
    assert.deepEqual(await Promise.all(names.map(async(n)=>candidateHash(await readFile(new URL(n,directory))))),migrationHashes);
    assert.equal(forbiddenCalls,0);
  } catch (error) { failure ??=error; }
  finally { await admin.end(); await management.end(); globalThis.fetch=nativeFetch; }
}
const report={passed:!failure,verifiedAt:new Date().toISOString(),checks,migrationHashes,principalBefore:before,
  paidCalls:0,downloads:0,parserCalls:0,forbiddenCalls,...(failure?{errorCode:failure.code??failure.name,message:failure.message}:{candidates:4,vehicles:4,observations:32,decisions:516})};
await writeFile(evidence,JSON.stringify(report,null,2)+'\n');
if(failure)throw failure;
console.log(JSON.stringify({passed:true,checks:checks.length,observations:32,decisions:516}));
