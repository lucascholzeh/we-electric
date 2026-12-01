import { randomUUID } from 'node:crypto';
import { describe,it,expect,vi } from 'vitest';
import { coordinatePaidAcquisition,validatePaidTarget } from './paidCoordinator.js';
import { firecrawlRequest } from './acquisition/firecrawlContract.js';
import { LOCAL_DATABASE_URL } from '../localSafety.js';
import { createPaidCatalogRuntime } from './paidRuntime.js';
import { paidOutcome } from './paidReview.js';

function fixture() {
  const ids=Array.from({ length:7 },()=>randomUUID());
  const [target,provider,authorization,task,run,attempt,reservation]=ids;
  const payload={ targetSourceId:target,providerSourceId:provider,authorizationId:authorization,url:'https://target.example/docs/' };
  const lease={ task:{ id:task,run_id:run,operation:'acquire_firecrawl',max_attempts:1,payload },attempt:{ id:attempt },token:randomUUID() };
  const context={ contractVersion:2,attemptId:attempt,reservationId:reservation,authorizationId:authorization,
    target:{ sourceId:target,sourceKey:'official',url:payload.url,usageTerms:'Synthetic target terms' },
    provider:{ sourceId:provider,sourceKey:'firecrawl',url:'https://api.firecrawl.dev/v2/scrape',usageTerms:'Synthetic provider terms' },
    request:firecrawlRequest(2,payload.url) };
  let committed=false;
  const query=vi.fn(async(sql)=>{
    if(sql==='COMMIT'){committed=true;return {rows:[]};}
    if(sql.includes('reserve_paid_request')) return {rows:[{ reservation_id:reservation,context }]};
    if(sql.includes('lock_paid_dispatch')){expect(committed).toBe(true);return {rows:[{context}]};}
    return {rows:[]};
  });
  const client={ query,release:vi.fn() }; const pool={ options:{connectionString:LOCAL_DATABASE_URL},connect:vi.fn(async()=>client),query:vi.fn() };
  const intents=new Map();const objects=new Map(); const rows=new Map();
  const repository={withArtifactLock:vi.fn(async(_key,fn)=>fn()),withAuthorizedAcquisition:vi.fn(async(_auth,fn)=>fn()),
    readResponseIntent:vi.fn(),findIntent:vi.fn(async(key)=>intents.get(key)),prepareAcquisition:vi.fn(async(r)=>intents.set(r.idempotencyKey,r)),
    findAcquisition:vi.fn(async(key)=>rows.get(key)),recordAcquisition:vi.fn(async(r)=>{const saved={id:randomUUID(),...r};rows.set(r.idempotencyKey,saved);return saved;})};
  const storage={assertPrivateLocal:vi.fn(async()=>{}),getIfExists:vi.fn(async({path})=>objects.get(path)??null),putImmutable:vi.fn(async({path,bytes})=>objects.set(path,bytes))};
  const bytes=Buffer.from('{"success":true,"data":{"rawHtml":"<html>synthetic</html>","metadata":{"statusCode":200}}}');
  const capture={bytes,byteLength:bytes.length,statusCode:200,receivedAt:'2026-11-16T12:00:00.000Z',endpoint:context.provider.url,contractVersion:2,headers:{contentType:'application/json',date:null,retryAfter:null}};
  const transport=vi.fn(async()=>capture);
  const inventory={sources:[{id:'official',sourceId:target,allowedHosts:['target.example'],allowedPathPrefixes:['/docs/'],seeds:[{url:payload.url}]}]};
  const input={pool,lease,inventory,credential:'synthetic-secret-key',repository,storage,transport};
  return{input,pool,query,repository,storage,transport,context,capture,intents};
}

describe('versioned paid request and single dispatch',()=>{
  it('preserves v1 exactly and builds the fixed v2 without extras',()=>{
    expect(firecrawlRequest(1,'https://target.example/')).toEqual({url:'https://target.example/',timeout:60000,maxAge:0,storeInCache:false,skipTlsVerification:false});
    expect(firecrawlRequest(2,'https://target.example/')).toEqual({url:'https://target.example/',formats:['rawHtml'],parsers:[],proxy:'basic',timeout:60000,maxAge:0,storeInCache:false,skipTlsVerification:false,redactPII:false});
    expect(()=>firecrawlRequest(3,'x')).toThrow();
  });
  it('commits the request before exactly one POST, persists v2 and leaves review pending',async()=>{
    const f=fixture(); const result=await coordinatePaidAcquisition(f.input);
    expect(result.status).toBe('awaiting_review');expect(f.transport).toHaveBeenCalledTimes(1);
    expect(f.repository.recordAcquisition.mock.calls[0][0].context).toEqual(f.context);
    expect(f.query.mock.calls.some(([sql])=>sql.includes('uncertain_credits'))).toBe(true);
    expect(f.query.mock.calls.some(([sql])=>sql.includes('finishTask')||sql.includes('reconcile'))).toBe(false);
  });
  it.each(['reserve','dispatch','timeout','upload','finalize'])('does not repeat POST after %s failure',async(stage)=>{
    const f=fixture();const original=f.query.getMockImplementation();
    if(stage==='reserve'||stage==='dispatch')f.query.mockImplementation(async(sql,...args)=>{if(sql.includes(stage==='reserve'?'reserve_paid_request':'lock_paid_dispatch'))throw new Error('synthetic private failure');return original(sql,...args);});
    if(stage==='timeout')f.transport.mockRejectedValue(new Error('synthetic timeout'));
    if(stage==='upload')f.storage.putImmutable.mockRejectedValue(new Error('synthetic storage'));
    if(stage==='finalize')f.repository.recordAcquisition.mockRejectedValue(new Error('synthetic SQL'));
    if(stage==='reserve')await expect(coordinatePaidAcquisition(f.input)).rejects.toMatchObject({code:'PAID_RESERVATION_REJECTED'});
    else expect((await coordinatePaidAcquisition(f.input)).status).toBe('uncertain');
    expect(f.transport).toHaveBeenCalledTimes(['reserve','dispatch'].includes(stage)?0:1);
  });
  it('preserves a complete capture when dispatch COMMIT fails',async()=>{
    const f=fixture();let commits=0;const original=f.query.getMockImplementation();
    f.query.mockImplementation(async(sql,...args)=>{if(sql==='COMMIT'&&++commits===2)throw new Error('synthetic commit failure');return original(sql,...args);});
    expect((await coordinatePaidAcquisition(f.input)).status).toBe('awaiting_review');expect(f.transport).toHaveBeenCalledTimes(1);
  });
  it.each(['http','host','path','canonical','extra','credential'])('rejects %s before reserve/POST',async(type)=>{
    const f=fixture();const p=f.input.lease.task.payload;
    if(type==='http')p.url='http://target.example/docs/';if(type==='host')p.url='https://other.example/docs/';
    if(type==='path')p.url='https://target.example/other/';if(type==='canonical')p.url='https://TARGET.example/docs/';
    if(type==='extra')p.headers={};if(type==='credential')p.url+='?token='+f.input.credential;
    await expect(coordinatePaidAcquisition(f.input)).rejects.toThrow();expect(f.pool.connect).not.toHaveBeenCalled();expect(f.transport).not.toHaveBeenCalled();
  });
});

describe('paid runtime and outcome boundary',()=>{
  it.each(['runKey','url','sourceKey','authorizationId'])('rejects secret in enqueue %s before a write',async(field)=>{
    const f=fixture();const queue={createRun:vi.fn(),enqueue:vi.fn()};
    const runtime=createPaidCatalogRuntime({...f.input,queue});
    const input={sourceKey:'official',url:f.input.lease.task.payload.url,authorizationId:randomUUID(),runKey:'synthetic-run',[field]:f.input.credential};
    await expect(runtime.enqueuePaid(input)).rejects.toMatchObject({code:'RESPONSE_SECRET_DETECTED',message:'RESPONSE_SECRET_DETECTED'});
    expect(queue.createRun).not.toHaveBeenCalled();expect(queue.enqueue).not.toHaveBeenCalled();expect(f.pool.query).not.toHaveBeenCalled();
  });
  it('refuses a direct run before claiming and defaults to one paid task',async()=>{
    const f=fixture();const queue={claimTask:vi.fn()};f.pool.query.mockResolvedValue({rows:[{operation:'acquire'}]});
    const runtime=createPaidCatalogRuntime({...f.input,queue});
    await expect(runtime.runAll({runId:f.input.lease.task.run_id})).rejects.toMatchObject({code:'INVALID_RUN'});expect(queue.claimTask).not.toHaveBeenCalled();
  });
  it('processes exactly one paid task by default and never calls automatic finishTask',async()=>{
    const f=fixture();const coordinate=vi.fn(async()=>({status:'awaiting_review',reservationId:f.context.reservationId}));
    const queue={claimTask:vi.fn(async()=>f.input.lease),finishTask:vi.fn()};
    f.pool.query.mockImplementation(async(sql)=>({rows:[sql.includes('FROM bronze.sources')?{source_key:'official',kind:'inmetro'}:{operation:'acquire_firecrawl',status:'pending'}]}));
    const runtime=createPaidCatalogRuntime({...f.input,queue,coordinate});
    expect(await runtime.runAll({runId:f.input.lease.task.run_id})).toMatchObject({limit:1,processed:1});
    expect(queue.claimTask).toHaveBeenCalledTimes(1);expect(coordinate).toHaveBeenCalledTimes(1);expect(queue.finishTask).not.toHaveBeenCalled();
  });
  it('enqueues a paid task with maxAttempts one and a closed payload',async()=>{
    const f=fixture();const queue={createRun:vi.fn(async()=>({id:f.input.lease.task.run_id})),enqueue:vi.fn(async()=>({id:f.input.lease.task.id}))};
    f.pool.query.mockImplementation(async(sql)=>({rows:[sql.includes('FROM bronze.sources')?{source_key:'official',kind:'inmetro'}:
      {target_source_id:f.context.target.sourceId,provider_source_id:f.context.provider.sourceId}]}));
    const runtime=createPaidCatalogRuntime({...f.input,queue});
    await runtime.enqueuePaid({sourceKey:'official',url:f.context.target.url,authorizationId:f.context.authorizationId,runKey:'synthetic-enqueue'});
    expect(queue.enqueue).toHaveBeenCalledWith(f.pool,expect.objectContaining({operation:'acquire_firecrawl',maxAttempts:1,payload:f.input.lease.task.payload}));
  });
  it.each([
    [{statusCode:200,payload:{success:true,data:{rawHtml:'<html/>',metadata:{statusCode:200}}}},'succeeded'],
    [{statusCode:200,payload:{success:true,data:{rawHtml:'<html/>',metadata:{statusCode:304}}}},'succeeded'],
    [{statusCode:500,payload:{success:true,data:{rawHtml:'<html/>',metadata:{statusCode:200}}}},'failed'],
    [{statusCode:200,payload:{success:true,data:{rawHtml:' ',metadata:{statusCode:200}}}},'failed'],
    [{statusCode:200,payload:{success:true,data:{rawHtml:'AQID',metadata:{statusCode:500}}}},'failed'],
    [{statusCode:200,payload:{success:false,data:{markdown:'x',metadata:{statusCode:200}}}},'failed'],
  ])('validates only rawHtml success from complete replay %#',(replay,outcome)=>expect(paidOutcome(replay)).toBe(outcome));
  it('does not normalize a noncanonical paid URL before storing the context',()=>{
    const f=fixture();expect(()=>validatePaidTarget(f.input.inventory,{...f.input.lease.task.payload,url:'https://TARGET.example/docs/'})).toThrow();
  });
});
