// One integrated, exclusively local proof. Never runs a parser or paid connector.
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile, readdir, mkdir, writeFile, realpath, rename, lstat, copyFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import pg from 'pg';
import { parse } from 'dotenv';
import { LOCAL_DATABASE_URL, LOCAL_SUPABASE_URL, assertLocalUrl } from '../src/localSafety.js';
import { loadLocalRoleOptions } from '../src/catalogo/localRoles.js';
import { PrivateLocalStorage } from '../src/catalogo/privateStorage.js';
import { CandidateRepository } from '../src/catalogo/candidateRepository.js';
import { SilverReviewRepository } from '../src/catalogo/silverReviewRepository.js';
import { ExtractionRepository } from '../src/catalogo/extractionRepository.js';
import { LocalWorkbookRepository } from '../src/catalogo/localWorkbookRepository.js';
import { createCatalogRuntime } from '../src/catalogo/runtime.js';
import { prepareCandidateBatch } from '../src/catalogo/candidates/persist.js';
import { checkSilverReview, applySilverReview } from '../src/catalogo/candidates/review.js';
import { canonicalJson, candidateHash, candidateIdentity, POLICY_VERSION, NUMERIC_POLICY_VERSION, WORKBOOK_POLICY_VERSION } from '../src/catalogo/candidates/contract.js';
import { loadLocalWorkbookDescriptor, WORKBOOK_SOURCE_KEY, WORKBOOK_TERMS, WORKBOOK_DESCRIPTOR_SHA256,
  depositLocalWorkbook, workbookDepositPayload, readLocalWorkbookInputs } from '../src/catalogo/localWorkbookDeposit.js';
import * as queue from '../src/catalogo/operations.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const evidenceDir = new URL('../../.catalogo-local/local-workbooks/', import.meta.url);
assert.equal(new URL(assertLocalUrl(LOCAL_DATABASE_URL, 'DATABASE_URL')).port, '15422');
assert.equal(new URL(LOCAL_DATABASE_URL).pathname, '/postgres');
assert.equal(new URL(assertLocalUrl(LOCAL_SUPABASE_URL, 'SUPABASE_URL')).port, '15421');
const admin = new pg.Client({ connectionString: LOCAL_DATABASE_URL, connectionTimeoutMillis: 5000 });
const migrationsDir = new URL('../supabase/migrations/', import.meta.url);
const names = (await readdir(migrationsDir)).filter((n) => /^\d{14}_[a-z0-9_]+\.sql$/.test(n)).sort();
assert.equal(names.length, 7); assert.equal(names.at(-1), '20261112180117_catalogo_local_workbooks.sql');
const migrationHashes = await Promise.all(names.map(async (n) => candidateHash(await readFile(new URL(n, migrationsDir)))));
const databases = [], connections = [], uploaded = new Set(), fixturePaths = [], checks = [];
const fixtureRoot = path.resolve(root,'.catalogo-local/local-workbooks',`inputs-${randomBytes(6).toString('hex')}`);
function guardFixture(target) {
  const allowed=path.resolve(root,'.catalogo-local/local-workbooks');
  assert.equal(path.dirname(target),allowed); assert.match(path.basename(target),/^inputs-[a-f0-9]{12}(?:-unavailable)?$/);
  assert(!path.relative(root,target).startsWith('..'));
}
guardFixture(fixtureRoot);
const scalar = async (pool, sql, params = []) => Object.values((await pool.query(sql, params)).rows[0])[0];
const check = async (name, fn) => { await fn(); checks.push(name); process.stdout.write(`PASS ${name}\n`); };
const snapshot = async () => ({
  migrations: (await admin.query('SELECT version FROM supabase_migrations.schema_migrations ORDER BY version')).rows,
  counts: await scalar(admin, `SELECT jsonb_build_object('sources',(SELECT count(*) FROM bronze.sources),
   'artifacts',(SELECT count(*) FROM bronze.artifacts),'evidence',(SELECT count(*) FROM bronze.evidence),
   'batches',(SELECT count(*) FROM silver.candidate_batches),'candidates',(SELECT count(*) FROM silver.candidates),
   'reviews',(SELECT count(*) FROM catalogo_ops.silver_reviews),'fields',(SELECT count(*) FROM catalogo_ops.silver_review_fields),
   'users',(SELECT count(*) FROM auth.users),'vehicles',(SELECT count(*) FROM silver.vehicles),
   'observations',(SELECT count(*) FROM silver.observations),'gold',(SELECT count(*) FROM gold.revisions),'storage',(SELECT count(*) FROM storage.objects))`),
  roles: (await admin.query(`SELECT rolname,rolsuper,rolinherit,rolcreaterole,rolcreatedb,rolcanlogin,rolbypassrls,rolconfig
    FROM pg_roles WHERE rolname LIKE 'catalogo_%' ORDER BY rolname`)).rows,
});
async function migrate(db, name) {
  let sql = await readFile(new URL(name, migrationsDir), 'utf8');
  if (name.endsWith('_catalogo_foundation.sql')) {
    assert(sql.includes("RAISE EXCEPTION 'Reserved catalogue role already exists:"));
    sql = sql.replace(/DO \$\$[\s\S]*?END \$\$;/, '-- Reuse installed cluster roles without modification.');
  }
  await db.query('BEGIN');
  try { await db.query(sql); await db.query('COMMIT'); }
  catch (error) { await db.query('ROLLBACK'); throw error; }
}
async function disposable(mode, count) {
  const name = `catalogo_workbook_${mode}_${randomBytes(6).toString('hex')}`;
  assert.match(name, /^catalogo_workbook_(empty|upgrade)_[a-f0-9]{12}$/);
  await admin.query(`CREATE DATABASE ${name}`); databases.push(name);
  const url = new URL(LOCAL_DATABASE_URL); url.pathname = `/${name}`;
  const db = new pg.Client({ connectionString: url.href }); await db.connect(); connections.push(db);
  await db.query(`CREATE SCHEMA storage; CREATE TABLE storage.buckets(id text PRIMARY KEY,name text NOT NULL,public boolean,file_size_limit bigint);
    CREATE TABLE storage.objects(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),bucket_id text REFERENCES storage.buckets,name text);
    ALTER TABLE storage.buckets ENABLE ROW LEVEL SECURITY; ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;`);
  for (const n of names.slice(0, count)) await migrate(db, n);
  return { db, name };
}
async function rolePool(kind, database) {
  const options = await loadLocalRoleOptions(kind), url = new URL(options.connectionString); url.pathname = `/${database}`;
  const pool = new pg.Pool({ ...options, connectionString: url.href, max: 4, connectionTimeoutMillis: 5000 }); connections.push(pool);
  assert.equal(await scalar(pool, 'SELECT current_user'), `catalogo_${kind}`);
  assert.equal(await scalar(pool, 'SELECT session_user'), `catalogo_${kind}_local`);
  return pool;
}
const copyTables = new Set(['catalogo_ops.runs','bronze.sources','bronze.artifacts','silver.candidate_batches','silver.candidates','catalogo_ops.silver_reviews','catalogo_ops.silver_review_fields']);
async function copy(db, table, row) {
  assert(copyTables.has(table));
  await db.query(`INSERT INTO ${table} SELECT (jsonb_populate_record(NULL::${table},$1::jsonb)).* ON CONFLICT DO NOTHING`, [JSON.stringify(row)]);
}
async function preservePdfReplay(db) {
  const rows = (await admin.query(`SELECT to_jsonb(r) AS review,to_jsonb(c) AS candidate,to_jsonb(b) AS batch
    FROM catalogo_ops.silver_reviews r JOIN silver.candidates c ON c.id=r.candidate_id JOIN silver.candidate_batches b ON b.id=c.batch_id
    WHERE r.sequence=1 AND r.action='defer' AND r.subject_id IS NULL ORDER BY r.policy_version,r.created_at`)).rows;
  const chosen = [POLICY_VERSION,NUMERIC_POLICY_VERSION].map((policy) => rows.find((v) => v.review.policy_version===policy));
  assert(chosen.every(Boolean), 'Principal must contain approved defer proof from both PDF policies');
  for (const row of chosen) {
    const lineage = (await admin.query(`WITH RECURSIVE l AS (SELECT * FROM bronze.artifacts WHERE id=$1
      UNION ALL SELECT a.* FROM bronze.artifacts a JOIN l ON a.id=l.parent_id) SELECT to_jsonb(l) AS artifact FROM l`, [row.batch.extraction_artifact_id])).rows.reverse();
    for (const { artifact } of lineage) {
      if (artifact.run_id) await copy(db,'catalogo_ops.runs',await scalar(admin,'SELECT to_jsonb(r) FROM catalogo_ops.runs r WHERE id=$1',[artifact.run_id]));
      await copy(db,'bronze.sources',await scalar(admin,'SELECT to_jsonb(s) FROM bronze.sources s WHERE id=$1',[artifact.source_id]));
      await copy(db,'bronze.artifacts',artifact);
    }
    await copy(db,'catalogo_ops.runs',await scalar(admin,'SELECT to_jsonb(r) FROM catalogo_ops.runs r WHERE id=$1',[row.batch.run_id]));
    await copy(db,'silver.candidate_batches',row.batch); await copy(db,'silver.candidates',row.candidate);
    await copy(db,'catalogo_ops.silver_reviews',row.review);
    for (const field of (await admin.query('SELECT * FROM catalogo_ops.silver_review_fields WHERE review_id=$1',[row.review.id])).rows)
      await copy(db,'catalogo_ops.silver_review_fields',field);
  }
  return chosen;
}
const deferred = (row, reviewKey = randomUUID()) => ({ reviewKey, candidateId: row.id, candidateSha256: row.candidate_sha256,
  policyVersion: WORKBOOK_POLICY_VERSION, expectedPreviousReviewId: null, action: 'defer', reason: 'Local conversion lacks official parent', identity: null, fields: [] });
async function inputFixture(descriptor) {
  await mkdir(path.join(fixtureRoot,'.catalogo-local/raw-review'),{recursive:true}); fixturePaths.push(fixtureRoot);
  await mkdir(path.join(fixtureRoot,'we-electric-data/inmetro'),{recursive:true});
  for(const entry of descriptor.entries) for(const relative of [`we-electric-data/inmetro/${entry.manifest.originalFilename}`,`.catalogo-local/raw-review/${entry.manifest.rawFile}`])
    await copyFile(path.join(root,relative),path.join(fixtureRoot,relative));
  assert.equal(path.resolve(await realpath(fixtureRoot)),fixtureRoot); assert(!(await lstat(fixtureRoot)).isSymbolicLink());
}
async function hideInputs() {
  const unavailable=`${fixtureRoot}-unavailable`; guardFixture(unavailable);
  await rename(fixtureRoot,unavailable); fixturePaths.push(unavailable);
}
let before, settings, failure, proof;
try {
  await admin.connect(); before = await snapshot(); assert.equal(before.migrations.length,6);
  const descriptor = await loadLocalWorkbookDescriptor();
  await inputFixture(descriptor);
  const readInputs=(entry)=>readLocalWorkbookInputs(entry,fixtureRoot);
  const { db: empty } = await disposable('empty',7);
  await check('empty7: schema, append-only/RLS and private ACLs', async () => {
    const functions = (await empty.query(`SELECT p.oid::regprocedure::text AS signature,p.proname,p.prosecdef,p.proconfig
      FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='catalogo_ops'
      AND (p.proname LIKE 'local_workbook_%' OR p.proname IN ('record_local_workbook','persist_pdf_candidate_batch_v1','apply_pdf_silver_review_v1'))`)).rows;
    assert(functions.length>=9);
    for (const fn of functions) {
      assert(fn.proconfig.includes('search_path=""'));
      for (const role of ['anon','authenticated','service_role','catalogo_api','catalogo_publisher','catalogo_ingest','catalogo_reviewer'])
        assert.equal(await scalar(empty,"SELECT has_function_privilege($1,$2,'EXECUTE')",[role,fn.signature]),fn.proname==='record_local_workbook'&&role==='catalogo_ingest');
    }
    for (const role of ['anon','authenticated','service_role','catalogo_api','catalogo_publisher','catalogo_ingest','catalogo_reviewer'])
      assert.equal(await scalar(empty,"SELECT has_table_privilege($1,'bronze.local_submission_manifests','INSERT')",[role]),false);
    assert.equal(await scalar(empty,"SELECT relrowsecurity FROM pg_class WHERE oid='bronze.local_submission_manifests'::regclass"),true);
    assert.equal(await scalar(empty,'SELECT count(*)::int FROM silver.observations'),0);
    assert.equal(await scalar(empty,"SELECT prosecdef FROM pg_proc WHERE oid='catalogo_ops.local_workbook_registration_guard()'::regprocedure"),false);
    assert.equal(await scalar(empty,`SELECT c.relowner=p.proowner FROM pg_class c JOIN pg_proc p ON p.oid='catalogo_ops.record_local_workbook(uuid,uuid,uuid,text,text,text)'::regprocedure
      WHERE c.oid='bronze.artifacts'::regclass`),true);
    assert.equal(await scalar(empty,"SELECT pg_get_userbyid(relowner) FROM pg_class WHERE oid='bronze.artifacts'::regclass"),'postgres');
  });
  const { db, name } = await disposable('upgrade',6);
  const old = await preservePdfReplay(db);
  await migrate(db,names.at(-1));
  const ingest = await rolePool('ingest',name), reviewer = await rolePool('reviewer',name);
  const candidates = new CandidateRepository(ingest), reviews = new SilverReviewRepository(reviewer), workbookRepository = new LocalWorkbookRepository(ingest);
  settings = parse(await readFile(new URL('../.env.catalogo.local',import.meta.url),'utf8'));
  const realStorage = new PrivateLocalStorage({ url:LOCAL_SUPABASE_URL,key:settings.SUPABASE_SERVICE_ROLE_KEY }); await realStorage.assertPrivateLocal();
  const storage = { get: (arg) => realStorage.get(arg), getIfExists: (arg) => realStorage.getIfExists(arg),
    putImmutable: async (arg) => { uploaded.add(arg.path); return realStorage.putImmutable(arg); } };
  const runtime = createCatalogRuntime({ pool:ingest,inventory:{ sources:[] },storage,candidateRepository:candidates,
    extractionRepository:new ExtractionRepository(ingest),localWorkbookRepository:workbookRepository,workbookInputReader:readInputs });
  const sourceId = randomUUID();
  await check('upgrade6: both historical PDF requests replay with identical IDs', async () => {
    for (const row of old) {
      const result = await reviews.applyReview({ proposal:row.review.request });
      assert.equal(result.reviewId,row.review.id); assert.equal(result.reused,true);
      assert.deepEqual(await scalar(db,'SELECT to_jsonb(r) FROM catalogo_ops.silver_reviews r WHERE id=$1',[row.review.id]),row.review);
    }
    await assert.rejects(ingest.query("INSERT INTO bronze.sources(source_key,kind,name,terms,retention_allowed) VALUES('unapproved','local','no','no',true)"),/permission denied/);
    await reviewer.query('INSERT INTO bronze.sources(id,source_key,kind,name,terms,retention_allowed) VALUES($1,$2,\'local\',$3,$4,true)',
      [sourceId,WORKBOOK_SOURCE_KEY,'Four received INMETRO XLSX conversions — incomplete provenance',WORKBOOK_TERMS]);
    await assert.rejects(runtime.enqueueWorkbook({ approvedSha256:'0'.repeat(64),runKey:randomUUID() }),/LOCAL_WORKBOOK_NOT_APPROVED/);
    assert.equal(await scalar(db,"SELECT count(*)::int FROM catalogo_ops.tasks WHERE payload->>'format'='local_workbook'"),0);
  });
  const deposits = [], queued = [];
  for (const entry of descriptor.entries) queued.push(await runtime.enqueueWorkbook({ approvedSha256:entry.manifest.sha256,runKey:randomUUID() }));
  const expire = async (lease) => {
    // Simulate an actually old interrupted attempt, not only a past deadline on
    // an attempt that just started. Keep the fixture coherent across host/VM
    // clock adjustments without weakening the production timestamp constraint.
    await db.query("UPDATE catalogo_ops.attempts SET started_at=least(started_at,clock_timestamp()-interval '10 minutes') WHERE id=$1 AND task_id=$2 AND status='running'",[lease.attempt.id,lease.task.id]);
    await db.query("UPDATE catalogo_ops.tasks SET leased_until=clock_timestamp()-interval '1 second' WHERE id=$1",[lease.task.id]);
  };
  const claim = (runId) => queue.claimTask(ingest,{ runId,workerId:'workbook-proof',leaseMs:300000 });
  await check('private uploads recover at upload, SQL and task boundaries without duplication', async () => {
    let lease = await claim(queued[0].runId), threw = false;
    const interruptedStorage = { ...storage, putImmutable:async (arg) => {
      const result = await storage.putImmutable(arg); if (!threw) { threw=true; throw new Error('injected after immutable upload'); } return result;
    } };
    await assert.rejects(depositLocalWorkbook({ lease,payload:lease.task.payload,repository:workbookRepository,storage:interruptedStorage,readInputs }),/injected/);
    assert.equal(await scalar(db,'SELECT count(*)::int FROM bronze.local_submission_manifests'),0);
    await expire(lease); lease = await claim(queued[0].runId);
    const repository = { guard:(arg)=>workbookRepository.guard(arg),recordDeposit:async () => { throw new Error('injected before SQL'); } };
    await assert.rejects(depositLocalWorkbook({ lease,payload:lease.task.payload,repository,storage,readInputs }),/injected/);
    assert.equal(await scalar(db,'SELECT count(*)::int FROM bronze.local_submission_manifests'),0);
    // Finish this live attempt after an SQL commit but without task completion.
    const result = await depositLocalWorkbook({ lease,payload:lease.task.payload,repository:workbookRepository,storage,readInputs });
    assert.equal(result.reused,false); await expire(lease);
    const retry = await runtime.workbooksAll({ runId:queued[0].runId,limit:1 });
    assert.equal(retry.results[0].status,'succeeded',JSON.stringify(retry)); assert.equal(retry.results[0].reused,true);
    assert.equal(retry.results[0].artifactId,result.artifactId); deposits.push(result);
    for (const item of queued.slice(1)) {
      const out = await runtime.workbooksAll({ runId:item.runId,limit:1 });
      assert.equal(out.results[0].status,'succeeded',JSON.stringify(out)); deposits.push(out.results[0]);
    }
    assert.equal(await scalar(db,'SELECT count(*)::int FROM bronze.local_submission_manifests'),4);
    assert.equal(await scalar(db,'SELECT count(*)::int FROM bronze.artifacts WHERE source_id=$1',[sourceId]),8);
  });
  await check('C2 operational direct extraction INSERT is denied even with a valid local parent', async () => {
    const countBefore=await scalar(db,'SELECT count(*)::int FROM bronze.artifacts');
    await assert.rejects(ingest.query(`INSERT INTO bronze.artifacts(source_id,kind,parent_id,sha256,storage_path,media_type,byte_length,edition,source_url,usage_terms,provenance_status)
      VALUES($1,'extraction',$2,$3,$4,'application/octet-stream',2,'forged edition','https://invalid.example/forged',$5,'incomplete')`,
    [sourceId,deposits[0].artifactId,'0'.repeat(64),`forged/${randomUUID()}.json`,WORKBOOK_TERMS]),
    {code:'23514',message:'LOCAL_WORKBOOK_INTEGRITY'});
    assert.equal(await scalar(db,'SELECT count(*)::int FROM bronze.artifacts'),countBefore);
  });
  await hideInputs();
  await assert.rejects(readInputs(descriptor.entries[0]),/LOCAL_WORKBOOK_INTEGRITY|ENOENT/);
  const batches = [], counts = [], samples = [];
  await check('offline Storage-only extraction/staging preserves3799 candidates and every28-field payload', async () => {
    for (let i=0;i<deposits.length;i++) {
      const extractionTask = await runtime.enqueueExtraction({ originalArtifactId:deposits[i].artifactId,runKey:randomUUID() });
      const extracted = (await runtime.extractAll({ runId:extractionTask.runId,limit:1 })).results[0];
      assert.equal(extracted.status,'succeeded',JSON.stringify(extracted));
      const enqueue = await runtime.enqueueCandidates({ extractionArtifactId:extracted.artifactId,runKey:randomUUID() });
      const staged = (await runtime.candidatesAll({ runId:enqueue.runId,limit:1 })).results[0];
      assert.equal(staged.status,'succeeded',JSON.stringify(staged));
      const prepared = await prepareCandidateBatch({ extractionArtifactId:extracted.artifactId,repository:candidates,storage });
      const rows = (await db.query('SELECT * FROM silver.candidates WHERE batch_id=$1 ORDER BY ordinal',[staged.batchId])).rows;
      assert.equal(rows.length,descriptor.entries[i].candidateCount); assert.equal(candidateHash(JSON.stringify(prepared.output)),descriptor.entries[i].adapterOutputSha256);
      assert.equal(candidateHash(canonicalJson(prepared.output)),descriptor.entries[i].canonicalOutputSha256);
      for (const [ordinal,row] of rows.entries()) {
        assert.equal(Object.keys(row.payload.fields).length,28); assert.deepEqual(row.payload,prepared.output.candidates[ordinal]);
        assert.equal(row.candidate_sha256,candidateHash(canonicalJson(row.payload)));
      }
      const paged = []; let afterOrdinal=-1;
      do {
        const page=await runtime.candidatesList({ batchId:staged.batchId,afterOrdinal,limit:100 });
        paged.push(...page.candidates); afterOrdinal=page.nextAfterOrdinal;
      } while (afterOrdinal!==null);
      assert.deepEqual(paged.map((v)=>v.id),rows.map((v)=>v.id));
      batches.push({ batchId:staged.batchId,extractionArtifactId:extracted.artifactId,rows,prepared }); counts.push(rows.length);
      process.stdout.write(`  Storage XLSX${descriptor.entries[i].manifest.declaredEditionLabel}: ${rows.length}\n`);
    }
    assert.deepEqual(counts,[952,1193,893,761]); assert.equal(counts.reduce((a,b)=>a+b,0),3799);
    assert.equal(await scalar(db,'SELECT count(*)::int FROM bronze.artifacts WHERE source_id=$1',[sourceId]),12);
    assert.equal(await scalar(db,'SELECT count(*)::int FROM bronze.artifacts WHERE source_id=$1 AND provenance_status<>\'incomplete\'',[sourceId]),0);
  });
  await check('real lexical cases, deferred/rejected replay and policy isolation never produce observations', async () => {
    const all=batches.flatMap((v)=>v.rows), byState=new Map();
    for (const row of all) for (const field of Object.values(row.payload.fields)) {
      if (!byState.has(field.readingState)) byState.set(field.readingState,row);
      if (field.normalized===0) byState.set('zero',row);
      if (field.original.value==='#VALUE!') byState.set('#VALUE!',row);
    }
    for (const state of ['absent_cell','empty_cell','marker_unresolved','zero','#VALUE!']) assert(byState.has(state),state);
    const hb20=all.filter((v)=>String(v.payload.fields.modelLabel.normalized).includes('HB20')); assert(hb20.length>1);
    assert(new Set(hb20.map((v)=>v.payload.fields.versionLabel.normalized)).size>1);
    const selected=[...new Map([...byState.values(),...hb20.slice(0,2)].map((v)=>[v.id,v])).values()];
    for (const row of selected) {
      const p=deferred(row); p.fields=Object.keys(row.payload.fields).map((sourceFieldKey)=>({sourceFieldKey,decision:'defer',reason:'Retain original lexical state'}));
      const before=await scalar(db,'SELECT count(*)::int FROM catalogo_ops.silver_reviews');
      await checkSilverReview({ proposal:p,repository:reviews,storage });
      assert.equal(await scalar(db,'SELECT count(*)::int FROM catalogo_ops.silver_reviews'),before);
      const applied=await applySilverReview({ proposal:p,repository:reviews,storage });
      assert.deepEqual(await reviews.applyReview({proposal:p}),{...applied,reused:true});
      assert.deepEqual(await scalar(db,'SELECT payload FROM silver.candidates WHERE id=$1',[row.id]),row.payload);
      const rejected={...p,reviewKey:randomUUID(),expectedPreviousReviewId:applied.reviewId,action:'reject'};
      await reviews.applyReview({proposal:rejected});
      await assert.rejects(reviews.applyReview({proposal:{...p,reviewKey:randomUUID()}}),/SILVER_PROPOSAL_STALE/);
      samples.push({ candidateId:row.id,diagnostics:row.payload.diagnostics,states:Object.fromEntries(Object.entries(row.payload.fields).map(([k,v])=>[k,v.readingState])) });
    }
    const row=all[0],base=deferred(row);
    for (const action of ['approve_fields','correct_fields','resolve_conflict'])
      await assert.rejects(reviews.applyReview({proposal:{...base,reviewKey:randomUUID(),action}}),/LOCAL_WORKBOOK_PROVENANCE_PENDING/);
    for (const policyVersion of [POLICY_VERSION,NUMERIC_POLICY_VERSION])
      await assert.rejects(reviews.applyReview({proposal:{...base,reviewKey:randomUUID(),policyVersion}}),/SILVER_POLICY_LAYOUT_INCOMPATIBLE/);
    const field={sourceFieldKey:'brandLabel',decision:'defer',reason:'Wait'};
    for (const fields of [[field,field],Array.from({length:29},(_,i)=>({...field,sourceFieldKey:`field${i}`}))])
      await assert.rejects(reviews.applyReview({proposal:{...base,reviewKey:randomUUID(),fields}}),/SILVER_INVALID_REQUEST|LOCAL_WORKBOOK_PROVENANCE_PENDING/);
    assert.equal(await scalar(db,'SELECT count(*)::int FROM silver.vehicles'),0);
    assert.equal(await scalar(db,'SELECT count(*)::int FROM silver.observations'),0);
    assert.equal(await scalar(db,'SELECT count(*)::int FROM gold.revisions'),0);
  });
  await check('quarantine ancestors and quarantine source cannot complement either PDF policy', async () => {
    const submission=deposits[0].artifactId, child=batches[0].extractionArtifactId;
    const forgedId=randomUUID();
    await ingest.query(`INSERT INTO bronze.artifacts(id,source_id,kind,sha256,storage_path,media_type,byte_length,usage_terms,provenance_status)
      VALUES($1,$2,'original',$3,$4,'application/json',2,$5,'incomplete')`,[forgedId,sourceId,'0'.repeat(64),`workbook-fixture/${randomUUID()}.json`,WORKBOOK_TERMS]);
    // A different parent kind cannot bypass the registration guard into staging:
    // the SQL dispatch still follows the whole ancestry and the quarantine source.
    for (const parent of [deposits[0].rawArtifactId,forgedId]) {
      const fake={id:randomUUID(),sha256:'1'.repeat(64)};
      await ingest.query(`INSERT INTO bronze.artifacts(id,source_id,kind,parent_id,sha256,storage_path,media_type,byte_length,usage_terms,provenance_status)
        VALUES($1,$2,'extraction',$3,$4,$5,'application/json',2,$6,'incomplete')`,
        [fake.id,sourceId,parent,fake.sha256,`workbook-fixture/${fake.id}.json`,WORKBOOK_TERMS]);
      const identity=candidateIdentity({extraction:fake,result:batches[0].prepared.result,descriptor:batches[0].prepared.identity.adapterDescriptor,layout:descriptor.layout});
      const batchKey=candidateHash(canonicalJson(identity));
      const run=await queue.createRun(ingest,{operation:'normalize',idempotencyKey:randomUUID()});
      await queue.enqueue(ingest,{runId:run.id,operation:'normalize',idempotencyKey:batchKey,payload:{batchKey,identity}});
      const lease=await claim(run.id),beforeCount=await scalar(db,'SELECT count(*)::int FROM silver.candidates');
      await assert.rejects(candidates.persistBatch({lease,identity,output:batches[0].prepared.output}),
        {code:'23514',message:'LOCAL_WORKBOOK_PROVENANCE_PENDING'});
      assert.equal(await scalar(db,'SELECT count(*)::int FROM silver.candidates'),beforeCount);
    }
    for (const artifact of [submission,child,forgedId]) {
      const ev=randomUUID();
      await reviewer.query("INSERT INTO bronze.evidence(id,artifact_id,locator_kind,locator,excerpt) VALUES($1,$2,'excerpt',$3,'{}')",[ev,artifact,JSON.stringify({startByte:0,endByte:2})]);
      for (const oldRow of old) for (const slot of ['identity','context','value']) {
        const request={...oldRow.review.request,reviewKey:randomUUID(),expectedPreviousReviewId:oldRow.review.id};
        if(slot==='identity') request.identity={evidence:{modelYear:[ev]}};
        else request.fields=[{sourceFieldKey:'gasolineCity',decision:'approve',reason:'Must reject quarantine',
          ...(slot==='context'?{contextEvidence:{unit:[ev]}}:{valueEvidenceIds:[ev]})}];
        await assert.rejects(reviews.applyReview({proposal:request}),/LOCAL_WORKBOOK_PROVENANCE_PENDING/);
      }
    }
    await assert.rejects(ingest.query(`INSERT INTO bronze.artifacts(source_id,kind,sha256,storage_path,media_type,byte_length,usage_terms,provenance_status)
      VALUES($1,'original',$2,$3,'application/json',2,$4,'documented')`,[sourceId,'1'.repeat(64),`workbook-fixture/${randomUUID()}.json`,WORKBOOK_TERMS]),/LOCAL_WORKBOOK_PROVENANCE_PENDING/);
    await assert.rejects(reviewer.query('UPDATE bronze.local_submission_manifests SET manifest=manifest WHERE artifact_id=$1',[submission]),/permission denied|append-only/);
  });
  await check('source revocation, expired leases, changed descriptor and concurrent replay are fenced', async () => {
    const entry=descriptor.entries[1],source=await workbookRepository.getSource();
    const payload=workbookDepositPayload(source.id,entry);
    const run=await queue.createRun(ingest,{operation:'acquire',idempotencyKey:randomUUID()});
    const task=await queue.enqueue(ingest,{runId:run.id,operation:'acquire',idempotencyKey:payload.depositKey,payload});
    const lease=await claim(run.id); assert.equal(lease.task.id,task.id);
    await reviewer.query('UPDATE bronze.sources SET retention_allowed=false WHERE id=$1',[sourceId]);
    await assert.rejects(workbookRepository.guard({lease,payload}),/SOURCE_UNAUTHORIZED/);
    await reviewer.query('UPDATE bronze.sources SET retention_allowed=true WHERE id=$1',[sourceId]);
    await assert.rejects(workbookRepository.guard({lease,payload:{...payload,descriptorSha256:'0'.repeat(64)}}),/LOCAL_WORKBOOK_NOT_APPROVED/);
    await expire(lease); await assert.rejects(workbookRepository.recordDeposit({lease,payload}),/EXTRACTION_LEASE_REJECTED/);
    const live=await claim(run.id);
    const again=await Promise.all([workbookRepository.recordDeposit({lease:live,payload}),workbookRepository.recordDeposit({lease:live,payload})]);
    assert(again.every((v)=>v.reused)); assert.equal(again[0].artifactId,again[1].artifactId);
    const concurrent=batches[0].rows.at(-1),proposal=deferred(concurrent);
    const repeated=await Promise.all([reviews.applyReview({proposal}),reviews.applyReview({proposal})]);
    assert.equal(repeated[0].reviewId,repeated[1].reviewId); assert.equal(repeated.filter((v)=>v.reused).length,1);
    assert.equal(await scalar(db,'SELECT count(*)::int FROM bronze.local_submission_manifests'),4);
    assert.equal(await scalar(db,'SELECT count(*)::int FROM silver.vehicles'),0);
    assert.equal(await scalar(db,'SELECT count(*)::int FROM silver.observations'),0);
    assert.equal(await scalar(db,'SELECT count(*)::int FROM gold.revisions'),0);
  });
  proof={ schemaVersion:1,verifiedAt:new Date().toISOString(),descriptorSha256:WORKBOOK_DESCRIPTOR_SHA256,
    migrations:names.map((name,i)=>({name,sha256:migrationHashes[i]})),counts,total:3799,checks,samples,
    storageUploads:uploaded.size,parserRuns:0,externalRequests:0,paidRequests:0,principalUnchanged:false,cleanup:false };
} catch(error) { failure=error; process.stderr.write(`FAIL ${error.code??''} ${error.message}\n${error.detail??''}\n${error.stack}\n`); }
finally {
  const cleanupErrors=[];
  for (const fixture of fixturePaths.reverse()) {
    try { guardFixture(fixture); await rm(fixture,{recursive:true,force:true}); } catch(error) { cleanupErrors.push(error); }
  }
  if(settings&&uploaded.size) {
    try {
      const response=await fetch(`${LOCAL_SUPABASE_URL}/storage/v1/object/catalogo-artifacts`,{method:'DELETE',redirect:'error',signal:AbortSignal.timeout(30000),
        headers:{authorization:`Bearer ${settings.SUPABASE_SERVICE_ROLE_KEY}`,apikey:settings.SUPABASE_SERVICE_ROLE_KEY,'content-type':'application/json'},body:JSON.stringify({prefixes:[...uploaded]})});
      assert(response.ok,`Storage cleanup HTTP${response.status}`);
      assert.equal(await scalar(admin,'SELECT count(*)::int FROM storage.objects WHERE bucket_id=\'catalogo-artifacts\' AND name=ANY($1::text[])',[[...uploaded]]),0);
    } catch(error) { cleanupErrors.push(error); }
  }
  for(const connection of connections.reverse()) { try { await connection.end(); } catch(error) { cleanupErrors.push(error); } }
  for(const database of databases.reverse()) {
    try { assert.match(database,/^catalogo_workbook_(empty|upgrade)_[a-f0-9]{12}$/); await admin.query(`DROP DATABASE ${database}`); }
    catch(error) { cleanupErrors.push(error); }
  }
  try {
    if(before) assert.deepEqual(await snapshot(),before);
    assert.deepEqual(await Promise.all(names.map(async(n)=>candidateHash(await readFile(new URL(n,migrationsDir))))),migrationHashes);
  } catch(error) { cleanupErrors.push(error); }
  if(proof&&!failure&&!cleanupErrors.length) {
    proof.cleanup=true; proof.principalUnchanged=true;
    await mkdir(evidenceDir,{recursive:true}); await writeFile(new URL('verification.json',evidenceDir),`${JSON.stringify(proof,null,2)}\n`);
    process.stdout.write(`PASS integrated local XLSX proof ${proof.verifiedAt};3799;cleanup;principal6 unchanged\n`);
  }
  try { await admin.end(); } catch(error) { cleanupErrors.push(error); }
  if(cleanupErrors.length) { for(const error of cleanupErrors) process.stderr.write(`CLEANUP FAIL ${error.message}\n`); failure??=cleanupErrors[0]; }
}
if(failure) process.exitCode=1;
