// Synthetic envelopes, restricted SQL roles, real private Storage on loopback.
// No provider credential, transport, account lookup or paid request is used.
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { manageLocal } from './supabase-local.mjs';
import { assertLocalUrl } from '../src/localSafety.js';
import { createRun, enqueue, claimTask, reserveCredits, uncertainCredits } from '../src/catalogo/operations.js';
import { ArtifactRepository } from '../src/catalogo/artifactRepository.js';
import { PrivateLocalStorage } from '../src/catalogo/privateStorage.js';
import { acquireArtifact } from '../src/catalogo/acquisition/acquire.js';
import { persistFirecrawlResponse, recoverFirecrawlResponse, replayFirecrawlResponse } from '../src/catalogo/acquisition/response.js';
import { acquisitionHash, canonical } from '../src/catalogo/acquisition/persist.js';

process.env.WE_ENV = 'local';
const evidence = new URL('../../.catalogo-local/firecrawl-responses/verification.json',import.meta.url);
await mkdir(new URL('.',evidence),{ recursive:true });
await writeFile(evidence,JSON.stringify({ status:'RUNNING',startedAt:new Date().toISOString(),paidCalls:0,externalProviderCalls:0 })+'\n');
const { databaseOptions, storageOptions } = await import('../src/config.js');
const { default: pg } = await import('pg');
const options = databaseOptions(); const storageConfig = storageOptions();
assert.equal(new URL(assertLocalUrl(options.connectionString, 'DATABASE_URL')).port, '15422');
assert.equal(new URL(assertLocalUrl(storageConfig.url, 'SUPABASE_URL')).port, '15421');
await manageLocal('check');
const admin = new pg.Client(options); await admin.connect();
const mainVersions = (await admin.query('SELECT version FROM supabase_migrations.schema_migrations ORDER BY version')).rows;
assert.ok(mainVersions.length >= 7, 'The principal must preserve the seven-migration baseline');
const directory = new URL('../supabase/migrations/', import.meta.url);
const names = (await readdir(directory)).filter((name) => /^\d{14}_[a-z0-9_]+\.sql$/.test(name)
  && name.slice(0,14)<='20261116131915').sort();
assert.equal(names.length, 8);
assert.ok(names.at(-1).endsWith('_catalogo_firecrawl_responses.sql'));
assert.deepEqual(names.slice(0,7).map((name) => ({ version: name.slice(0,14) })), mainVersions.slice(0,7));
const migrationHashes = await Promise.all(names.slice(0,7).map(async (name) => ({ name, hash: acquisitionHash(await readFile(new URL(name,directory))) })));
const responseMigrationHash = acquisitionHash(await readFile(new URL(names.at(-1),directory)));
const mainSources = (await admin.query('SELECT row_to_json(s) AS row FROM bronze.sources s ORDER BY id')).rows;
const mainCounts = (await admin.query(`SELECT (SELECT count(*) FROM bronze.artifacts) AS artifacts,
  (SELECT count(*) FROM bronze.acquisition_intents) AS intents,
  (SELECT count(*) FROM bronze.legacy_snapshots) AS snapshots`)).rows;
const uploaded = new Set(); const checks = [];
const storage = new PrivateLocalStorage(storageConfig);
const trackedStorage = {
  assertPrivateLocal: (...args) => storage.assertPrivateLocal(...args),
  getIfExists: (...args) => storage.getIfExists(...args),
  putImmutable: async (object) => { uploaded.add(object.path); return storage.putImmutable(object); },
};
let failure;

async function verify(mode) {
  const suffix = randomBytes(5).toString('hex'); const database = `catalogo_response_${mode}_${suffix}`;
  const roleNames = ['catalogo_api','catalogo_ingest','catalogo_reviewer','catalogo_publisher'];
  const roles = Object.fromEntries(roleNames.map((role) => [role, `${role}_${suffix}`]));
  const pools = []; let fixture; let created = false;
  const check = async (name, body) => { await body(); checks.push(`${mode}:${name}`); };
  const scalar = async (sql, values = [], client = fixture) => Object.values((await client.query(sql,values)).rows[0])[0];
  const pool = (url, role) => { const p = new pg.Pool({ connectionString: url, max: 12, options: `-c role=${roles[role]}` }); pools.push(p); return p; };
  try {
    await admin.query(`CREATE DATABASE ${database}`); created = true;
    const url = new URL(options.connectionString); url.pathname = `/${database}`;
    fixture = new pg.Client({ connectionString: url.href }); await fixture.connect();
    await fixture.query(`CREATE SCHEMA storage;
      CREATE TABLE storage.buckets(id text PRIMARY KEY,name text NOT NULL,public boolean,file_size_limit bigint);
      CREATE TABLE storage.objects(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),bucket_id text REFERENCES storage.buckets,name text);
      ALTER TABLE storage.buckets ENABLE ROW LEVEL SECURITY; ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY`);
    async function apply(name) {
      let sql = await readFile(new URL(name,directory),'utf8'); assert.ok(sql.trim());
      for (const role of roleNames) sql = sql.replace(new RegExp(`\\b${role}\\b`,'g'),roles[role]);
      await fixture.query(sql);
    }
    for (const name of names.slice(0,7)) await apply(name);
    await fixture.query(`GRANT ${Object.values(roles).join(',')} TO CURRENT_USER WITH SET TRUE`);
    const ingest = pool(url.href,'catalogo_ingest'); const reviewer = pool(url.href,'catalogo_reviewer');
    const repository = new ArtifactRepository(ingest);
    async function register(key, id = randomUUID()) {
      return (await reviewer.query(`INSERT INTO bronze.sources(id,source_key,kind,name,terms,retention_allowed)
        VALUES($1,$2,'complementary','Synthetic response fixture',$3,true) RETURNING id,source_key,terms`,
      [id,key,`${key} synthetic approved terms`])).rows[0];
    }
    const toSource = (row) => ({ id: row.id, sourceKey: row.source_key, usageTerms: row.terms, retentionAllowed: true });
    const targetSource = toSource(await register(`target-${suffix}`)); const providerSource = toSource(await register('firecrawl'));
    await reviewer.query(`SELECT catalogo_ops.verify_credit_budget(500,true,'Synthetic fixture only',1,'Synthetic conservative estimate')`);
    async function taskInput() {
      const key = randomUUID(); const run = await createRun(ingest,{ operation:'acquire',idempotencyKey:key });
      const task = await enqueue(ingest,{ runId:run.id,operation:'synthetic-response',idempotencyKey:key });
      const lease = await claimTask(ingest,{ workerId:'synthetic-fixture',runId:run.id });
      return { task: { id:task.id,runId:run.id }, attemptId:lease.attempt.id,
        reservationId:await reserveCredits(ingest,{ attemptId:lease.attempt.id,pages:1,token:lease.token }) };
    }
    const bytes = Buffer.from('{"success":false,"error":"Synthetic 429","unknown":{"base64":"AQID"}}');
    const capture = { bytes,byteLength:bytes.length,statusCode:429,receivedAt:'2026-11-16T10:00:00.000Z',
      endpoint:'https://api.firecrawl.dev/v2/scrape',contractVersion:1,headers:{ contentType:'application/json',date:null,retryAfter:'60' } };
    const offline = (input) => ({ idempotencyKey:acquisitionHash(Buffer.from(canonical({ kind:'response',reservationId:input.reservationId }))),repository,storage:trackedStorage });
    let original; let snapshot;
    if (mode === 'upgrade7') {
      const input = await taskInput();
      original = await acquireArtifact({ source:targetSource,task:input.task,url:'https://target.example/original/',context:{ fixture:suffix },repository,storage:trackedStorage,
        http:async () => ({ bytes:Buffer.from('Original pre-upgrade'),byteLength:20,mediaType:'text/plain',acquiredAt:capture.receivedAt,
          finalUrl:'https://target.example/original/',statusCode:200,redirects:[],headers:{} }) });
      const captureId = await scalar(`INSERT INTO bronze.legacy_captures(capture_key,run_id) VALUES($1,$2) RETURNING id`,[suffix,input.task.runId],ingest);
      snapshot = await scalar(`INSERT INTO bronze.legacy_snapshots(capture_id,origin,legacy_id,raw,sha256)
        VALUES($1,'cars','synthetic','{"preserve":true}',$2) RETURNING row_to_json(legacy_snapshots)`,[captureId,'a'.repeat(64)],ingest);
      await check('pre-upgrade-response-intent-rejected',async () => {
        // Capture is synthetic; no response-authority object exists before upgrade.
        const record = { idempotencyKey:'b'.repeat(64),taskId:input.task.id,runId:input.task.runId,context:{},http:{},
          artifact:{ sourceId:providerSource.id,runId:input.task.runId,kind:'response',storageBucket:'catalogo-artifacts',
            storagePath:`acquisitions/${'b'.repeat(64)}/${'c'.repeat(64)}`,sha256:'c'.repeat(64),byteLength:0,
            mediaType:'application/json',usageTerms:providerSource.usageTerms,acquiredAt:capture.receivedAt } };
        await assert.rejects(ingest.query(`INSERT INTO bronze.acquisition_intents(idempotency_key,task_id,run_id,source_id,record)
          VALUES($1,$2,$3,$4,$5)`,[record.idempotencyKey,input.task.id,input.task.runId,providerSource.id,record]),{ code:'23514' });
      });
    }
    await apply(names.at(-1));
    await check('new-migration-installs-without-operational-approval',async () => assert.equal(await scalar('SELECT count(*)::int FROM catalogo_ops.response_authorizations'),0));
    if (mode === 'upgrade7') await check('upgrade-preserves-original-snapshot-and-intent',async () => {
      assert.deepEqual(await scalar('SELECT row_to_json(s) FROM bronze.legacy_snapshots s WHERE id=$1',[snapshot.id]),snapshot);
      assert.equal(await scalar('SELECT status FROM bronze.acquisition_intents WHERE artifact_id=$1',[original.id]),'completed');
      assert.deepEqual(await storage.getIfExists({ bucket:'catalogo-artifacts',path:original.storage_path,sha256:original.sha256 }),Buffer.from('Original pre-upgrade'));
    });
    async function authorize(target = targetSource, provider = providerSource) {
      return scalar(`INSERT INTO catalogo_ops.response_authorizations(target_source_id,provider_source_id,target_terms,provider_terms,
        processing_reference,provider_retention_reference) VALUES($1,$2,$3,$4,'Synthetic reviewed processing evidence','Synthetic reviewed provider retention') RETURNING id`,
      [target.id,provider.id,target.usageTerms,provider.usageTerms],reviewer);
    }
    const authorizationId = await authorize();
    async function input() { return { capture,credential:'synthetic-local-credential',targetSource,providerSource,targetUrl:'https://target.example/doc/',
      ...(await taskInput()),authorizationId,repository,storage:trackedStorage }; }
    await check('real-restricted-roles-and-private-function-grants',async () => {
      for (const p of [ingest,reviewer]) assert.equal(await scalar('SELECT rolsuper OR rolbypassrls FROM pg_roles WHERE rolname=current_user',[],p),false);
      for (const role of ['catalogo_api','catalogo_publisher','anon','authenticated','service_role']) {
        const actual = roles[role] ?? role;
        assert.equal(await scalar(`SELECT has_table_privilege($1,'catalogo_ops.response_authorizations','SELECT')`,[actual]),false);
        assert.equal(await scalar(`SELECT has_function_privilege($1,'catalogo_ops.lock_response_authorization(uuid,uuid,jsonb)','EXECUTE')`,[actual]),false);
      }
      for (const sql of ["UPDATE catalogo_ops.response_authorizations SET revoked_at=now() WHERE id=$1",
        "UPDATE catalogo_ops.response_authorizations SET processing_reference='unreviewed' WHERE id=$1",'DELETE FROM catalogo_ops.response_authorizations WHERE id=$1'])
        await assert.rejects(ingest.query(sql,[authorizationId]),{ code:'42501' });
      await assert.rejects(ingest.query(`INSERT INTO catalogo_ops.response_authorizations SELECT * FROM catalogo_ops.response_authorizations WHERE id=$1`,[authorizationId]),{ code:'42501' });
    });
    await check('response-authority-rls-defends-temporary-broad-grants',async () => {
      for (const operation of ['INSERT','UPDATE','DELETE']) {
        await fixture.query('BEGIN');
        try {
          await fixture.query(`GRANT ${operation} ON catalogo_ops.response_authorizations TO ${roles.catalogo_ingest}`);
          await fixture.query(`SET LOCAL ROLE ${roles.catalogo_ingest}`);
          if (operation === 'INSERT') await assert.rejects(fixture.query(`INSERT INTO catalogo_ops.response_authorizations
            (target_source_id,provider_source_id,target_terms,provider_terms,processing_reference,provider_retention_reference)
            VALUES($1,$2,$3,$4,'Unreviewed','Unreviewed')`,[targetSource.id,providerSource.id,targetSource.usageTerms,providerSource.usageTerms]),{ code:'42501' });
          else assert.equal((await fixture.query(operation==='UPDATE'?'UPDATE catalogo_ops.response_authorizations SET revoked_at=now() WHERE id=$1'
            :'DELETE FROM catalogo_ops.response_authorizations WHERE id=$1',[authorizationId])).rowCount,0);
        } finally { await fixture.query('ROLLBACK'); }
      }
    });
    await check('approval-immutable-and-revocation-monotonic-even-with-broad-reviewer-grant',async () => {
      const grant = await authorize();
      await fixture.query('BEGIN');
      try {
        await fixture.query(`GRANT UPDATE,DELETE ON catalogo_ops.response_authorizations TO ${roles.catalogo_reviewer}`);
        await fixture.query(`SET LOCAL ROLE ${roles.catalogo_reviewer}`);
        await assert.rejects(fixture.query("UPDATE catalogo_ops.response_authorizations SET processing_reference='changed' WHERE id=$1",[grant]),{ code:'23514' });
      } finally { await fixture.query('ROLLBACK'); }
      await assert.rejects(reviewer.query("UPDATE catalogo_ops.response_authorizations SET revoked_at=approved_at-interval '1 second' WHERE id=$1",[grant]),{ code:'23514' });
      await reviewer.query('UPDATE catalogo_ops.response_authorizations SET revoked_at=clock_timestamp() WHERE id=$1',[grant]);
      for (const value of [null,new Date()]) await assert.rejects(reviewer.query('UPDATE catalogo_ops.response_authorizations SET revoked_at=$2 WHERE id=$1',[grant,value]),{ code:'23514' });
    });
    await check('capture-reuse-error-envelope-and-real-storage-replay',async () => {
      const i = await input(); const [a,b] = await Promise.all([persistFirecrawlResponse(i),persistFirecrawlResponse(i)]);
      assert.equal(a.id,b.id); assert.equal(Number(a.reused)+Number(b.reused),1);
      const replay = await replayFirecrawlResponse(offline(i)); assert.equal(replay.statusCode,429); assert.equal(replay.payload.unknown.base64,'AQID');
      assert.equal(await scalar('SELECT count(*)::int FROM bronze.acquisition_intents WHERE response_reservation_id=$1',[i.reservationId]),1);
      await assert.rejects(persistFirecrawlResponse({ ...i,capture:{ ...capture,statusCode:500 } }),{ code:'ACQUISITION_CONFLICT' });
      assert.equal(await scalar('SELECT status FROM catalogo_ops.credit_reservations WHERE id=$1',[i.reservationId]),'reserved');
      assert.equal(await scalar('SELECT status FROM catalogo_ops.tasks WHERE id=$1',[i.task.id]),'running');
    });
    await check('mismatched-attempt-reservation-run-and-released-reservation-denied',async () => {
      const a = await input(); const b = await input();
      for (const changed of [{ attemptId:b.attemptId },{ reservationId:b.reservationId },{ task:b.task },
        { task:{ ...a.task,runId:b.task.runId } },{ authorizationId:randomUUID() }]) await assert.rejects(persistFirecrawlResponse({ ...a,...changed }));
      await fixture.query("UPDATE catalogo_ops.credit_reservations SET status='released' WHERE id=$1",[a.reservationId]);
      await assert.rejects(persistFirecrawlResponse(a),/reservation/i);
      assert.equal(await scalar('SELECT count(*)::int FROM bronze.acquisition_intents WHERE response_reservation_id=$1',[a.reservationId]),0);
    });
    await check('raw-sql-guards-context-columns-endpoint-version-and-http-contract',async () => {
      const i = await input(); let proposed;
      const captureRepository = new ArtifactRepository(ingest);
      captureRepository.prepareAcquisition = async (record) => { proposed=structuredClone(record); throw new Error('Synthetic capture before insert'); };
      await assert.rejects(persistFirecrawlResponse({ ...i,repository:captureRepository }),/Synthetic capture before insert/);
      async function rawInsert(record, extra = {}) {
        const c = record.context;
        return ingest.query(`INSERT INTO bronze.acquisition_intents(idempotency_key,task_id,run_id,source_id,record,
          response_attempt_id,response_reservation_id,response_authorization_id,response_target_source_id)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,[record.idempotencyKey,record.taskId,record.runId,record.artifact.sourceId,record,
          Object.hasOwn(extra,'attempt')?extra.attempt:c.attemptId,Object.hasOwn(extra,'reservation')?extra.reservation:c.reservationId,
          Object.hasOwn(extra,'authorization')?extra.authorization:c.authorizationId,Object.hasOwn(extra,'target')?extra.target:c.target.sourceId]);
      }
      const mutations = [
        (r) => { r.context.contractVersion=2; },
        (r) => { r.context.provider.url+='?changed'; },
        (r) => { r.context.provider.sourceKey='other'; },
        (r) => { r.context.target.usageTerms+=' changed'; },
        (r) => { r.context.provider.usageTerms+=' changed'; },
        (r) => { r.context.target.sourceKey='other'; },
        (r) => { r.context.request.storeInCache=true; },
        (r) => { r.context.request.timeout=1; },
        (r) => { r.context.extra='unexpected'; },
        (r) => { r.artifact.sourceUrl+='?changed'; },
        (r) => { r.http.finalUrl+='?changed'; },
        (r) => { r.http.redirects=[{ url:'https://other.example/' }]; },
        (r) => { r.artifact.sourceId=targetSource.id; },
        (r) => { r.artifact.provenanceStatus='documented'; },
        (r) => { r.artifact.edition='invented'; },
        ...[100,199,300,399].map((status) => (r) => { r.http.statusCode=status; }),
      ];
      for (const mutate of mutations) {
        const record = structuredClone(proposed); mutate(record);
        await assert.rejects(rawInsert(record));
      }
      for (const field of ['attempt','reservation','authorization','target']) {
        await assert.rejects(rawInsert(proposed,{ [field]:null }),{ code:'23514' });
        await assert.rejects(rawInsert(proposed,{ [field]:randomUUID() }));
      }
      const other = await input();
      for (const patch of [{ attempt:other.attemptId },{ reservation:other.reservationId },{ target:providerSource.id }]) await assert.rejects(rawInsert(proposed,patch),{ code:'23514' });
      await fixture.query("UPDATE catalogo_ops.credit_reservations SET provider='other',budget_provider=NULL WHERE id=$1",[i.reservationId]);
      await assert.rejects(rawInsert(proposed),/reservation/i);
      await fixture.query("UPDATE catalogo_ops.credit_reservations SET provider='firecrawl',budget_provider='firecrawl' WHERE id=$1",[i.reservationId]);
      assert.equal(await scalar('SELECT count(*)::int FROM bronze.acquisition_intents WHERE response_reservation_id=$1',[i.reservationId]),0);
      await persistFirecrawlResponse(i);
    });
    await check('response-cannot-complete-with-original-kind-even-with-matching-acquisition',async () => {
      const i = await input();
      await assert.rejects(persistFirecrawlResponse({ ...i,storage:{ ...trackedStorage,putImmutable:async () => { throw new Error('Synthetic stop before upload'); } } }),/Synthetic stop before upload/);
      const record = await scalar('SELECT record FROM bronze.acquisition_intents WHERE response_reservation_id=$1',[i.reservationId]);
      const a = record.artifact;
      await fixture.query('BEGIN');
      try {
        const artifact = await scalar(`INSERT INTO bronze.artifacts(source_id,run_id,kind,sha256,storage_bucket,storage_path,source_url,
          media_type,byte_length,acquired_at,usage_terms,provenance_status) VALUES($1,$2,'original',$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
        [a.sourceId,a.runId,a.sha256,a.storageBucket,a.storagePath,a.sourceUrl,a.mediaType,a.byteLength,a.acquiredAt,a.usageTerms,a.provenanceStatus]);
        await fixture.query('INSERT INTO bronze.acquisitions(idempotency_key,artifact_id,task_id,run_id,context,http) VALUES($1,$2,$3,$4,$5,$6)',
          [record.idempotencyKey,artifact,record.taskId,record.runId,record.context,record.http]);
        await assert.rejects(fixture.query("UPDATE bronze.acquisition_intents SET status='completed',artifact_id=$2 WHERE idempotency_key=$1",[record.idempotencyKey,artifact]),{ code:'23514' });
      } finally { await fixture.query('ROLLBACK'); }
      await persistFirecrawlResponse(i);
    });
    await check('sources-on-both-sides-of-provider-uuid-lock-without-deadlock',async () => {
      const low = toSource(await register(`target-low-${suffix}`,'00000000-0000-0000-0000-000000000001'));
      const high = toSource(await register(`target-high-${suffix}`,'ffffffff-ffff-ffff-ffff-fffffffffffe'));
      const inputs = await Promise.all([low,high].map(async (target) => ({ ...(await input()),targetSource:target,authorizationId:await authorize(target) })));
      const results = await Promise.all(inputs.map((i) => persistFirecrawlResponse(i)));
      assert.equal(results.length,2); assert.notEqual(results[0].id,results[1].id);
    });
    await check('restart-after-upload-and-sql-failure-with-expired-lease-uncertain-reservation',async () => {
      const i = await input();
      const failRepository = new ArtifactRepository(ingest);
      failRepository.recordAcquisition = async () => { throw new Error('Synthetic post-upload SQL failure'); };
      await assert.rejects(persistFirecrawlResponse({ ...i,repository:failRepository }),/Synthetic post-upload SQL failure/);
      await fixture.query("UPDATE catalogo_ops.tasks SET leased_until=clock_timestamp()-interval '1 second' WHERE id=$1",[i.task.id]);
      await uncertainCredits(ingest,i.reservationId);
      const r = await recoverFirecrawlResponse(offline(i)); assert.equal(r.reused,false);
      assert.equal((await replayFirecrawlResponse(offline(i))).artifactId,r.id);
      assert.equal(await scalar('SELECT status FROM catalogo_ops.tasks WHERE id=$1',[i.task.id]),'uncertain');
      assert.equal(await scalar('SELECT status FROM catalogo_ops.credit_reservations WHERE id=$1',[i.reservationId]),'uncertain');
      assert.equal(await scalar('SELECT count(*)::int FROM catalogo_ops.attempts WHERE task_id=$1',[i.task.id]),1);
    });
    await check('missing-object-remains-prepared-and-original-memory-can-finish',async () => {
      const i = await input();
      await assert.rejects(persistFirecrawlResponse({ ...i,storage:{ ...trackedStorage,putImmutable:async () => { throw new Error('Synthetic pre-upload failure'); } } }),/Synthetic pre-upload failure/);
      await assert.rejects(recoverFirecrawlResponse(offline(i)),{ code:'RESPONSE_BYTES_MISSING' });
      await assert.rejects(replayFirecrawlResponse(offline(i)),{ code:'RESPONSE_NOT_COMPLETED' });
      assert.equal(await scalar('SELECT status FROM bronze.acquisition_intents WHERE response_reservation_id=$1',[i.reservationId]),'prepared');
      await persistFirecrawlResponse(i);
    });
    await check('corrupted-storage-never-completes-prepared-intent',async () => {
      const i = await input();
      const failRepository = new ArtifactRepository(ingest); failRepository.recordAcquisition = async () => { throw new Error('Synthetic finalization failure'); };
      await assert.rejects(persistFirecrawlResponse({ ...i,repository:failRepository }),/Synthetic finalization failure/);
      const corruptStorage = { ...trackedStorage,getIfExists:async () => Buffer.from('corrupt') };
      await assert.rejects(recoverFirecrawlResponse({ ...offline(i),storage:corruptStorage }),{ code:'INVALID_RESPONSE' });
      assert.equal(await scalar('SELECT status FROM bronze.acquisition_intents WHERE response_reservation_id=$1',[i.reservationId]),'prepared');
      await recoverFirecrawlResponse(offline(i));
    });
    for (const kind of ['target-terms','provider-terms','target-retention','provider-retention','grant']) {
      await check(`${kind}-revocation-waits-for-finalization-and-then-blocks-replay`,async () => {
        const i = await input(); const grant = kind==='grant'?await authorize():authorizationId; i.authorizationId=grant;
        let blocked = false;
        const client = await reviewer.connect();
        try {
          const lockedStorage = { ...trackedStorage,putImmutable:async (object) => {
            await client.query('BEGIN');
            try {
              await client.query("SET LOCAL lock_timeout='100ms'");
              const query = kind==='grant'?'UPDATE catalogo_ops.response_authorizations SET revoked_at=clock_timestamp() WHERE id=$1'
                :kind.endsWith('terms')?"UPDATE bronze.sources SET terms='Changed terms' WHERE id=$1":'UPDATE bronze.sources SET retention_allowed=false WHERE id=$1';
              const id = kind==='grant'?grant:kind.startsWith('target')?targetSource.id:providerSource.id;
              await assert.rejects(client.query(query,[id]),{ code:'55P03' }); blocked=true;
            } finally { await client.query('ROLLBACK'); }
            return trackedStorage.putImmutable(object);
          } };
          await persistFirecrawlResponse({ ...i,storage:lockedStorage }); assert.equal(blocked,true);
        } finally { client.release(); }
        if (kind==='grant') await reviewer.query('UPDATE catalogo_ops.response_authorizations SET revoked_at=clock_timestamp() WHERE id=$1',[grant]);
        else {
          const id = kind.startsWith('target')?targetSource.id:providerSource.id;
          await reviewer.query(kind.endsWith('terms')?"UPDATE bronze.sources SET terms='Changed terms' WHERE id=$1":'UPDATE bronze.sources SET retention_allowed=false WHERE id=$1',[id]);
        }
        try {
          await assert.rejects(replayFirecrawlResponse(offline(i)),/authorization/i);
          await assert.rejects(recoverFirecrawlResponse(offline(i)),/authorization/i);
        } finally {
          if (kind!=='grant') {
            const source = kind.startsWith('target')?targetSource:providerSource;
            await reviewer.query('UPDATE bronze.sources SET terms=$2,retention_allowed=true WHERE id=$1',[source.id,source.usageTerms]);
          }
        }
      });
    }
    await check('cancelled-task-blocks-recovery-and-replay',async () => {
      const i = await input(); await persistFirecrawlResponse(i);
      await fixture.query("UPDATE catalogo_ops.tasks SET status='cancelled' WHERE id=$1",[i.task.id]);
      await assert.rejects(recoverFirecrawlResponse(offline(i)),/cancelled/i);
      await assert.rejects(replayFirecrawlResponse(offline(i)),/cancelled/i);
    });
  } finally {
    await Promise.all(pools.map((p) => p.end())); if (fixture) await fixture.end();
    if (created) await admin.query(`DROP DATABASE ${database} WITH (FORCE)`);
    for (const role of Object.values(roles)) await admin.query(`DROP ROLE IF EXISTS ${role}`);
    assert.equal((await admin.query('SELECT count(*)::int AS n FROM pg_database WHERE datname=$1',[database])).rows[0].n,0);
    assert.equal((await admin.query('SELECT count(*)::int AS n FROM pg_roles WHERE rolname=ANY($1::text[])',[Object.values(roles)])).rows[0].n,0);
  }
}

try { await verify('empty'); await verify('upgrade7'); }
catch (error) { failure=error; }
finally {
  try {
    if (uploaded.size) {
      const response = await fetch(`${storageConfig.url}/storage/v1/object/catalogo-artifacts`,{ method:'DELETE',redirect:'error',signal:AbortSignal.timeout(30000),
        headers:{ authorization:`Bearer ${storageConfig.key}`,apikey:storageConfig.key,'content-type':'application/json' },body:JSON.stringify({ prefixes:[...uploaded] }) });
      assert.ok(response.ok,`Synthetic Storage cleanup failed (${response.status})`); await response.arrayBuffer();
      assert.equal((await admin.query("SELECT count(*)::int AS n FROM storage.objects WHERE bucket_id='catalogo-artifacts' AND name=ANY($1::text[])",[[...uploaded]])).rows[0].n,0);
    }
    assert.deepEqual((await admin.query('SELECT version FROM supabase_migrations.schema_migrations ORDER BY version')).rows,mainVersions);
    assert.deepEqual((await admin.query('SELECT row_to_json(s) AS row FROM bronze.sources s ORDER BY id')).rows,mainSources);
    assert.deepEqual((await admin.query(`SELECT (SELECT count(*) FROM bronze.artifacts) AS artifacts,
      (SELECT count(*) FROM bronze.acquisition_intents) AS intents,(SELECT count(*) FROM bronze.legacy_snapshots) AS snapshots`)).rows,mainCounts);
    for (const item of migrationHashes) assert.equal(acquisitionHash(await readFile(new URL(item.name,directory))),item.hash);
  } finally { await admin.end(); }
}
if (failure) throw failure;
assert.equal(acquisitionHash(await readFile(new URL(names.at(-1),directory))),responseMigrationHash);
const summary = { status:'PASS',verifiedAt:new Date().toISOString(),responseMigration:{ name:names.at(-1),hash:responseMigrationHash },migrationHashes,
  target:'disposable-empty-and-seven-migration-upgrade-real-private-storage',checks,
  mainMigrations:mainVersions.length,installedHistory:'unchanged',mainSourcesAndEvidence:'unchanged',existingMigrationFiles:'unchanged',
  principalUnchanged:true,cleanup:{ fixtureDatabases:true,fixtureRoles:true,syntheticStorage:true },
  counts:{ checks:checks.length,fixtureStoragePaths:uploaded.size,main:mainCounts[0] },externalProviderCalls:0,paidCalls:0 };
await writeFile(evidence,JSON.stringify(summary,null,2)+'\n');
process.stdout.write(JSON.stringify(summary)+'\n');
