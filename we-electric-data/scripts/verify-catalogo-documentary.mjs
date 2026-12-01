// The principal database and its one VW Storage object are read-only inputs.
// All migration, registration and review writes target disposable databases.
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import pg from 'pg';
import { parse } from 'dotenv';
import { PrivateLocalStorage } from '../src/catalogo/privateStorage.js';
import { LOCAL_DATABASE_URL, LOCAL_SUPABASE_URL, assertLocalUrl } from '../src/localSafety.js';
import { loadLocalRoleOptions } from '../src/catalogo/localRoles.js';
import { CandidateRepository } from '../src/catalogo/candidateRepository.js';
import { SilverReviewRepository } from '../src/catalogo/silverReviewRepository.js';
import { createCandidateRuntime } from '../src/catalogo/candidates/runtime.js';
import { prepareDocumentaryManifest } from '../src/catalogo/candidates/documentary.js';
import { canonicalJson, candidateHash, DOCUMENTARY_POLICY_VERSION } from '../src/catalogo/candidates/contract.js';
import { fiatFixture } from './fixtures/fiat.mjs';
import * as operations from '../src/catalogo/operations.js';

process.env.WE_ENV = 'local';
assert.equal(new URL(assertLocalUrl(LOCAL_DATABASE_URL, 'DATABASE_URL')).port, '15422');
const admin = new pg.Client({ connectionString: LOCAL_DATABASE_URL, options:'-c default_transaction_read_only=on', connectionTimeoutMillis: 5000 });
const management = new pg.Client({ connectionString: new URL("/template1",LOCAL_DATABASE_URL).href, connectionTimeoutMillis: 5000 });
const databases = [], connections = [], checks = [];
const directory = new URL('../supabase/migrations/', import.meta.url);
const names = (await readdir(directory)).filter((name) => /^\d{14}_[a-z0-9_]+\.sql$/u.test(name)).sort();
assert.equal(names.length, 17); assert.match(names.at(-1), /_catalogo_documentary_approval_history.sql$/u);
const migrationHashes = await Promise.all(names.map(async (name) => candidateHash(await readFile(new URL(name, directory)))));
const scalar = async (client, sql, parameters = []) => Object.values((await client.query(sql, parameters)).rows[0])[0];
const coreTables = ['storage.objects','storage.buckets','auth.users','supabase_migrations.schema_migrations'];
async function fingerprint(client,table,filter='',parameters=[]) {
  const { rows:[row] }=await client.query(`SELECT count(*)::int AS count,encode(sha256(convert_to(coalesce(string_agg(digest,'' ORDER BY digest),''),'UTF8')),'hex') AS sha256
    FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS digest FROM ${table} t ${filter}) hashes`,parameters);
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
  const name = `catalogo_documentary_${mode}_${randomBytes(6).toString('hex')}`;
  assert.match(name, /^catalogo_documentary_(empty|upgrade)_[a-f0-9]{12}$/u);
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
const evidence = new URL(`../../.catalogo-local/vw-silver/verification-${Date.now()}.json`, import.meta.url);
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
  assert.equal(before.migrations.length, 16);
  assert.deepEqual(before.migrations, names.slice(0, 16).map((n) => ({ version: n.slice(0, 14) })));
  await check('empty database applies all 17 migrations with restricted documentary privileges', async () => {
    const { client } = await disposable('empty', 17);
    assert.equal(await scalar(client, 'SELECT count(*)::int FROM bronze.artifacts'), 0);
    const helpers = (await client.query(`SELECT p.oid::regprocedure::text AS signature,p.proname,p.proconfig
      FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='catalogo_ops' AND p.proname LIKE '%documentary%'`)).rows;
    assert.equal(helpers.length,10);
    for (const role of ['anon','authenticated','service_role','catalogo_api','catalogo_publisher','catalogo_ingest','catalogo_reviewer']) {
      for (const helper of helpers) {
        assert(helper.proconfig.includes('search_path=""') || helper.proconfig.includes('search_path='));
        assert.equal(await scalar(client,"SELECT has_function_privilege($1,$2,'EXECUTE')",[role,helper.signature]),
          role === 'catalogo_reviewer' && ['register_documentary_manifest','supersede_documentary_manifest'].includes(helper.proname));
      }
      const table = 'catalogo_ops.documentary_manifests';
      for (const right of ['INSERT','UPDATE','DELETE','TRUNCATE']) {
        assert.equal(await scalar(client,'SELECT has_table_privilege($1,$2,$3)',[role,table,right]),false);
      }
      for (const column of ['manifest','manifest_sha256','extraction_artifact_id','review_reference','registered_by','registered_at']) {
        const visible = ['catalogo_ingest','catalogo_reviewer'].includes(role) && ['manifest','manifest_sha256','extraction_artifact_id'].includes(column);
        assert.equal(await scalar(client,"SELECT has_column_privilege($1,$2,$3,'SELECT')",[role,table,column]),visible);
      }
    }
  });
  const { client: db, name } = await disposable('upgrade', 16);
  const ingest = await rolePool('ingest', name), reviewer = await rolePool('reviewer', name);
  const repository = new CandidateRepository(ingest), reviews = new SilverReviewRepository(reviewer);
  const restored = {};
  await check('restore-16-existing-rows-and-compare-all-table-fingerprints-after-upgrade', async () => {
    assert.match(await scalar(db, 'SELECT current_database()'), /^catalogo_documentary_upgrade_[a-f0-9]{12}$/u);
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
    assert.equal(restored['catalogo_ops.documentary_manifests'].count,3);
    assert.equal(restored['silver.candidate_batches'].count,13);
    assert.equal(restored['silver.candidates'].count,5229);
    const previousGrants=await privileges();
    await migrate(db,names.at(-1)); assert.deepEqual(await privileges(),previousGrants);
    for (const table of tableList) assert.deepEqual(await fingerprint(db,table),restored[table],table);
  });
  await check('all root metadata and original documentary batch links survived', async () => {
    assert.equal(await scalar(db, `SELECT count(*)::int FROM catalogo_ops.documentary_approvals a
      JOIN catalogo_ops.documentary_manifests m USING (extraction_artifact_id,manifest_sha256,manifest,review_reference,registered_by,registered_at)
      WHERE sequence=1 AND previous_manifest_sha256 IS NULL`),3);
    assert.equal(await scalar(db,'SELECT count(*)::int FROM catalogo_ops.documentary_batch_manifests WHERE is_active'),3);
    for (const table of ['documentary_approvals','documentary_batch_approvals']) {
      for (const role of ['anon','authenticated','service_role','catalogo_api','catalogo_publisher','catalogo_ingest','catalogo_reviewer'])
        for (const right of ['INSERT','UPDATE','DELETE','TRUNCATE'])
          assert.equal(await scalar(db,'SELECT has_table_privilege($1,$2,$3)',[role,'catalogo_ops.'+table,right]),false);
      await assert.rejects(db.query('DELETE FROM catalogo_ops.'+table));
    }
  });
  const files = new Map();
  const storage = { get: async ({sha256}) => {
    const bytes = files.get(sha256);
    assert(Buffer.isBuffer(bytes));
    assert.equal(candidateHash(bytes),sha256);
    return bytes;
  } };
  const runtime=createCandidateRuntime({pool:ingest,storage,candidateRepository:repository,silverReviewRepository:reviews});
  async function newTask(prep, leaseMs=300000) {
    const run=await operations.createRun(ingest,{operation:'normalize',idempotencyKey:randomUUID()});
    await operations.enqueue(ingest,{runId:run.id,operation:'normalize',idempotencyKey:prep.batchKey,payload:{batchKey:prep.batchKey,identity:prep.identity}});
    return operations.claimTask(ingest,{runId:run.id,workerId:'documentary-offline',leaseMs});
  }
  async function rpc(pool,sql,args) {
    const client=await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SET LOCAL statement_timeout='60s'");
      const value=await scalar(client,sql,args);
      await client.query('COMMIT');
      return value;
    } catch(error) {
      await client.query('ROLLBACK');
      throw error;
    } finally { client.release(); }
  }
  const review = (proposal) => rpc(reviewer,'SELECT catalogo_ops.apply_silver_review($1)',[canonicalJson(proposal)]);
  const register = (manifest, reference) => rpc(reviewer,'SELECT catalogo_ops.register_documentary_manifest($1,$2)',[canonicalJson(manifest),reference]);
  const privateRoot=new URL('../../.catalogo-local/',import.meta.url);
  const vw=JSON.parse(await readFile(new URL('../../docs/catalogo/fixtures/vw-fox-16-totalflex-dados201302-1p-v1-layout.json',import.meta.url)));
  const vwSource=vw.source;
  const fiat=[];
  await check('existing Fiat registrations, batches and reviews replay through the unchanged bridge',async()=>{
    for(const model of ['pulse','fastback']) {
      const {contract,output}=await fiatFixture(model);
      const source=contract.source;
      const replay=JSON.parse(await readFile(new URL(`fiat-firecrawl/${model}/replay.json`,privateRoot)));
      files.set(source.responseSha256,Buffer.from(JSON.stringify(replay.payload)));
      files.set(source.derivedSha256,await readFile(new URL(`fiat-pdf-operation/${model}/derived.pdf`,privateRoot)));
      files.set(source.extractionSha256,await readFile(new URL(`fiat-pdf-operation/${model}/result-envelope.json`,privateRoot)));
      const prep=await prepareDocumentaryManifest({extractionArtifactId:source.extractionArtifactId,repository,storage});
      assert.deepEqual(prep.output,output);
      const ref=await scalar(db,'SELECT review_reference FROM catalogo_ops.documentary_manifests WHERE extraction_artifact_id=$1',[source.extractionArtifactId]);
      const registered=await runtime.documentaryRegister({manifest:prep.manifest,reviewReference:ref});
      assert(registered.reused); assert.equal(registered.manifestSha256,prep.manifestSha256);
      const batch=await repository.persistBatch({lease:await newTask(prep),...prep});
      assert(batch.reused);
      const prior=(await db.query('SELECT r.id,r.request FROM catalogo_ops.silver_reviews r JOIN silver.candidates c ON c.id=r.candidate_id WHERE c.batch_id=$1',[batch.batchId])).rows;
      assert.equal(prior.length,2);
      for(const row of prior){const result=await runtime.reviewApply({proposal:row.request});assert(result.reused);assert.equal(result.reviewId,row.id);}
      await assert.rejects(register({...prep.manifest,policyVersion:DOCUMENTARY_POLICY_VERSION,
        source:{...vwSource,extractionArtifactId:source.extractionArtifactId}},ref),{code:'23514'});
      fiat.push({prep,ref,batchId:batch.batchId,proposal:prior[0].request});
    }
  });
  // Load the original only from the same local immutable Storage object used by the capture.
  const settings=parse(await readFile(new URL('../.env.catalogo.local',import.meta.url)));
  assert.equal(assertLocalUrl(settings.SUPABASE_URL??LOCAL_SUPABASE_URL,'SUPABASE_URL'),LOCAL_SUPABASE_URL);
  const localObjects=new PrivateLocalStorage({url:LOCAL_SUPABASE_URL,key:settings.SUPABASE_SERVICE_ROLE_KEY,fetchImpl:nativeFetch});
  const original=(await db.query('SELECT storage_bucket,storage_path FROM bronze.artifacts WHERE id=$1',[vwSource.originalArtifactId])).rows[0];
  files.set(vwSource.originalSha256,await localObjects.get({bucket:original.storage_bucket,path:original.storage_path,sha256:vwSource.originalSha256}));
  files.set(vwSource.extractionSha256,await readFile(new URL('vw-technical-sheets/fox-extract-envelope.json',privateRoot)));
  const prep=await prepareDocumentaryManifest({extractionArtifactId:vwSource.extractionArtifactId,repository,storage});
  const {manifest,output}=prep;
  const ref=await scalar(db,'SELECT review_reference FROM catalogo_ops.documentary_manifests WHERE extraction_artifact_id=$1',[vwSource.extractionArtifactId]);
  assert.deepEqual(manifest.source,vwSource); assert.equal(manifest.policyVersion,DOCUMENTARY_POLICY_VERSION);
  assert.equal(output.candidates.length,1); assert.equal(Object.keys(output.candidates[0].fields).length,64);
  assert.equal(prep.result.pages[0].items.length,168);
  const decimals=Object.entries(vw.blocks[0].fields).filter(([,field])=>field.normalization.kind==='decimal_pt_BR');
  assert.equal(decimals.length,34);
  for(const [key,field] of decimals) assert.equal(output.candidates[0].fields[key].value,field.normalization.expectedValue);
  const batchId=await scalar(db,'SELECT batch_id FROM catalogo_ops.documentary_batch_manifests WHERE extraction_artifact_id=$1',[vwSource.extractionArtifactId]);
  const proposal=await scalar(db,'SELECT r.request FROM catalogo_ops.silver_reviews r JOIN silver.candidates c ON c.id=r.candidate_id WHERE c.batch_id=$1 ORDER BY r.sequence LIMIT 1',[batchId]);
  const supersedeSql='SELECT catalogo_ops.supersede_documentary_manifest($1,$2,$3)';
  const supersede=(m,reference,previous)=>rpc(reviewer,supersedeSql,[canonicalJson(m),reference,previous]);
  const hash=(value)=>candidateHash(canonicalJson(value));
  // Disposable SQL fixture revisions use the original evidence, with distinct report/adapter identities.
  function version(base,version,omitField) {
    const {manifest,identity,output}=structuredClone(base);
    const descriptor=identity.adapterDescriptor, layout=descriptor.contract;
    descriptor.version=version; layout.adapter.version=version; output.adapter.version=version; manifest.adapter.version=version;
    if(omitField) delete output.candidates[0].fields[Object.keys(output.candidates[0].fields)[0]];
    identity.layoutDescriptorSha256=hash(layout);
    const {candidates,...report}=output;
    Object.assign(manifest,{batchKey:hash(identity),layoutDescriptorSha256:hash(layout),outputSha256:hash(output),
      reportSha256:hash(report),candidateSha256:candidates.map(hash)});
    return {identity,output,manifest,batchKey:manifest.batchKey,manifestSha256:hash(manifest)};
  }
  const corrected=version(prep,'fixture-correction',true);
  const next=version(prep,'fixture-next',true);
  const compensation=version(prep,'fixture-compensation',false);
  const pending=new Map();
  const active=()=>repository.getApprovedDocumentaryManifest(vwSource.extractionArtifactId);
  const persist=async(doc)=>repository.persistBatch({lease:await newTask(doc),...doc});
  await check('reviewer CAS, competing proposals, stale key, and historical root replay',async()=>{
    await assert.rejects(rpc(ingest,supersedeSql,[canonicalJson(corrected.manifest),'fixture correction',prep.manifestSha256]),{code:'42501'});
    await assert.rejects(supersede({...corrected.manifest,batchKey:manifest.batchKey},'collision',prep.manifestSha256),/DOCUMENTARY_BATCH_KEY_CONFLICT/u);
    await assert.rejects(supersede({...corrected.manifest,source:{...manifest.source,canonicalResultSha256:'a'.repeat(64)}},'changed source',prep.manifestSha256),{code:'23514'});
    const connection=await reviewer.connect();
    try {
      await connection.query('BEGIN');
      await connection.query("SET LOCAL statement_timeout='60s'");
      const first=await scalar(connection,supersedeSql,[canonicalJson(corrected.manifest),'fixture correction',prep.manifestSha256]);
      assert.equal(first.reused,false);
      // Hold the winning transaction while competing requests enter through independent real logins.
      pending.set('cas',assert.rejects(supersede(next.manifest,'competing',prep.manifestSha256),/DOCUMENTARY_PREDECESSOR_STALE/u));
      pending.set('review',assert.rejects(review({...proposal,reviewKey:randomUUID()}),/DOCUMENTARY_APPROVAL_SUPERSEDED/u));
      pending.set('batch',persist(prep));
      await connection.query('COMMIT');
    } finally {await connection.query('ROLLBACK'); connection.release();}
    await Promise.all(pending.values());
    assert.equal((await pending.get('batch')).batchId,batchId);
    assert.equal((await register(manifest,ref)).reused,true);
    assert.equal((await supersede(corrected.manifest,'fixture correction',prep.manifestSha256)).reused,true);
    await assert.rejects(supersede(corrected.manifest,'changed reference',prep.manifestSha256),/DOCUMENTARY_MANIFEST_CONFLICT/u);
    assert.equal((await active()).manifestSha256,corrected.manifestSha256);
    assert.equal((await review(proposal)).reused,true);
    assert.equal((await repository.getDocumentaryManifestForBatch(batchId)).isActive,false);
    assert.equal(await scalar(db,'SELECT count(*)::int FROM catalogo_ops.documentary_batch_manifests WHERE extraction_artifact_id=$1 AND is_active',[vwSource.extractionArtifactId]),0);
  });
  await check('rollback after batch insertion, ordered output, distinct candidate, historical inspection',async()=>{
    const lease=await newTask(corrected);
    await assert.rejects(rpc(ingest,'SELECT catalogo_ops.persist_candidate_batch($1,$2,$3,$4,$5,$6::jsonb)',[
      lease.task.id,lease.attempt.id,lease.token,canonicalJson(corrected.identity),canonicalJson(corrected.output),JSON.stringify(['{}'])]),/CANDIDATE_INVALID_ROW/u);
    assert.equal(await scalar(db,'SELECT count(*)::int FROM silver.candidate_batches WHERE batch_key=$1',[corrected.batchKey]),0);
    assert.equal(await scalar(db,'SELECT count(*)::int FROM catalogo_ops.documentary_batch_approvals WHERE batch_key=$1',[corrected.batchKey]),0);
    const saved=await repository.persistBatch({lease,...corrected});
    assert.equal(saved.reused,false);assert.notEqual(saved.batchId,batchId);
    const link=await repository.getDocumentaryManifestForBatch(saved.batchId);
    assert.equal(link.isActive,true);assert.equal(link.manifestSha256,corrected.manifestSha256);
    const row=(await db.query('SELECT id,candidate_sha256 FROM silver.candidates WHERE batch_id=$1',[saved.batchId])).rows[0];
    assert.notEqual(row.candidate_sha256,proposal.candidateSha256);
    await assert.rejects(runtime.candidateShow({candidateId:row.id}),/CANDIDATE_ADAPTER_NOT_APPROVED/u);
    const shown=await runtime.candidateShow({candidateId:proposal.candidateId});
    assert.equal(shown.documentaryApproval.manifestSha256,prep.manifestSha256);assert.equal(shown.documentaryApproval.superseded,true);
    const request={...proposal,candidateId:row.id,candidateSha256:row.candidate_sha256,fields:[],expectedPreviousReviewId:null,reviewKey:randomUUID()};
    assert.equal((await review(request)).reused,false);
    await assert.rejects(review({...request,reviewKey:randomUUID()}),/SILVER_PROPOSAL_STALE/u);
  });
  await check('unpersisted stale task rejected, exact old replay and compensating version',async()=>{
    await supersede(next.manifest,'fixture pending',corrected.manifestSha256);
    const lease=await newTask(next);
    const staleReviewer=await reviewer.connect(), staleIngest=await ingest.connect();
    const winner=await reviewer.connect(), waiting=await ingest.connect();
    const persistSql='SELECT catalogo_ops.persist_candidate_batch($1,$2,$3,$4,$5,$6::jsonb)';
    const args=[lease.task.id,lease.attempt.id,lease.token,canonicalJson(next.identity),canonicalJson(next.output),
      JSON.stringify(next.output.candidates.map(c=>canonicalJson(c)))];
    try {
      for(const client of [staleReviewer,staleIngest]) {
        await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
        await client.query("SET LOCAL statement_timeout='60s'");
        assert.equal(await scalar(client,'SELECT manifest_sha256 FROM catalogo_ops.documentary_active_manifests WHERE extraction_artifact_id=$1',[vwSource.extractionArtifactId]),next.manifestSha256);
      }
      await winner.query('BEGIN');
      await winner.query("SET LOCAL statement_timeout='60s'");
      await winner.query(supersedeSql,[canonicalJson(compensation.manifest),'fixture compensation restores original field set',next.manifestSha256]);
      await waiting.query('BEGIN');
      await waiting.query("SET LOCAL statement_timeout='60s'");
      const blocked=assert.rejects(waiting.query(persistSql,args),/DOCUMENTARY_APPROVAL_SUPERSEDED/u);
      const until=Date.now()+5000;
      while(!await scalar(db,'SELECT $1=ANY(pg_blocking_pids($2))',[winner.processID,waiting.processID])) {
        if(Date.now()>until) throw Error('old task did not wait for the superseding transaction');
        await new Promise(resolve=>setTimeout(resolve,20));
      }
      await winner.query('COMMIT'); await blocked;
      for(const [client,sql,parameters] of [
        [staleReviewer,'SELECT catalogo_ops.register_documentary_manifest($1,$2)',[canonicalJson(manifest),ref]],
        [staleReviewer,supersedeSql,[canonicalJson(next.manifest),'fixture pending',corrected.manifestSha256]],
        [staleReviewer,'SELECT catalogo_ops.apply_silver_review($1)',[canonicalJson(proposal)]],
        [staleReviewer,'SELECT catalogo_ops.apply_silver_review($1)',[canonicalJson({...proposal,reviewKey:randomUUID()})]],
        [staleIngest,persistSql,args]
      ]) {
        await client.query('SAVEPOINT stale_request');
        await assert.rejects(client.query(sql,parameters),/DOCUMENTARY_READ_COMMITTED_REQUIRED/u);
        await client.query('ROLLBACK TO stale_request');
      }
    } finally {
      for(const client of [winner,waiting,staleReviewer,staleIngest]) {await client.query('ROLLBACK');client.release();}
    }
    await assert.rejects(repository.persistBatch({lease,...next}),/DOCUMENTARY_APPROVAL_SUPERSEDED/u);
    assert.equal((await supersede(corrected.manifest,'fixture correction',prep.manifestSha256)).reused,true);
    assert.equal((await persist(corrected)).reused,true);
    const expired=await newTask(prep,1000); await new Promise(resolve=>setTimeout(resolve,1200));
    await assert.rejects(repository.persistBatch({lease:expired,...prep}),/LEASE/iu);
    assert.equal((await active()).manifestSha256,compensation.manifestSha256);
    assert.equal((await persist(compensation)).reused,false);
  });
  await check('current native authority and bridge grant rechecked on all replays',async()=>{
    const vwDoc={prep,ref,proposal,batchId};
    const documents=[vwDoc,fiat[0]];
    for(const doc of documents){
      const batchRun=await scalar(db,'SELECT run_id FROM silver.candidate_batches WHERE id=$1',[doc.batchId]);
      const s=doc.prep.manifest.source;
      const changes=doc===vwDoc ? [['bronze.sources','retention_allowed','false',s.sourceId],['bronze.sources','terms',"'changed test terms'",s.sourceId],
        ...[doc.prep.original.run_id,doc.prep.extraction.run_id].map(id=>['catalogo_ops.runs','status',"'cancelled'",id])] :
        [['catalogo_ops.response_authorizations','revoked_at','clock_timestamp()',s.grantId]];
      changes.push(['catalogo_ops.runs','status',"'cancelled'",batchRun]);
      for(const [table,column,expression,id] of changes){
        const old=await scalar(db,`SELECT ${column} FROM ${table} WHERE id=$1`,[id]);
        await db.query(`UPDATE ${table} SET ${column}=${expression} WHERE id=$1`,[id]);
        const restore=async()=>{
          await db.query('BEGIN');
          try{await db.query("SET LOCAL session_replication_role='replica'");
            await db.query(`UPDATE ${table} SET ${column}=$2 WHERE id=$1`,[id,old]);
            await db.query('COMMIT');
          }catch(error){await db.query('ROLLBACK');throw error;}
        };
        try{
          if(id!==batchRun)await assert.rejects(register(doc.prep.manifest,doc.ref));
          await assert.rejects(review(doc.proposal)); await assert.rejects(repository.persistBatch({lease:await newTask(doc.prep),...doc.prep}));
        }finally{await restore();}
      }
    }
  });
  await check('documentary deltas, original decisions and legacy replay',async()=>{
    const deltas={'silver.candidate_batches':2,'silver.candidates':2,'catalogo_ops.silver_reviews':1};
    for (const [table,increase] of Object.entries(deltas))
      assert.equal(await scalar(db,`SELECT count(*)::int FROM ${table}`),restored[table].count+increase,table);
    assert.equal(await scalar(db,'SELECT count(*)::int FROM catalogo_ops.documentary_approvals'),6);
    assert.equal(await scalar(db,'SELECT count(*)::int FROM catalogo_ops.documentary_batch_approvals'),5);
    const old=(await db.query('SELECT DISTINCT ON (policy_version) request,id FROM catalogo_ops.silver_reviews WHERE policy_version<>$1 ORDER BY policy_version,id',[DOCUMENTARY_POLICY_VERSION])).rows;
    assert(old.some(r=>r.request.policyVersion==='toyota-technical-pdf-v1'));
    for(const row of old){const replay=await review(row.request);assert(replay.reused);assert.equal(replay.reviewId,row.id);
      await assert.rejects(review({...row.request,policyVersion:DOCUMENTARY_POLICY_VERSION}),{code:'23514'});}
    for(const table of tableList.filter(t=>!Object.hasOwn(deltas,t) && !['catalogo_ops.runs','catalogo_ops.attempts','catalogo_ops.tasks'].includes(t))) {
      assert.deepEqual(await fingerprint(db,table),restored[table],table);
    }
  });
} catch(error){failure=error;}
finally {
  try {
    for(const connection of connections.reverse()) await connection.end();
    for(const database of databases.reverse()){
      assert.match(database,/^catalogo_documentary_(empty|upgrade)_[a-f0-9]{12}$/u);
      await management.query(`DROP DATABASE ${database} WITH (FORCE)`);
    }
    if(before) assert.deepEqual(await snapshot(),before);
    assert.deepEqual(await Promise.all(names.map(async n=>candidateHash(await readFile(new URL(n,directory))))),migrationHashes);
    assert.equal(forbiddenCalls,0);
  } catch(error){failure=new AggregateError([failure,error].filter(Boolean),'Verification cleanup or fingerprint check failed');}
  finally{await admin.end();await management.end();globalThis.fetch=nativeFetch;}
}
await writeFile(evidence,JSON.stringify({passed:!failure,verifiedAt:new Date().toISOString(),checks,migrationHashes,principalBefore:before,
  forbiddenCalls,...(failure?{message:failure.message}:{newCandidates:2,newReviews:1,newVehicles:0,newObservations:0})},null,2)+'\n');
if(failure) throw failure;
console.log(JSON.stringify({passed:true,checks:checks.length,newCandidates:2,newReviews:1}));
