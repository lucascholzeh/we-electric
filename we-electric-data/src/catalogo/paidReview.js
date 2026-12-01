import { inTransaction } from './operations.js';
import { replayFirecrawlResponse } from './acquisition/response.js';
import { paidResponseKey } from './paidCoordinator.js';

const fail = () => Object.assign(new Error('INVALID_PAID_REVIEW'),{ code:'INVALID_PAID_REVIEW' });
const safeText = (value,limit) => typeof value==='string' && value.trim() && Buffer.byteLength(value)<=limit
  && !/authorization\s*:|bearer\s+\S+|\bfc-[a-z0-9_-]{16,}/iu.test(value);

export function paidOutcome(replay) {
  const p = replay?.payload;
  return replay?.statusCode===200 && p?.success===true && Number.isInteger(p.data?.metadata?.statusCode)
    && ((p.data.metadata.statusCode>=200 && p.data.metadata.statusCode<300)||p.data.metadata.statusCode===304)
    && typeof p.data?.rawHtml==='string' && p.data.rawHtml.trim() ? 'succeeded':'failed';
}

export async function reviewPaidCharge({ pool,reservationId,idempotencyKey,previousId=null,decision,actualCredits=null,
  evidenceReference,evidenceExcerpt,outcome=null,diagnosticCode=null,repository,storage }) {
  if (!['unresolved','confirmed'].includes(decision) || !safeText(idempotencyKey,250)
    || !safeText(evidenceReference,4096) || !safeText(evidenceExcerpt,16384)
    || (decision==='confirmed' && (!Number.isSafeInteger(actualCredits)||actualCredits<0||!['succeeded','failed'].includes(outcome)))
    || (decision==='unresolved' && (actualCredits!==null||outcome!==null))
    || (diagnosticCode!==null && !/^[A-Z][A-Z0-9_]{0,79}$/u.test(diagnosticCode))) throw fail();
  const key = paidResponseKey(reservationId);
  const { rows:[intent] } = await pool.query(`SELECT i.record,i.artifact_id FROM bronze.acquisition_intents i
    JOIN catalogo_ops.paid_requests p ON p.reservation_id=i.response_reservation_id
    WHERE i.idempotency_key=$1 AND i.status='completed' AND i.record->'context'=p.context`,[key]);
  if (!intent) throw fail();
  let replay;
  try { replay = await replayFirecrawlResponse({ idempotencyKey:key,repository,storage }); }
  catch (error) {
    // Only this codec error occurs after B checked authorization and complete
    // immutable bytes. HTTP/plaintext/empty evidence may close only as failed.
    if (error.code!=='RESPONSE_JSON') throw error;
    replay = { artifactId:intent.artifact_id,contractVersion:intent.record.context.contractVersion,
      statusCode:intent.record.http.statusCode,payload:null };
  }
  if (replay.contractVersion!==2 || replay.artifactId!==intent.artifact_id || (outcome==='succeeded' && paidOutcome(replay)!=='succeeded')) throw fail();
  const input = { reservationId,idempotencyKey,previousId,decision,actualCredits,evidenceReference,evidenceExcerpt,
    outcome,diagnosticCode,responseArtifactId:replay.artifactId,responseSha256:intent.record.artifact.sha256 };
  return inTransaction(pool,async (client) => (await client.query('SELECT catalogo_ops.review_paid_charge($1) AS review',[input])).rows[0].review);
}

export async function finishPaidTask(pool,{ reservationId,reviewId }) {
  return inTransaction(pool,async (client) => (await client.query('SELECT catalogo_ops.finish_paid_task($1,$2) AS result',[reservationId,reviewId])).rows[0].result);
}
