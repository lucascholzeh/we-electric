import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import * as operations from './operations.js';
import { acquireArtifact } from './acquisition/acquire.js';
import { validateSourceUrl } from './acquisition/http.js';
import { extractionPayload, loadApprovedExtractor, persistExtraction, validateExtractionOriginal } from './extraction/persist.js';
import { createCandidateRuntime } from './candidates/runtime.js';
import { createLocalWorkbookRuntime, extractLocalWorkbook } from './localWorkbookDeposit.js';
import { loadApprovedHtmlExtractor, prepareFirecrawlHtml, persistFirecrawlHtml } from './extraction/firecrawlHtml.js';
import { prepareFirecrawlPdf, persistFirecrawlPdf } from './extraction/firecrawlPdf.js';

export const LEASE_MS = 300_000;
export const MAX_TASKS = 100;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SAFE_CODES = new Set(['INVALID_TASK', 'SOURCE_UNAUTHORIZED', 'UNKNOWN_SOURCE', 'UNSAFE_URL',
  'UNSAFE_ADDRESS', 'UNSAFE_CONNECTION', 'INVALID_LIMIT', 'DOWNLOAD_TIMEOUT', 'DOWNLOAD_STREAM',
  'DOWNLOAD_STATUS', 'COMPRESSED_RESPONSE', 'UNSUPPORTED_MEDIA_TYPE', 'DOCUMENT_TOO_LARGE',
  'DOWNLOAD_NETWORK', 'TOO_MANY_REDIRECTS', 'UNSAFE_REDIRECT', 'RETENTION_FORBIDDEN',
  'INVALID_ACQUISITION', 'INVALID_CONTEXT', 'INVALID_DOWNLOAD', 'ORIGINAL_CHANGED', 'INVALID_ORIGINAL',
  'INVALID_RUN', 'LEASE_COMPLETION_FAILED', 'INVALID_COMMAND', 'LOCAL_ONLY', 'INVALID_LOCAL_CONFIG',
  'INVALID_EXTRACTION_JSON', 'EXTRACTOR_NOT_APPROVED', 'INVALID_EXTRACTION_TASK', 'EXTRACTION_OUTPUT_LIMIT',
  'EXTRACTION_CONFLICT', 'INPUT_HASH_MISMATCH', 'EXTRACTION_LEASE_REJECTED', 'EXTRACTION_AUTHORIZATION_REQUIRED',
  'EXTRACTION_FAILED', 'PARSER_INVALID_RESULT', 'PARSER_INPUT_LIMIT', 'PARSER_TIMEOUT', 'PARSER_OUTPUT_LIMIT',
  'PARSER_DOCKER_UNAVAILABLE', 'PARSER_PROCESS_FAILED', 'PARSER_CLEANUP_FAILED', 'PARSER_IMAGE_NOT_BUILT',
  'PDF_FORMAT', 'PDF_INVALID', 'PDF_ENCRYPTED', 'PDF_PAGE_LIMIT', 'PDF_ITEM_LIMIT', 'OUTPUT_LIMIT', 'DOCUMENT_SIZE',
  'INVALID_CANDIDATE_INPUT', 'INVALID_CANDIDATE_TASK', 'CANDIDATE_FAILED', 'CANDIDATE_INTEGRITY', 'CANDIDATE_CONFLICT',
  'CANDIDATE_UNSUPPORTED_LAYOUT', 'CANDIDATE_ADAPTER_NOT_APPROVED', 'INVALID_REVIEW_PROPOSAL', 'SILVER_REVIEW_CONFLICT',
  'SILVER_STALE_PROPOSAL', 'SILVER_IDENTITY_CHANGED', 'SILVER_LOCATOR_INVALID', 'IDENTITY_EVIDENCE_REQUIRED',
  'SILVER_CONTEXT_INCOMPATIBLE', 'SILVER_VALUE_INVALID', 'SILVER_EVIDENCE_VALUE_MISMATCH', 'SILVER_EVIDENCE_LIMIT',
  'SILVER_POLICY_LAYOUT_INCOMPATIBLE', 'LOCAL_WORKBOOK_NOT_APPROVED', 'LOCAL_WORKBOOK_INTEGRITY', 'LOCAL_WORKBOOK_PROVENANCE_PENDING',
  'BYD_DESCRIPTOR_NOT_APPROVED', 'BYD_UNSUPPORTED_LAYOUT', 'BYD_UNCLASSIFIED_ITEMS', 'BYD_SOURCE_RUN_INVALID', 'BYD_BATCH_RUN_INVALID',
  'FIAT_DESCRIPTOR_NOT_APPROVED', 'FIAT_UNSUPPORTED_LAYOUT', 'FIAT_UNCLASSIFIED_ITEMS', 'FIAT_SOURCE_CHAIN_INVALID',
  'DOCUMENTARY_MANIFEST_INVALID', 'DOCUMENTARY_MANIFEST_REQUIRED', 'DOCUMENTARY_MANIFEST_MISMATCH', 'DOCUMENTARY_BATCH_RUN_INVALID',
  'DOCUMENTARY_SOURCE_CHAIN_INVALID', 'VW_DESCRIPTOR_NOT_APPROVED', 'VW_UNSUPPORTED_LAYOUT', 'VW_UNCLASSIFIED_ITEMS',
  'FIRECRAWL_HTML_INVALID', 'FIRECRAWL_PDF_INVALID', 'RESPONSE_BYTES_MISSING', 'RESPONSE_NOT_COMPLETED', 'INVALID_RESPONSE', 'RESPONSE_JSON', 'RESPONSE_VERSION',
  'HTML_ENCODING', 'HTML_LIMIT', 'HTML_INVALID']);

export function diagnosticCode(error, fallback = 'ACQUISITION_FAILED') {
  return SAFE_CODES.has(error?.code) ? error.code : fallback;
}

export function runtimeError(code) { return Object.assign(new Error(code), { code }); }
function assertRun(runId) { if (!UUID.test(runId)) throw runtimeError('INVALID_RUN'); }
function assertLimit(limit) {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_TASKS) throw runtimeError('INVALID_LIMIT');
}

export async function loadInventory() {
  return JSON.parse(await readFile(new URL('./sources.json', import.meta.url), 'utf8'));
}

function seedContext(inventory, source, seed) {
  return {
    inventorySchemaVersion: inventory.schemaVersion, sourceKey: source.id,
    seedUrl: seed.url, documentType: seed.documentType,
    documentEditionLabel: seed.documentEditionLabel ?? null,
  };
}

function sameContext(left, right) {
  if (!left || Object.getPrototypeOf(left) !== Object.prototype) return false;
  const keys = Object.keys(right);
  return Object.keys(left).length === keys.length && keys.every((key) => left[key] === right[key]);
}

function retentionScopeAllows(source, seed) {
  // Legacy sources retain their reviewed DB authorization contract. A scoped
  // user declaration cannot grant retention to every other seed on the host.
  if (!Object.hasOwn(source, 'retentionAuthorization')) return true;
  const grant = source.retentionAuthorization;
  return grant?.basis === 'user_reported_in_person_permission' && grant.independentlyVerified === false
    && grant.scope === 'private_local_retention_and_extraction'
    && typeof grant.evidenceDocument === 'string' && grant.evidenceDocument.trim().length > 0
    && Array.isArray(grant.documentTypes) && grant.documentTypes.length > 0
    && grant.documentTypes.every((type) => ['technical_sheet_pdf', 'technical_sheet_html'].includes(type))
    && grant.documentTypes.includes(seed.documentType);
}

// The inventory describes candidates and network boundaries. Only bronze.sources
// grants retention; discovery never creates or updates that authorization.
export function createCatalogRuntime({ pool, inventory, repository, storage, http,
  queue = operations, acquire = acquireArtifact, workerId = 'catalogo-local',
  extractionRepository, extractorDescriptor, extractionRunner, extract = persistExtraction,
  candidateRepository, silverReviewRepository, candidateDescriptor, prepareCandidates, persistCandidates, checkReview, applyReview,
  localWorkbookRepository, workbookInputReader, firecrawlHtmlRepository, htmlExtractorDescriptor, htmlExtractionRunner, firecrawlPdfRepository }) {
  operations.assertCatalogPool(pool);
  function sourceInventory(sourceKey) {
    const source = inventory?.sources?.find((item) => item.id === sourceKey);
    if (!source) throw runtimeError('UNKNOWN_SOURCE');
    return source;
  }
  async function authorization(sourceKey) {
    const { rows: [source] } = await pool.query(
      'SELECT id,source_key,retention_allowed,terms FROM bronze.sources WHERE source_key=$1', [sourceKey]);
    return source?.source_key === sourceKey && UUID.test(source.id) && source.retention_allowed === true
      && typeof source.terms === 'string' && source.terms.trim() ? source : null;
  }
  async function discoverSeeds({ sourceKey, runKey }) {
    const source = sourceInventory(sourceKey);
    if (typeof runKey !== 'string' || !runKey.trim() || runKey.length > 250) throw runtimeError('INVALID_RUN');
    const stored = await authorization(sourceKey);
    if (!stored) return { status: 'blocked', sourceKey, code: 'SOURCE_UNAUTHORIZED', enqueued: 0 };
    const seeds = source.seeds.filter((seed) => retentionScopeAllows(source, seed));
    if (!seeds.length) return { status: 'blocked', sourceKey, code: 'SOURCE_UNAUTHORIZED', enqueued: 0 };
    // Validate the whole authorized seed set before the first write.
    for (const seed of seeds) validateSourceUrl(seed.url, source.allowedHosts, source.allowedPathPrefixes);
    const run = await queue.createRun(pool, { operation: 'acquire', idempotencyKey: runKey });
    const taskIds = [];
    for (const seed of seeds) {
      const payload = { sourceKey, sourceId: stored.id, url: seed.url, context: seedContext(inventory, source, seed) };
      const task = await queue.enqueue(pool, { runId: run.id, operation: 'acquire',
        idempotencyKey: createHash('sha256').update(`${sourceKey}\n${seed.url}`).digest('hex'), payload });
      taskIds.push(task.id);
    }
    return { status: 'ready', sourceKey, runId: run.id, enqueued: taskIds.length, taskIds };
  }
  async function runNext({ runId }) {
    assertRun(runId);
    const { rows:[kind] } = await pool.query("SELECT EXISTS(SELECT 1 FROM catalogo_ops.runs WHERE id=$1 AND operation='acquire_firecrawl') AS paid",[runId]);
    if (kind?.paid===true) throw runtimeError('INVALID_RUN');
    const lease = await queue.claimTask(pool, { runId, workerId, leaseMs: LEASE_MS });
    if (!lease) return null;
    const { task, attempt, token } = lease;
    let code;
    let artifact;
    try {
      const payload = task.payload;
      if (task.operation !== 'acquire' || task.run_id !== runId || !UUID.test(task.id) || !UUID.test(attempt?.id)
        || !UUID.test(token) || !payload || Object.getPrototypeOf(payload) !== Object.prototype
        || Object.keys(payload).length !== 4 || !['sourceKey', 'sourceId', 'url', 'context'].every((key) => Object.hasOwn(payload, key))) {
        throw runtimeError('INVALID_TASK');
      }
      const source = sourceInventory(payload.sourceKey);
      const seed = source.seeds.find((item) => item.url === payload.url);
      if (!seed || !sameContext(payload.context, seedContext(inventory, source, seed))) throw runtimeError('INVALID_TASK');
      if (!retentionScopeAllows(source, seed)) throw runtimeError('SOURCE_UNAUTHORIZED');
      validateSourceUrl(payload.url, source.allowedHosts, source.allowedPathPrefixes);
      const stored = await authorization(payload.sourceKey);
      if (!stored || stored.id !== payload.sourceId) throw runtimeError('SOURCE_UNAUTHORIZED');
      artifact = await acquire({
        source: { id: stored.id, retentionAllowed: true, usageTerms: stored.terms,
          edition: seed.documentEditionLabel ?? null, provenanceStatus: 'documented' },
        task: { id: task.id, runId }, url: seed.url, context: seedContext(inventory, source, seed),
        repository, storage, ...(http ? { http } : {}),
        httpOptions: { allowedHosts: [...source.allowedHosts],
          ...(source.allowedPathPrefixes ? { allowedPathPrefixes: [...source.allowedPathPrefixes] } : {}) },
      });
    } catch (error) { code = diagnosticCode(error); }
    try {
      const finished = await queue.finishTask(pool, { taskId: task.id, attemptId: attempt.id, token,
        ...(code ? { errorCode: code, retryDelayMs: 60_000 } : {}) });
      return { taskId: task.id, attemptId: attempt.id, status: finished.status,
        ...(code ? { errorCode: code } : { artifactId: artifact.artifact_id ?? artifact.id, reused: artifact.reused === true }) };
    } catch { throw runtimeError('LEASE_COMPLETION_FAILED'); }
  }
  async function runAll({ runId, limit = MAX_TASKS }) {
    assertRun(runId);
    assertLimit(limit);
    const results = [];
    while (results.length < limit) {
      const result = await runNext({ runId });
      if (!result) break;
      results.push(result);
    }
    return { runId, processed: results.length, limit, results };
  }
  async function status({ runId }) {
    assertRun(runId);
    // The administrative row and task totals must describe the same snapshot.
    const { rows: [snapshot] } = await pool.query(`SELECT r.id,r.operation,r.status AS "administrativeStatus",
      COALESCE((SELECT jsonb_agg(jsonb_build_object('status',c.status,'count',c.count) ORDER BY c.status)
        FROM (SELECT status,count(*)::int AS count FROM catalogo_ops.tasks
          WHERE run_id=r.id GROUP BY status) c),'[]'::jsonb) AS tasks
      FROM catalogo_ops.runs r WHERE r.id=$1`, [runId]);
    if (!snapshot) throw runtimeError('INVALID_RUN');
    const { tasks, ...run } = snapshot;
    const counts = new Map(tasks.map(({ status, count }) => [status, count]));
    let status;
    if (run.administrativeStatus === 'cancelled') status = 'cancelled';
    else if (counts.has('uncertain')) status = 'uncertain';
    else if (counts.has('running')) status = 'running';
    else if (counts.has('pending') || tasks.length === 0) status = 'pending';
    else if (counts.size === 1 && counts.has('succeeded')) status = 'succeeded';
    else if (counts.size === 1 && counts.has('cancelled')) status = 'cancelled';
    else if (counts.has('succeeded')) status = 'partial';
    else status = 'failed';
    return { run: { id: run.id, operation: run.operation, status, administrativeStatus: run.administrativeStatus }, tasks,
      ...(run.operation === 'normalize' && candidateRepository ? { semantic: await candidateRepository.runSummary(runId) } : {}) };
  }
  async function credits() {
    const budget = await queue.creditStatus(pool);
    // Evidence references and provider details can contain sensitive operator data.
    return { provider: 'firecrawl', paidConnectorEnabled: false, budget: budget ? {
      initialBalance: budget.initial_balance, maxCredits: budget.cap, committed: budget.committed,
      autoRechargeDisabled: budget.auto_recharge_disabled, verifiedAt: budget.verified_at,
    } : null };
  }
  async function approvedExtractor() { return extractorDescriptor ?? loadApprovedExtractor(); }
  async function approvedHtmlExtractor() { return htmlExtractorDescriptor ?? loadApprovedHtmlExtractor(); }
  async function enqueueFirecrawlHtml({ responseArtifactId, runKey }) {
    if (!UUID.test(responseArtifactId) || typeof runKey !== 'string' || !runKey.trim() || runKey.length > 250) throw runtimeError('INVALID_RUN');
    const payload = await prepareFirecrawlHtml({ responseArtifactId, descriptor: await approvedHtmlExtractor(),
      repository: firecrawlHtmlRepository, responseRepository: repository, storage, inventory });
    const run = await queue.createRun(pool, { operation: 'extract', idempotencyKey: runKey });
    const task = await queue.enqueue(pool, { runId: run.id, operation: 'extract', idempotencyKey: payload.extractionKey, payload });
    return { runId: run.id, taskId: task.id, bridgeKey: payload.bridgeKey, extractionKey: payload.extractionKey };
  }
  async function enqueueFirecrawlPdf({ responseArtifactId, runKey }) {
    if (!UUID.test(responseArtifactId) || typeof runKey !== 'string' || !runKey.trim() || runKey.length > 250) throw runtimeError('INVALID_RUN');
    const payload = await prepareFirecrawlPdf({ responseArtifactId, descriptor: await approvedExtractor(),
      repository: firecrawlPdfRepository, responseRepository: repository, storage, inventory });
    const run = await queue.createRun(pool, { operation: 'extract', idempotencyKey: runKey });
    const task = await queue.enqueue(pool, { runId: run.id, operation: 'extract', idempotencyKey: payload.extractionKey, payload });
    return { runId: run.id, taskId: task.id, bridgeKey: payload.bridgeKey, extractionKey: payload.extractionKey };
  }
  async function enqueueExtraction({ originalArtifactId, runKey }) {
    if (!UUID.test(originalArtifactId) || typeof runKey !== 'string' || !runKey.trim() || runKey.length > 250) throw runtimeError('INVALID_RUN');
    const original = await extractionRepository.getOriginal(originalArtifactId);
    if (original?.kind === 'local_submission') return workbookRuntime.enqueueWorkbookExtraction({ originalArtifactId, runKey });
    const payload = extractionPayload({ originalArtifactId, inputSha256: original?.sha256,
      extractorDescriptor: await approvedExtractor(), options: {} });
    validateExtractionOriginal(original, payload);
    const { rows: [source] } = await pool.query('SELECT retention_allowed,terms FROM bronze.sources WHERE id=$1', [original.source_id]);
    if (!source?.retention_allowed || source.terms !== original.usage_terms) throw runtimeError('SOURCE_UNAUTHORIZED');
    const run = await queue.createRun(pool, { operation: 'extract', idempotencyKey: runKey });
    const task = await queue.enqueue(pool, { runId: run.id, operation: 'extract', idempotencyKey: payload.extractionKey, payload });
    return { runId: run.id, taskId: task.id, extractionKey: payload.extractionKey };
  }
  async function assertExtractionRun(runId) {
    assertRun(runId);
    const { rows: [run] } = await pool.query('SELECT operation,status FROM catalogo_ops.runs WHERE id=$1', [runId]);
    if (!run || run.operation !== 'extract' || run.status === 'cancelled') throw runtimeError('INVALID_RUN');
  }
  async function extractNext({ runId }) {
    await assertExtractionRun(runId);
    const lease = await queue.claimTask(pool, { runId, workerId, leaseMs: LEASE_MS });
    if (!lease) return null;
    const { task, attempt, token } = lease;
    let artifact;
    let code;
    try {
      await assertExtractionRun(runId);
      if (task.operation !== 'extract' || task.run_id !== runId) throw runtimeError('INVALID_EXTRACTION_TASK');
      artifact = task.payload?.format === 'firecrawl_html'
        ? await persistFirecrawlHtml({ lease, payload: task.payload, approvedDescriptor: await approvedHtmlExtractor(),
          repository: firecrawlHtmlRepository, storage, inventory, ...(htmlExtractionRunner ? { runner: htmlExtractionRunner } : {}) })
        : task.payload?.format === 'firecrawl_pdf'
        ? await persistFirecrawlPdf({ lease, payload: task.payload, approvedDescriptor: await approvedExtractor(),
          repository: firecrawlPdfRepository, storage, inventory, ...(extractionRunner ? { runner: extractionRunner } : {}) })
        : task.payload?.format === 'local_workbook'
        ? await extractLocalWorkbook({ lease, payload: task.payload, repository: localWorkbookRepository, storage })
        : await extract({ lease, payload: task.payload, approvedDescriptor: await approvedExtractor(),
          repository: extractionRepository, storage, ...(extractionRunner ? { runner: extractionRunner } : {}) });
    } catch (error) { code = diagnosticCode(error, 'EXTRACTION_FAILED'); }
    try {
      const finished = await queue.finishTask(pool, {
        taskId: task.id, attemptId: attempt.id, token, requiredRunOperation: 'extract',
        ...(code ? { errorCode: code, retryDelayMs: 60_000 } : {}),
      });
      return { taskId: task.id, attemptId: attempt.id, status: finished.status,
        ...(code ? { errorCode: code } : { artifactId: artifact.id, reused: artifact.reused === true }) };
    } catch { throw runtimeError('LEASE_COMPLETION_FAILED'); }
  }
  async function extractAll({ runId, limit = MAX_TASKS }) {
    assertLimit(limit);
    await assertExtractionRun(runId);
    const results = [];
    while (results.length < limit) {
      const result = await extractNext({ runId });
      if (!result) break;
      results.push(result);
    }
    return { runId, processed: results.length, limit, results };
  }
  const workbookRuntime = createLocalWorkbookRuntime({ pool, storage, repository: localWorkbookRepository, queue, workerId, diagnosticCode, readInputs: workbookInputReader });
  return { discoverSeeds, runNext, runAll, status, credits, enqueueExtraction, enqueueFirecrawlHtml, enqueueFirecrawlPdf, extractNext, extractAll, ...workbookRuntime,
    ...createCandidateRuntime({ pool, storage, candidateRepository, silverReviewRepository, queue, workerId,
      candidateDescriptor, extractorDescriptor, prepareCandidates, persistCandidates, checkReview, applyReview }) };
}
