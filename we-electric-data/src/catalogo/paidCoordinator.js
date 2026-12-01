import { request as httpsRequest } from 'node:https';
import { inTransaction, uncertainCredits } from './operations.js';
import { createFirecrawlTransport } from './acquisition/firecrawl.js';
import { validateSourceUrl } from './acquisition/http.js';
import { firecrawlRequest } from './acquisition/firecrawlContract.js';
import { acquisitionHash, canonical } from './acquisition/persist.js';
import { persistFirecrawlResponse, recoverFirecrawlResponse } from './acquisition/response.js';

const error = (code) => Object.assign(new Error(code),{ code });
const nativeTransport = createFirecrawlTransport({ request:(...args) => httpsRequest(...args),contractVersion:2 });

export function paidResponseKey(reservationId) {
  return acquisitionHash(Buffer.from(canonical({ kind:'response',reservationId })));
}

function secretIn(value, credential) {
  if (typeof value === 'string') return value.includes(credential);
  return value && typeof value === 'object' && Object.entries(value).some(([key,item]) => key.includes(credential) || secretIn(item,credential));
}

export function assertPaidMetadata(value,credential) {
  if (typeof credential==='string'&&credential.length&&secretIn(value,credential)) throw error('RESPONSE_SECRET_DETECTED');
}

export function validatePaidTarget(inventory,payload) {
  if (!payload || Object.getPrototypeOf(payload)!==Object.prototype
    || canonical(Object.keys(payload).sort())!==canonical(['authorizationId','providerSourceId','targetSourceId','url'].sort())) throw error('INVALID_PAID_TASK');
  const source = inventory?.sources?.find((s) => s.sourceId===payload.targetSourceId || s.id===payload.sourceKey);
  // Inventory is provided by the runtime from the registered source key. The
  // target URL must be an inventoried seed or lie in explicit approved paths.
  if (!source || (!source.seeds?.some((s) => s.url===payload.url) && !source.allowedPathPrefixes?.length)) throw error('INVALID_PAID_TARGET');
  const url = validateSourceUrl(payload.url,source.allowedHosts,source.allowedPathPrefixes);
  if (url.href!==payload.url) throw error('INVALID_PAID_TARGET');
  return source;
}

export async function coordinatePaidAcquisition({ pool,lease,inventory,credential,repository,storage,transport=nativeTransport }) {
  if (typeof credential!=='string' || !/^[\x21-\x7e]{1,4096}$/u.test(credential)) throw error('INVALID_CREDENTIAL');
  const source = validatePaidTarget(inventory,lease?.task?.payload);
  if (secretIn(lease.task.payload,credential)) throw error('RESPONSE_SECRET_DETECTED');
  let reserved;
  try {
    reserved = await inTransaction(pool,async (client) => {
      const { rows:[row] } = await client.query('SELECT * FROM catalogo_ops.reserve_paid_request($1,$2)',[lease.attempt.id,lease.token]);
      if (!row) throw error('PAID_RESERVATION_REJECTED');
      if (secretIn(row.context,credential)) throw error('RESPONSE_SECRET_DETECTED');
      if (canonical(row.context.request)!==canonical(firecrawlRequest(2,lease.task.payload.url))) throw error('INVALID_PAID_TASK');
      return row;
    });
  } catch { throw error('PAID_RESERVATION_REJECTED'); }
  // Only this fresh successful reservation path can invoke transport. Recovery
  // accepts no transport or credential and never re-enters this branch.
  let capture; let artifact;
  try {
    await inTransaction(pool,async (client) => {
      const { rows:[row] } = await client.query('SELECT catalogo_ops.lock_paid_dispatch($1,$2) AS context',[reserved.reservation_id,lease.token]);
      if (!row || canonical(row.context)!==canonical(reserved.context)) throw error('PAID_DISPATCH_REJECTED');
      capture = await transport({ url:reserved.context.target.url,allowedHosts:[...source.allowedHosts],
        ...(source.allowedPathPrefixes?{ allowedPathPrefixes:[...source.allowedPathPrefixes] }:{}),credential });
      if (capture?.contractVersion!==2) throw error('INVALID_RESPONSE');
    });
  } catch { /* A complete capture remains usable even if dispatch COMMIT failed. */ }
  if (capture?.contractVersion===2) {
    try {
      const c = reserved.context;
      artifact = await persistFirecrawlResponse({ capture,credential,
        targetSource:{ id:c.target.sourceId,sourceKey:c.target.sourceKey,usageTerms:c.target.usageTerms,retentionAllowed:true },
        providerSource:{ id:c.provider.sourceId,sourceKey:c.provider.sourceKey,usageTerms:c.provider.usageTerms,retentionAllowed:true },
        targetUrl:c.target.url,task:{ id:lease.task.id,runId:lease.task.run_id },attemptId:c.attemptId,
        reservationId:reserved.reservation_id,authorizationId:c.authorizationId,repository,storage });
    } catch { /* Durable B intent/object may be recovered; never send again. */ }
  }
  try { await uncertainCredits(pool,reserved.reservation_id); }
  catch { return { status:'uncertain',reservationId:reserved.reservation_id,...(artifact?{ artifactId:artifact.id??artifact.artifact_id }:{}) }; }
  return { status:artifact?'awaiting_review':'uncertain',reservationId:reserved.reservation_id,
    ...(artifact?{ artifactId:artifact.id??artifact.artifact_id }:{}) };
}

export async function recoverPaidAcquisition({ pool,reservationId,repository,storage }) {
  // Read metadata only; B still enforces live source/grant authorization and
  // verifies stored bytes. Missing evidence never releases the commitment.
  let artifact;
  try { artifact = await recoverFirecrawlResponse({ idempotencyKey:paidResponseKey(reservationId),repository,storage }); }
  catch { /* No automatic retry, even when no response intent exists. */ }
  await uncertainCredits(pool,reservationId);
  return { status:artifact?'awaiting_review':'uncertain',reservationId,...(artifact?{ artifactId:artifact.id??artifact.artifact_id }:{}) };
}
