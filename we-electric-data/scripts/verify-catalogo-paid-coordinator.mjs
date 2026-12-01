// Real restricted PostgreSQL and private local Storage; all provider replies
// and charge evidence in this verifier are explicitly synthetic.
import assert from 'node:assert/strict';
import { randomBytes,randomUUID } from 'node:crypto';
import { readFile,readdir,mkdir,writeFile } from 'node:fs/promises';
import { manageLocal } from './supabase-local.mjs';
import { assertLocalUrl } from '../src/localSafety.js';
import * as operations from '../src/catalogo/operations.js';
import { ArtifactRepository } from '../src/catalogo/artifactRepository.js';
import { PrivateLocalStorage } from '../src/catalogo/privateStorage.js';
import { createPaidCatalogRuntime } from '../src/catalogo/paidRuntime.js';
import { coordinatePaidAcquisition,recoverPaidAcquisition,paidResponseKey } from '../src/catalogo/paidCoordinator.js';
import { reviewPaidCharge,finishPaidTask } from '../src/catalogo/paidReview.js';
import { persistFirecrawlResponse,replayFirecrawlResponse } from '../src/catalogo/acquisition/response.js';
import { acquisitionHash } from '../src/catalogo/acquisition/persist.js';
import { firecrawlRequest } from '../src/catalogo/acquisition/firecrawlContract.js';
import { createCatalogRuntime } from '../src/catalogo/runtime.js';

process.env.WE_ENV='local';
const evidence=new URL('../../.catalogo-local/firecrawl-paid/verification.json',import.meta.url);
await mkdir(new URL('.',evidence),{recursive:true});await writeFile(evidence,JSON.stringify({status:'RUNNING',startedAt:new Date().toISOString()})+'\n');
const { databaseOptions,storageOptions }=await import('../src/config.js');
const { default:pg }=await import('pg');
const options=databaseOptions();const storageConfig=storageOptions();
assert.equal(new URL(assertLocalUrl(options.connectionString,'DATABASE_URL')).port,'15422');
assert.equal(new URL(assertLocalUrl(storageConfig.url,'SUPABASE_URL')).port,'15421');
await manageLocal('check');
const admin=new pg.Client(options);await admin.connect();
const mainVersions=(await admin.query('SELECT version FROM supabase_migrations.schema_migrations ORDER BY version')).rows;
assert.ok(mainVersions.length>=7,'The principal must preserve the seven-migration baseline');
const mainState=(await admin.query(`SELECT (SELECT jsonb_agg(to_jsonb(s) ORDER BY id) FROM bronze.sources s) AS sources,
 (SELECT count(*) FROM bronze.artifacts) AS artifacts,(SELECT count(*) FROM bronze.acquisition_intents) AS intents,
 (SELECT jsonb_agg(to_jsonb(b)) FROM catalogo_ops.credit_budgets b) AS budgets`)).rows;
const directory=new URL('../supabase/migrations/',import.meta.url);
const names=(await readdir(directory)).filter((n)=>/^\d{14}_[a-z0-9_]+\.sql$/u.test(n)&&n.slice(0,14)<='20261116174920').sort();
assert.equal(names.length,9);assert.ok(names.at(-1).endsWith('_catalogo_paid_coordinator.sql'));
assert.deepEqual(mainVersions.slice(0,7),names.slice(0,7).map((name)=>({version:name.slice(0,14)})));
const hashes=await Promise.all(names.map(async(name)=>({name,sha256:acquisitionHash(await readFile(new URL(name,directory)))})));
const uploaded=new Set();const checks=[];let posts=0;let failure;
const storage=new PrivateLocalStorage(storageConfig);
const trackedStorage={assertPrivateLocal:(...args)=>storage.assertPrivateLocal(...args),getIfExists:(...args)=>storage.getIfExists(...args),
  putImmutable:async(object)=>{uploaded.add(object.path);return storage.putImmutable(object);}};

async function verify(mode){
  const suffix=randomBytes(5).toString('hex');const database=`catalogo_paid_${mode}_${suffix}`;
  const roles=Object.fromEntries(['catalogo_api','catalogo_ingest','catalogo_reviewer','catalogo_publisher'].map((r)=>[r,`${r}_${suffix}`]));
  const pools=[];let fixture;let created=false;
  const check=async(name,body)=>{await body();checks.push(`${mode}:${name}`);};
  const scalar=async(sql,values=[],client=fixture)=>Object.values((await client.query(sql,values)).rows[0])[0];
  try{
    await admin.query(`CREATE DATABASE ${database}`);created=true;
    const url=new URL(options.connectionString);url.pathname=`/${database}`;
    fixture=new pg.Client({connectionString:url.href});await fixture.connect();
    await fixture.query(`CREATE SCHEMA storage;CREATE TABLE storage.buckets(id text PRIMARY KEY,name text NOT NULL,public boolean,file_size_limit bigint);
      CREATE TABLE storage.objects(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),bucket_id text REFERENCES storage.buckets,name text);
      ALTER TABLE storage.buckets ENABLE ROW LEVEL SECURITY;ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY`);
    const apply=async(name)=>{let sql=await readFile(new URL(name,directory),'utf8');for(const[r,actual]of Object.entries(roles))sql=sql.replace(new RegExp(`\\b${r}\\b`,'g'),actual);await fixture.query(sql);};
    for(const name of names.slice(0,8))await apply(name);
    await fixture.query(`GRANT ${Object.values(roles).join(',')} TO CURRENT_USER WITH SET TRUE`);
    const pool=(role)=>{const p=new pg.Pool({connectionString:url.href,max:12,options:`-c role=${roles[role]}`});pools.push(p);return p;};
    const ingest=pool('catalogo_ingest');const reviewer=pool('catalogo_reviewer');
    const repository=new ArtifactRepository(ingest);const reviewerRepository=new ArtifactRepository(reviewer);
    const register=async(key,kind)=>scalar(`INSERT INTO bronze.sources(source_key,kind,name,terms,retention_allowed)
      VALUES($1,$2,'Synthetic paid fixture',$3,true) RETURNING id`,[key,kind,`${key} synthetic approved retention terms`],reviewer);
    const sourceKey=`official-${suffix}`;const targetId=await register(sourceKey,'inmetro');const providerId=await register('firecrawl','complementary');
    const target={id:targetId,sourceKey,usageTerms:`${sourceKey} synthetic approved retention terms`,retentionAllowed:true};
    const provider={id:providerId,sourceKey:'firecrawl',usageTerms:'firecrawl synthetic approved retention terms',retentionAllowed:true};
    const authorizationId=await scalar(`INSERT INTO catalogo_ops.response_authorizations(target_source_id,provider_source_id,target_terms,provider_terms,
      processing_reference,provider_retention_reference) VALUES($1,$2,$3,$4,'Synthetic reviewed processing','Synthetic reviewed provider retention') RETURNING id`,
    [targetId,providerId,target.usageTerms,provider.usageTerms],reviewer);
    let activeAuthorization=authorizationId;
    const targetUrl='https://target.example/docs/';
    const inventory={sources:[{id:sourceKey,sourceId:targetId,allowedHosts:['target.example'],allowedPathPrefixes:['/docs/'],seeds:[{url:targetUrl}]}]};
    const body=JSON.stringify({success:true,data:{rawHtml:'<html>synthetic official fixture</html>',metadata:{statusCode:200}}});
    const capture=(value=body,statusCode=200,contractVersion=2)=>{const bytes=Buffer.from(value);return{bytes,byteLength:bytes.length,statusCode,contractVersion,
      endpoint:'https://api.firecrawl.dev/v2/scrape',receivedAt:'2026-11-16T17:00:00.000Z',headers:{contentType:'application/json',date:null,retryAfter:null}};};
    let legacy;let legacyBudget;let legacyReservation;let legacySnapshot;
    if(mode==='upgrade8'){
      await reviewer.query("SELECT catalogo_ops.verify_credit_budget(500,true,'Synthetic prior account',1,'Synthetic prior cost')");
      const key=randomUUID();const run=await operations.createRun(ingest,{operation:'acquire',idempotencyKey:key});
      await operations.enqueue(ingest,{runId:run.id,operation:'acquire',idempotencyKey:key});
      const lease=await operations.claimTask(ingest,{runId:run.id,workerId:'synthetic-v1'});
      const reservationId=await operations.reserveCredits(ingest,{attemptId:lease.attempt.id,pages:1,token:lease.token});
      legacy=await persistFirecrawlResponse({capture:capture('{"success":false,"v1":true}',429,1),credential:'synthetic-v1-key',
        targetSource:target,providerSource:provider,targetUrl,task:{id:lease.task.id,runId:run.id},attemptId:lease.attempt.id,reservationId,
        authorizationId,repository,storage:trackedStorage});
      legacy.idempotencyKey=paidResponseKey(reservationId);
      await operations.uncertainCredits(ingest,reservationId);
      legacyBudget=await scalar('SELECT to_jsonb(b) FROM catalogo_ops.credit_budgets b');
      legacyReservation=await scalar('SELECT to_jsonb(r) FROM catalogo_ops.credit_reservations r WHERE id=$1',[reservationId]);
      const legacyCapture=await scalar('INSERT INTO bronze.legacy_captures(capture_key,run_id) VALUES($1,$2) RETURNING id',[key,run.id],ingest);
      legacySnapshot=await scalar(`INSERT INTO bronze.legacy_snapshots(capture_id,origin,legacy_id,raw,sha256)
        VALUES($1,'cars','synthetic','{"preC":true}',$2) RETURNING to_jsonb(legacy_snapshots)`,[legacyCapture,'d'.repeat(64)],ingest);
    }
    await apply(names.at(-1));
    await check('upgrade-no-policy-or-budget-reset-and-v1-replay',async()=>{
      assert.equal(await scalar('SELECT count(*)::int FROM catalogo_ops.paid_policies'),0);
      assert.equal(await scalar('SELECT cap FROM catalogo_ops.credit_budgets'),mode==='upgrade8'?500:0);
      if(legacy){
        assert.deepEqual(await scalar("SELECT to_jsonb(b)-'paid_policy_id'-'authorized_limit'-'verified_capacity' FROM catalogo_ops.credit_budgets b"),legacyBudget);
        assert.deepEqual(await scalar("SELECT to_jsonb(r)-'unit_kind'-'request_contract_version' FROM catalogo_ops.credit_reservations r WHERE id=$1",[legacyReservation.id]),legacyReservation);
        assert.deepEqual(await scalar('SELECT to_jsonb(s) FROM bronze.legacy_snapshots s WHERE id=$1',[legacySnapshot.id]),legacySnapshot);
        assert.equal((await replayFirecrawlResponse({idempotencyKey:legacy.idempotencyKey,repository,storage:trackedStorage})).payload.v1,true);
      }
    });
    async function leaseInput(){
      const key=randomUUID();const run=await operations.createRun(ingest,{operation:'acquire_firecrawl',idempotencyKey:key});
      await operations.enqueue(ingest,{runId:run.id,operation:'acquire_firecrawl',idempotencyKey:key,maxAttempts:1,
        payload:{targetSourceId:targetId,providerSourceId:providerId,authorizationId:activeAuthorization,url:targetUrl}});
      const lease=await operations.claimTask(ingest,{runId:run.id,workerId:'synthetic-paid',leaseMs:300000});
      return{pool:ingest,lease,inventory,credential:'synthetic-in-memory-paid-key',repository,storage:trackedStorage};
    }
    const transport=async()=>{posts++;return capture();};
    await check('no-post-without-policy',async()=>{
      const i=await leaseInput();const before=posts;await assert.rejects(coordinatePaidAcquisition({...i,transport}),{code:'PAID_RESERVATION_REJECTED'});
      assert.equal(posts,before);assert.equal(await scalar('SELECT count(*)::int FROM catalogo_ops.paid_requests'),0);
    });
    const policyInput={idempotencyKey:`synthetic-policy-${suffix}`,availableBalance:mode==='upgrade8'?1000:200,
      hostedReference:'Synthetic explicit hosted authorization limit1000',balanceReference:'Synthetic balance fixture',
      rechargeReference:'Synthetic no purchase/no recharge',costReference:'Synthetic 1 credit per fixed v2 request',accountOptionsReference:'Synthetic reviewed no mandatory extras'};
    await check('policy-secret-key-denied-before-write',async()=>{
      await assert.rejects(reviewer.query('SELECT catalogo_ops.approve_paid_policy($1,$2,$3,$4,$5,$6,$7)',
        ['Authorization: Bearer synthetic-not-a-real-secret',1000,...Object.values(policyInput).slice(2)]),{code:'23514'});
      assert.equal(await scalar('SELECT count(*)::int FROM catalogo_ops.paid_policies'),0);
    });
    const policyId=await operations.approvePaidPolicy(reviewer,policyInput);
    await check('policy-idempotency-and-capacity-preserve-legacy-evidence',async()=>{
      assert.equal(await operations.approvePaidPolicy(reviewer,policyInput),policyId);
      const b=await scalar('SELECT to_jsonb(b) FROM catalogo_ops.credit_budgets b');assert.equal(b.cap,mode==='upgrade8'?1000:200);
      assert.equal(b.initial_balance,mode==='upgrade8'?500:null);assert.equal(b.authorized_limit,1000);
      await assert.rejects(operations.approvePaidPolicy(reviewer,{...policyInput,availableBalance:999}));
      await assert.rejects(operations.approvePaidPolicy(reviewer,{...policyInput,idempotencyKey:'replacement'}));
    });
    await check('restricted-grants-rls-append-only',async()=>{
      for(const p of[ingest,reviewer])assert.equal(await scalar('SELECT rolsuper OR rolbypassrls FROM pg_roles WHERE rolname=current_user',[],p),false);
      for(const name of['paid_policies','paid_requests','paid_charge_reviews','paid_task_finishes']){
        for(const p of[ingest,reviewer])for(const action of['INSERT','UPDATE','DELETE'])assert.equal(await scalar('SELECT has_table_privilege(current_user,$1,$2)',[`catalogo_ops.${name}`,action],p),false);
        await fixture.query('BEGIN');try{await fixture.query(`GRANT ALL ON catalogo_ops.${name} TO ${roles.catalogo_ingest}`);await fixture.query(`SET LOCAL ROLE ${roles.catalogo_ingest}`);
          assert.equal((await fixture.query(`DELETE FROM catalogo_ops.${name}`)).rowCount,0);
        }finally{await fixture.query('ROLLBACK');}
      }
      for(const signature of['review_paid_charge(jsonb)','finish_paid_task(uuid,uuid)','approve_paid_policy(text,integer,text,text,text,text,text)'])
        assert.equal(await scalar('SELECT has_function_privilege(current_user,$1,\'EXECUTE\')',[`catalogo_ops.${signature}`],ingest),false);
      await assert.rejects(fixture.query("UPDATE catalogo_ops.paid_policies SET hosted_reference='mutated' WHERE id=$1",[policyId]),{code:'23514'});
    });
    await check('canonical-url-and-secret-enqueue-have-zero-writes',async()=>{
      const runtime=createPaidCatalogRuntime({pool:ingest,inventory,repository,storage:trackedStorage,credential:'synthetic-enqueue-key'});
      const count=await scalar('SELECT count(*)::int FROM catalogo_ops.runs');
      for(const delta of[{runKey:'synthetic-enqueue-key'},{url:targetUrl+'?token=synthetic-enqueue-key'},{url:'https://TARGET.example/docs/'}])
        await assert.rejects(runtime.enqueuePaid({sourceKey,url:targetUrl,authorizationId,runKey:randomUUID(),...delta}));
      assert.equal(await scalar('SELECT count(*)::int FROM catalogo_ops.runs'),count);
    });
    await check('zero-post-on-revoked-grant-or-expired-lease-and-direct-run-fence',async()=>{
      const i=await leaseInput();await fixture.query("UPDATE catalogo_ops.tasks SET leased_until=clock_timestamp()-interval '1 second' WHERE id=$1",[i.lease.task.id]);
      const before=posts;await assert.rejects(coordinatePaidAcquisition({...i,transport}),{code:'PAID_RESERVATION_REJECTED'});assert.equal(posts,before);
      const direct=createCatalogRuntime({pool:ingest,inventory,repository,storage:trackedStorage});
      await assert.rejects(direct.runNext({runId:i.lease.task.run_id}),{code:'INVALID_RUN'});
      assert.equal(await scalar('SELECT attempt_count FROM catalogo_ops.tasks WHERE id=$1',[i.lease.task.id]),1);
      await fixture.query('UPDATE catalogo_ops.response_authorizations SET revoked_at=clock_timestamp() WHERE id=$1',[authorizationId]);
      const other=await leaseInput();await assert.rejects(coordinatePaidAcquisition({...other,transport}),{code:'PAID_RESERVATION_REJECTED'});assert.equal(posts,before);
      // Revocation is immutable: replace the synthetic grant with a new version.
      const newId=await scalar(`INSERT INTO catalogo_ops.response_authorizations(target_source_id,provider_source_id,target_terms,provider_terms,processing_reference,provider_retention_reference)
        VALUES($1,$2,$3,$4,'Synthetic renewed processing','Synthetic renewed retention') RETURNING id`,[targetId,providerId,target.usageTerms,provider.usageTerms],reviewer);
      // Subsequent fixture tasks use the new immutable version.
      activeAuthorization=newId;
    });
    const fresh=leaseInput;
    // UUID group boundaries can resemble the SQL secret guard's fc- prefix.
    // Keep synthetic free-text references unambiguous; the typed reservationId still binds the evidence.
    const reviewInput=async(i,result,extra={})=>reviewPaidCharge({pool:reviewer,reservationId:result.reservationId,idempotencyKey:randomBytes(16).toString('hex'),decision:'confirmed',actualCredits:1,
      evidenceReference:`Synthetic provider per-request record ${result.reservationId.replaceAll('-','')}`,evidenceExcerpt:`Synthetic reviewed individual cost1; URL ${targetUrl}; received ${capture().receivedAt}`,
      outcome:'succeeded',repository:reviewerRepository,storage:trackedStorage,...extra});
    let confirmedCase;let overrunCase;
    await check('reservation-commits-before-single-post-with-locks-and-no-budget-lock',async()=>{
      const i=await fresh();let calls=0;
      const result=await coordinatePaidAcquisition({...i,transport:async()=>{
        posts++;calls++;assert.equal(await scalar('SELECT count(*)::int FROM catalogo_ops.paid_requests p JOIN catalogo_ops.credit_reservations r ON r.id=p.reservation_id WHERE r.attempt_id=$1',[i.lease.attempt.id]),1);
        assert.equal(await scalar('SELECT count(*)::int FROM bronze.acquisition_intents WHERE task_id=$1',[i.lease.task.id]),0);
        await fixture.query('BEGIN');try{await fixture.query("SET LOCAL lock_timeout='100ms'");await fixture.query("SELECT provider FROM catalogo_ops.credit_budgets WHERE provider='firecrawl' FOR UPDATE");}finally{await fixture.query('ROLLBACK');}
        await fixture.query('BEGIN');try{await fixture.query("SET LOCAL lock_timeout='100ms'");await assert.rejects(fixture.query('UPDATE bronze.sources SET retention_allowed=false WHERE id=$1',[targetId]),{code:'55P03'});}finally{await fixture.query('ROLLBACK');}
        return capture();
      }});
      assert.equal(calls,1);assert.equal(result.status,'awaiting_review');
      const stored=await scalar('SELECT context FROM catalogo_ops.paid_requests WHERE reservation_id=$1',[result.reservationId]);assert.deepEqual(stored.request,firecrawlRequest(2,targetUrl));
      assert.equal(await scalar('SELECT status FROM catalogo_ops.tasks WHERE id=$1',[i.lease.task.id]),'uncertain');
      assert.equal(await operations.claimTask(ingest,{runId:i.lease.task.run_id,workerId:'no-retry'}),null);
      await assert.rejects(coordinatePaidAcquisition({...i,transport}),{code:'PAID_RESERVATION_REJECTED'});assert.equal(calls,1);
      confirmedCase={i,result};
    });
    await check('unresolved-is-append-only-and-keeps-cost-committed',async()=>{
      const {i,result}=confirmedCase;const r=await reviewInput(i,result,{decision:'unresolved',actualCredits:null,outcome:null});
      assert.equal(r.revision,1);assert.equal(await scalar('SELECT status FROM catalogo_ops.credit_reservations WHERE id=$1',[result.reservationId]),'uncertain');
      confirmedCase.previousId=r.id;
      await assert.rejects(ingest.query('SELECT catalogo_ops.review_paid_charge($1)',[{}]),{code:'42501'});
      await assert.rejects(reviewer.query('SELECT catalogo_ops.reconcile_credits($1,1,$2)',[result.reservationId,result.artifactId]),{code:'23514'});
    });
    await check('review-reconcile-atomic-failure-and-idempotent-finish-with-expired-lease',async()=>{
      const {i,result,previousId}=confirmedCase;
      await fixture.query(`CREATE FUNCTION catalogo_ops.fixture_charge_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.status='reconciled' THEN RAISE EXCEPTION 'Synthetic reconcile failure'; END IF; RETURN NEW; END $$;
        CREATE TRIGGER fixture_charge_failure BEFORE UPDATE ON catalogo_ops.credit_reservations FOR EACH ROW EXECUTE FUNCTION catalogo_ops.fixture_charge_failure()`);
      try{await assert.rejects(reviewInput(i,result,{previousId}),/Synthetic reconcile failure/);}finally{await fixture.query('DROP TRIGGER fixture_charge_failure ON catalogo_ops.credit_reservations;DROP FUNCTION catalogo_ops.fixture_charge_failure()');}
      assert.equal(await scalar('SELECT count(*)::int FROM catalogo_ops.paid_charge_reviews WHERE reservation_id=$1',[result.reservationId]),1);
      const idempotencyKey=randomUUID();const reviewed=await reviewInput(i,result,{previousId,idempotencyKey});
      assert.equal((await reviewInput(i,result,{previousId,idempotencyKey})).id,reviewed.id);
      const finished=await finishPaidTask(reviewer,{reservationId:result.reservationId,reviewId:reviewed.id});assert.equal(finished.status,'succeeded');
      const at=await scalar('SELECT finished_at FROM catalogo_ops.attempts WHERE id=$1',[i.lease.attempt.id]);
      assert.deepEqual(await finishPaidTask(reviewer,{reservationId:result.reservationId,reviewId:reviewed.id}),finished);
      assert.deepEqual(await scalar('SELECT finished_at FROM catalogo_ops.attempts WHERE id=$1',[i.lease.attempt.id]),at);
      confirmedCase.review=reviewed;
    });
    for(const raw of['','non JSON','[]'])await check(`invalid-json-${raw||'empty'}-can-only-confirm-failed`,async()=>{
      const i=await fresh();const result=await coordinatePaidAcquisition({...i,transport:async()=>{posts++;return capture(raw,500);}});
      await assert.rejects(reviewInput(i,result,{outcome:'succeeded'}));
      const reviewed=await reviewInput(i,result,{outcome:'failed'});
      assert.equal(await scalar('SELECT status FROM catalogo_ops.credit_reservations WHERE id=$1',[result.reservationId]),'reconciled');
      assert.equal((await finishPaidTask(reviewer,{reservationId:result.reservationId,reviewId:reviewed.id})).status,'failed');
    });
    for(const fault of['timeout','429','500','upload','finalize'])await check(`fault-${fault}-restart-never-retries`,async()=>{
      const i=await fresh();let count=0;const failRepository=new ArtifactRepository(ingest);
      if(fault==='finalize')failRepository.recordAcquisition=async()=>{throw new Error('Synthetic final SQL failure');};
      const result=await coordinatePaidAcquisition({...i,repository:failRepository,
        ...(fault==='upload'?{storage:{...trackedStorage,putImmutable:async()=>{throw new Error('Synthetic upload failure');}}}:{}),
        transport:async()=>{count++;posts++;if(fault==='timeout')throw new Error('Synthetic timeout');return capture(body,fault==='429'?429:fault==='500'?500:200);}});
      const recovered=await recoverPaidAcquisition({pool:ingest,reservationId:result.reservationId,repository,storage:trackedStorage});
      assert.equal(count,1);assert.equal(recovered.status,['timeout','upload'].includes(fault)?'uncertain':'awaiting_review');
      assert.equal(await operations.claimTask(ingest,{runId:i.lease.task.run_id,workerId:'restart'}),null);
    });
    await check('cancelled-task-and-revoked-source-do-not-resurrect',async()=>{
      const i=await fresh();const result=await coordinatePaidAcquisition({...i,transport});const reviewed=await reviewInput(i,result);
      await fixture.query("UPDATE catalogo_ops.tasks SET status='cancelled' WHERE id=$1",[i.lease.task.id]);
      await fixture.query('UPDATE bronze.sources SET retention_allowed=false WHERE id=$1',[targetId]);
      assert.equal((await finishPaidTask(reviewer,{reservationId:result.reservationId,reviewId:reviewed.id})).status,'cancelled');
      await assert.rejects(replayFirecrawlResponse({idempotencyKey:paidResponseKey(result.reservationId),repository,storage:trackedStorage}));
      await fixture.query('UPDATE bronze.sources SET retention_allowed=true WHERE id=$1',[targetId]);
    });
    // Allocate the overrun example before filling the remaining capacity.
    const overrunInput=await fresh();overrunCase={i:overrunInput,result:await coordinatePaidAcquisition({...overrunInput,transport})};
    await check('remaining-last-unit-race-and-cap-plus-one-denied',async()=>{
      const cap=await scalar('SELECT cap FROM catalogo_ops.credit_budgets');const committed=Number((await operations.creditStatus(ingest)).committed);
      const fill=cap-committed-1;assert.ok(fill>=0);
      // These are reserved synthetic requests only; they perform zero POSTs.
      for(let index=0;index<fill;index++){
        const i=await fresh();await operations.inTransaction(ingest,(c)=>c.query('SELECT * FROM catalogo_ops.reserve_paid_request($1,$2)',[i.lease.attempt.id,i.lease.token]));
      }
      const [a,b]=await Promise.all([fresh(),fresh()]);const last=await Promise.allSettled([a,b].map((i)=>operations.inTransaction(ingest,(c)=>c.query('SELECT * FROM catalogo_ops.reserve_paid_request($1,$2)',[i.lease.attempt.id,i.lease.token]))));
      assert.equal(last.filter((r)=>r.status==='fulfilled').length,1);assert.equal(last.filter((r)=>r.status==='rejected').length,1);
      assert.equal(Number((await operations.creditStatus(ingest)).committed),cap);
      const extra=await fresh();await assert.rejects(operations.inTransaction(ingest,(c)=>c.query('SELECT * FROM catalogo_ops.reserve_paid_request($1,$2)',[extra.lease.attempt.id,extra.lease.token])),/cap/i);
    });
    await check('overrun-suspends-and-legacy-verification-cannot-reset-active-policy',async()=>{
      const {i,result}=overrunCase;await reviewInput(i,result,{actualCredits:2});
      const before=await scalar('SELECT to_jsonb(b) FROM catalogo_ops.credit_budgets b');assert.match(before.suspended_reason,/exceeded/);
      await assert.rejects(reviewer.query("SELECT catalogo_ops.verify_credit_budget(1000,true,'Synthetic reset attempt',1,'Synthetic reset')"),{code:'23514'});
      assert.deepEqual(await scalar('SELECT to_jsonb(b) FROM catalogo_ops.credit_budgets b'),before);
      const next=await fresh();await assert.rejects(coordinatePaidAcquisition({...next,transport}),{code:'PAID_RESERVATION_REJECTED'});
      assert.equal(before.initial_balance,mode==='upgrade8'?500:null);
    });
    await check('terminal-charge-divergence-suspends-without-rewriting-review-or-cost',async()=>{
      const {i,result,review}=confirmedCase;const divergent=await reviewInput(i,result,{previousId:review.id,actualCredits:0});
      assert.equal(divergent.status,'suspended');assert.equal(await scalar('SELECT count(*)::int FROM catalogo_ops.paid_charge_reviews WHERE reservation_id=$1',[result.reservationId]),2);
      assert.equal(await scalar('SELECT charged FROM catalogo_ops.credit_reservations WHERE id=$1',[result.reservationId]),1);
    });
  }finally{
    await Promise.all(pools.map((p)=>p.end()));if(fixture)await fixture.end();if(created)await admin.query(`DROP DATABASE ${database} WITH (FORCE)`);
    for(const role of Object.values(roles))await admin.query(`DROP ROLE IF EXISTS ${role}`);
    assert.equal((await admin.query('SELECT count(*)::int AS n FROM pg_database WHERE datname=$1',[database])).rows[0].n,0);
    assert.equal((await admin.query('SELECT count(*)::int AS n FROM pg_roles WHERE rolname=ANY($1::text[])',[Object.values(roles)])).rows[0].n,0);
  }
}

try{await verify('empty');await verify('upgrade8');}catch(error){failure=error;}
finally{
  try{
    if(uploaded.size){const response=await fetch(`${storageConfig.url}/storage/v1/object/catalogo-artifacts`,{method:'DELETE',redirect:'error',signal:AbortSignal.timeout(30000),
      headers:{authorization:`Bearer ${storageConfig.key}`,apikey:storageConfig.key,'content-type':'application/json'},body:JSON.stringify({prefixes:[...uploaded]})});
      assert.ok(response.ok,`Synthetic Storage cleanup failed (${response.status})`);await response.arrayBuffer();
      assert.equal((await admin.query("SELECT count(*)::int AS n FROM storage.objects WHERE bucket_id='catalogo-artifacts' AND name=ANY($1::text[])",[[...uploaded]])).rows[0].n,0);}
    assert.deepEqual((await admin.query('SELECT version FROM supabase_migrations.schema_migrations ORDER BY version')).rows,mainVersions);
    assert.deepEqual((await admin.query(`SELECT (SELECT jsonb_agg(to_jsonb(s) ORDER BY id) FROM bronze.sources s) AS sources,
      (SELECT count(*) FROM bronze.artifacts) AS artifacts,(SELECT count(*) FROM bronze.acquisition_intents) AS intents,
      (SELECT jsonb_agg(to_jsonb(b)) FROM catalogo_ops.credit_budgets b) AS budgets`)).rows,mainState);
    for(const item of hashes)assert.equal(acquisitionHash(await readFile(new URL(item.name,directory))),item.sha256);
  }finally{await admin.end();}
}
if(failure)throw failure;
const summary={status:'PASS',verifiedAt:new Date().toISOString(),target:'disposable-empty-upgrade8-restricted-roles-real-local-storage',checks,
  migrationHashes:hashes,principalUnchanged:true,installedMigrations:mainVersions.length,cleanup:{databases:true,roles:true,storage:true},
  syntheticDispatches:posts,externalProviderCalls:0,paidCalls:0,counts:{checks:checks.length,storagePaths:uploaded.size}};
await writeFile(evidence,JSON.stringify(summary,null,2)+'\n');process.stdout.write(JSON.stringify(summary)+'\n');
