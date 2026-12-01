import * as operations from './operations.js';
import { assertPaidMetadata,coordinatePaidAcquisition, recoverPaidAcquisition, validatePaidTarget } from './paidCoordinator.js';

const fail = (code='INVALID_PAID_TASK') => Object.assign(new Error(code),{ code });
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/iu;

export function createPaidCatalogRuntime({ pool,inventory,repository,storage,credential,transport,
  queue=operations,coordinate=coordinatePaidAcquisition,workerId='catalogo-paid-local' }) {
  operations.assertCatalogPool(pool);
  async function runCheck(runId) {
    if (!UUID.test(runId)) throw fail('INVALID_RUN');
    const { rows:[run] } = await pool.query('SELECT operation,status FROM catalogo_ops.runs WHERE id=$1',[runId]);
    if (!run || run.operation!=='acquire_firecrawl'||run.status==='cancelled') throw fail('INVALID_RUN');
  }
  async function sourceInventory(targetSourceId) {
    const { rows:[row] } = await pool.query('SELECT source_key,kind FROM bronze.sources WHERE id=$1',[targetSourceId]);
    const source = inventory?.sources?.find((s) => s.id===row?.source_key);
    if (!source || !['manufacturer','inmetro','fipe'].includes(row.kind)) throw fail('INVALID_PAID_TARGET');
    return { ...inventory,sources:[{ ...source,sourceId:targetSourceId }] };
  }
  async function enqueuePaid({ sourceKey,url,authorizationId,runKey }) {
    assertPaidMetadata({ sourceKey,url,authorizationId,runKey },credential);
    if (typeof runKey!=='string'||!runKey.trim()||runKey.length>250||!UUID.test(authorizationId)) throw fail();
    const { rows:[row] } = await pool.query(`SELECT a.target_source_id,a.provider_source_id FROM catalogo_ops.response_authorizations a
      JOIN bronze.sources s ON s.id=a.target_source_id JOIN bronze.sources p ON p.id=a.provider_source_id
      WHERE a.id=$1 AND s.source_key=$2 AND a.revoked_at IS NULL AND s.retention_allowed AND p.retention_allowed
        AND s.terms=a.target_terms AND p.terms=a.provider_terms AND p.source_key='firecrawl'`,[authorizationId,sourceKey]);
    if (!row) throw fail('SOURCE_UNAUTHORIZED');
    const payload = { targetSourceId:row.target_source_id,providerSourceId:row.provider_source_id,authorizationId,url };
    validatePaidTarget(await sourceInventory(payload.targetSourceId),payload);
    const run = await queue.createRun(pool,{ operation:'acquire_firecrawl',idempotencyKey:runKey });
    const task = await queue.enqueue(pool,{ runId:run.id,operation:'acquire_firecrawl',idempotencyKey:runKey,payload,maxAttempts:1 });
    return { runId:run.id,taskId:task.id,status:'ready' };
  }
  async function runNext({ runId }) {
    await runCheck(runId);
    const lease = await queue.claimTask(pool,{ runId,workerId,leaseMs:300000 });
    if (!lease) return null;
    if (lease.task.operation!=='acquire_firecrawl'||lease.task.max_attempts!==1) throw fail();
    const approvedInventory = await sourceInventory(lease.task.payload.targetSourceId);
    const result = await coordinate({ pool,lease,inventory:approvedInventory,credential,repository,storage,...(transport?{ transport }:{}) });
    return { taskId:lease.task.id,attemptId:lease.attempt.id,...result };
  }
  async function runAll({ runId,limit=1 }) {
    if (!Number.isInteger(limit)||limit<1||limit>100) throw fail('INVALID_LIMIT');
    await runCheck(runId);
    const results=[];
    while (results.length<limit) { const result=await runNext({ runId }); if (!result) break; results.push(result); }
    return { runId,processed:results.length,limit,results };
  }
  async function credits() {
    const budget = await queue.creditStatus(pool);
    const { rows:[installed] } = await pool.query("SELECT to_regclass('catalogo_ops.paid_policies') IS NOT NULL AS installed");
    let policyReady=false; let sourceReady=false;
    if (installed?.installed) {
      const { rows:[ready] } = await pool.query(`SELECT EXISTS(SELECT 1 FROM catalogo_ops.paid_policies p
        JOIN catalogo_ops.credit_budgets b ON b.paid_policy_id=p.id WHERE b.provider='firecrawl' AND p.contract_version=2
          AND b.suspended_reason IS NULL AND b.verified_capacity=p.effective_cap AND b.authorized_limit=1000) AS policy,
        EXISTS(SELECT 1 FROM catalogo_ops.response_authorizations a JOIN bronze.sources s ON s.id=a.target_source_id
          JOIN bronze.sources p ON p.id=a.provider_source_id WHERE a.revoked_at IS NULL AND s.retention_allowed AND p.retention_allowed
          AND s.terms=a.target_terms AND p.terms=a.provider_terms AND s.kind IN('manufacturer','inmetro','fipe') AND p.source_key='firecrawl') AS source`);
      policyReady=ready.policy; sourceReady=ready.source;
    }
    const credentialReady=typeof credential==='string'&&/^[\x21-\x7e]{1,4096}$/u.test(credential);
    return { provider:'firecrawl',installed:installed?.installed===true,policyReady,sourceReady,credentialReady,
      paidConnectorEnabled:policyReady&&sourceReady&&credentialReady,
      budget:budget?{ maxCredits:budget.cap,committed:budget.committed,remaining:Math.max(0,budget.cap-budget.committed) }:null };
  }
  return { enqueuePaid,runNext,runAll,credits,recover:({ reservationId }) => recoverPaidAcquisition({ pool,reservationId,repository,storage }) };
}
