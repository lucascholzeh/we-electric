import { lstat, realpath, open, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonicalJson, extractionHash as hash, UUID } from './extraction/persist.js';
import { adaptInmetroWorkbook } from './extraction/inmetro.js';

export const WORKBOOK_DESCRIPTOR_SHA256 = '41691310f29c077821b7fab0000c429ca95223a36e086b3994086979523357ea';
export const WORKBOOK_SOURCE_KEY = 'inmetro-local-converted-quarantine-v1';
export const WORKBOOK_TERMS = 'Retenção privada operacional limitada aos quatro XLSX convertidos já recebidos e aceitos no plano oficial WE Electric em 2026-10-27 e aos seus resultados aprovados. Procedência oficial incompleta; não constitui licença INMETRO/fabricante nem autorização de redistribuição. Uso restrito a staging e revisão defer/reject; vedados publicação e complemento de evidência.';
export const WORKBOOK_POLICY = 'inmetro-local-xlsx-review-v1';
export const WORKBOOK_MEDIA = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const failure = (code = 'LOCAL_WORKBOOK_INTEGRITY') => Object.assign(new Error(code), { code });
const equal = (a, b) => canonicalJson(a) === canonicalJson(b);

export async function loadLocalWorkbookDescriptor() {
  const bytes = await readFile(new URL('../../../docs/catalogo/fixtures/inmetro-local-workbooks.json', import.meta.url));
  const descriptor = JSON.parse(bytes);
  if (hash(canonicalJson(descriptor)) !== WORKBOOK_DESCRIPTOR_SHA256) throw failure();
  const layout = await readFile(new URL('../../../docs/catalogo/fixtures/inmetro-layouts.json', import.meta.url));
  if (hash(layout) !== descriptor.layoutFileSha256 || !equal(JSON.parse(layout), descriptor.layout)) throw failure();
  return descriptor;
}
export function approvedWorkbook(descriptor, sha256) {
  if (typeof sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(sha256)) throw failure('LOCAL_WORKBOOK_NOT_APPROVED');
  const entry = descriptor.entries.find((v) => v.manifest.sha256 === sha256);
  if (!entry) throw failure('LOCAL_WORKBOOK_NOT_APPROVED');
  return entry;
}

// Every ancestor is checked before opening, then checked again after the bounded
// read. Reject junctions/symlinks even when their destination stays in the tree.
export async function readApprovedLocalFile(root, relative, expectedSize, expectedHash) {
  if (typeof relative !== 'string' || path.isAbsolute(relative) || /[:\\]/.test(relative)
    || relative.split('/').some((v) => !v || v === '.' || v === '..')) throw failure('LOCAL_WORKBOOK_NOT_APPROVED');
  const resolvedRoot = await realpath(root), target = path.resolve(root, ...relative.split('/'));
  const check = async () => {
    let current = root;
    if ((await lstat(current)).isSymbolicLink() || path.resolve(await realpath(current)) !== path.resolve(root)) throw failure();
    for (const segment of relative.split('/')) {
      current = path.join(current, segment);
      if ((await lstat(current)).isSymbolicLink()) throw failure();
    }
    const real = await realpath(target);
    if (path.relative(resolvedRoot, real).startsWith('..') || path.resolve(real) !== target) throw failure();
  };
  try {
    await check();
    const file = await open(target, 'r');
    try {
      const stat = await file.stat();
      if (!stat.isFile() || stat.size !== expectedSize || expectedSize < 1 || expectedSize > 16 * 1024 * 1024) throw failure();
      const bytes = Buffer.alloc(expectedSize + 1); let total = 0;
      for (;;) {
        const { bytesRead } = await file.read(bytes, total, bytes.length - total, null);
        total += bytesRead;
        if (total > expectedSize) throw failure();
        if (!bytesRead) break;
      }
      await check();
      if (total !== expectedSize || hash(bytes.subarray(0, total)) !== expectedHash) throw failure();
      return bytes.subarray(0, total);
    } finally { await file.close(); }
  } catch (error) { if (error.code?.startsWith('LOCAL_WORKBOOK_')) throw error; throw failure(); }
}
export async function readLocalWorkbookInputs(entry, root = ROOT) {
  const [bytes, rawBytes] = await Promise.all([
    readApprovedLocalFile(root, `we-electric-data/inmetro/${entry.manifest.originalFilename}`, entry.manifest.byteLength, entry.manifest.sha256),
    readApprovedLocalFile(root, `.catalogo-local/raw-review/${entry.manifest.rawFile}`, entry.rawJsonBytes, entry.rawJsonSha256),
  ]);
  return { bytes, rawBytes };
}
export function workbookPaths(sourceId, entry) {
  if (!UUID.test(sourceId)) throw failure();
  const base = `local-submissions/${sourceId}/${entry.manifest.sha256}`;
  return { input: `${base}/received.xlsx`, raw: `${base}/${entry.rawJsonSha256}.raw.json` };
}
export function workbookSubmissionManifest(entry) {
  return { schemaVersion: 1, descriptorSha256: WORKBOOK_DESCRIPTOR_SHA256, declaredKind: 'derived',
    officialParentArtifactId: null, provenanceStatus: 'incomplete', receivedFilename: entry.manifest.originalFilename,
    inputSha256: entry.manifest.sha256, byteLength: entry.manifest.byteLength, rawJsonSha256: entry.rawJsonSha256,
    rawJsonBytes: entry.rawJsonBytes, historicalManifest: entry.manifest };
}
export function workbookDepositPayload(sourceId, entry) {
  const identity = { format: 'local_workbook', sourceId, approvedSha256: entry.manifest.sha256, descriptorSha256: WORKBOOK_DESCRIPTOR_SHA256 };
  return { ...identity, depositKey: hash(canonicalJson(identity)) };
}
export function validateWorkbookRaw(rawBytes, entry, descriptor) {
  if (!Buffer.isBuffer(rawBytes) || rawBytes.length !== entry.rawJsonBytes || hash(rawBytes) !== entry.rawJsonSha256) throw failure();
  let workbook;
  try { workbook = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(rawBytes)); }
  catch { throw failure(); }
  if (hash(canonicalJson(workbook)) !== entry.canonicalResultSha256) throw failure();
  const output = adaptInmetroWorkbook({ workbook, manifest: entry.manifest, layout: descriptor.layout });
  if (output.candidates.length !== entry.candidateCount || hash(JSON.stringify(output)) !== entry.adapterOutputSha256
    || hash(canonicalJson(output)) !== entry.canonicalOutputSha256) throw failure();
  validateWorkbookLocators(output, workbook, descriptor.layout);
  return { workbook, output };
}
export function validateWorkbookLocators(output, workbook, layout) {
  const cells = new Map(workbook.sheets.flatMap((s) => s.cells.map((c) => [`${s.sheetIndex}:${c.row}:${c.column}`, c])));
  const resolve = (loc) => {
    const sheet = workbook.sheets[loc?.sheetIndex];
    if (!sheet || loc.sha256 !== workbook.input.sha256 || sheet.name !== loc.sheet
      || !Number.isSafeInteger(loc.row) || loc.row < 1 || !Number.isSafeInteger(loc.column) || loc.column < 1
      || loc.address !== `${String.fromCharCode(64 + Math.min(loc.column, 26))}${loc.row}` && loc.column <= 26
      || loc.column === 27 && loc.address !== `AA${loc.row}` || loc.column === 28 && loc.address !== `AB${loc.row}`
      || loc.column > 28) throw failure();
    return cells.get(`${loc.sheetIndex}:${loc.row}:${loc.column}`);
  };
  for (const candidate of output.candidates) {
    if (Object.keys(candidate.fields).length !== 28) throw failure();
    for (const col of layout.columns) {
      const field = candidate.fields[col.field];
      if (!field || field.locator.column !== col.column || field.locator.row !== candidate.locator.row) throw failure();
      const cell = resolve(field.locator), header = resolve(field.header.locator);
      if (!equal(field.original, cell ? { present: true, ...cell } : { present: false })
        || !equal(field.header.original, header) || header?.value !== col.header) throw failure();
      for (const ref of Object.values(field.contextEvidence)) if (ref !== null
        && (!equal(ref.locator, field.header.locator) || ref.header !== col.header)) throw failure();
    }
  }
}
export function workbookExtractionPayload(submission, entry) {
  const identity = { format: 'local_workbook', contractVersion: 1, originalArtifactId: submission.id,
    inputSha256: entry.manifest.sha256, descriptorSha256: WORKBOOK_DESCRIPTOR_SHA256, rawJsonSha256: entry.rawJsonSha256 };
  return { ...identity, extractionKey: hash(canonicalJson(identity)) };
}
export function workbookEnvelope(payload, workbook) {
  const { extractionKey, ...identity } = payload;
  const bytes = Buffer.from(canonicalJson({ ...identity, result: workbook }));
  return { bytes, sha256: hash(bytes), path: `extractions/${payload.originalArtifactId}/${extractionKey}.json` };
}
export function validateWorkbookSubmission(submission, source, manifest, entry) {
  if (!submission || submission.kind !== 'local_submission' || submission.parent_id !== null
    || submission.sha256 !== entry.manifest.sha256 || Number(submission.byte_length) !== entry.manifest.byteLength
    || submission.media_type !== WORKBOOK_MEDIA || submission.provenance_status !== 'incomplete'
    || submission.source_url !== null || submission.document_date !== null || submission.published_at !== null
    || submission.edition !== entry.manifest.declaredEditionLabel
    || source?.id !== submission.source_id || source.source_key !== WORKBOOK_SOURCE_KEY || source.kind !== 'local'
    || source.retention_allowed !== true || source.terms !== WORKBOOK_TERMS || submission.usage_terms !== source.terms
    || !equal(manifest, workbookSubmissionManifest(entry)) || submission.storage_bucket !== 'catalogo-artifacts'
    || submission.storage_path !== workbookPaths(source.id, entry).input) throw failure('SOURCE_UNAUTHORIZED');
}
export async function depositLocalWorkbook({ lease, payload, repository, storage, readInputs = readLocalWorkbookInputs }) {
  const descriptor = await loadLocalWorkbookDescriptor(), entry = approvedWorkbook(descriptor, payload?.approvedSha256);
  if (!equal(payload, workbookDepositPayload(payload.sourceId, entry))) throw failure('LOCAL_WORKBOOK_NOT_APPROVED');
  const paths = workbookPaths(payload.sourceId, entry);
  await repository.guard({ lease, payload });
  let bytes = await storage.getIfExists({ bucket: 'catalogo-artifacts', path: paths.input, sha256: entry.manifest.sha256 });
  let rawBytes = await storage.getIfExists({ bucket: 'catalogo-artifacts', path: paths.raw, sha256: entry.rawJsonSha256 });
  if (!bytes || !rawBytes) {
    const local = await readInputs(entry);
    bytes ??= local.bytes; rawBytes ??= local.rawBytes;
  }
  if (bytes.length !== entry.manifest.byteLength || hash(bytes) !== entry.manifest.sha256) throw failure();
  validateWorkbookRaw(rawBytes, entry, descriptor);
  await storage.putImmutable({ bucket: 'catalogo-artifacts', path: paths.input, bytes, sha256: entry.manifest.sha256, mediaType: WORKBOOK_MEDIA });
  await storage.putImmutable({ bucket: 'catalogo-artifacts', path: paths.raw, bytes: rawBytes, sha256: entry.rawJsonSha256, mediaType: 'application/json' });
  return repository.recordDeposit({ lease, payload });
}
export async function extractLocalWorkbook({ lease, payload, repository, storage }) {
  const descriptor = await loadLocalWorkbookDescriptor(), entry = approvedWorkbook(descriptor, payload?.inputSha256);
  const { submission, source, manifest } = await repository.getSubmission(payload.originalArtifactId);
  validateWorkbookSubmission(submission, source, manifest, entry);
  if (!equal(payload, workbookExtractionPayload(submission, entry))) throw failure('LOCAL_WORKBOOK_NOT_APPROVED');
  await repository.guard({ lease, payload });
  const bytes = await storage.get({ bucket: submission.storage_bucket, path: submission.storage_path, sha256: submission.sha256 });
  if (bytes.length !== entry.manifest.byteLength) throw failure();
  const rawBytes = await storage.get({ bucket: 'catalogo-artifacts', path: workbookPaths(source.id, entry).raw, sha256: entry.rawJsonSha256 });
  const { workbook } = validateWorkbookRaw(rawBytes, entry, descriptor);
  const encoded = workbookEnvelope(payload, workbook);
  await storage.putImmutable({ bucket: 'catalogo-artifacts', path: encoded.path, bytes: encoded.bytes, sha256: encoded.sha256, mediaType: 'application/json' });
  return repository.recordExtraction({ lease, payload, encoded });
}

export function createLocalWorkbookRuntime({ pool, storage, repository, queue, workerId, diagnosticCode, readInputs = readLocalWorkbookInputs }) {
  const validRunKey = (key) => { if (typeof key !== 'string' || !key.trim() || key.length > 250) throw failure('INVALID_RUN'); };
  async function enqueueWorkbook({ approvedSha256, runKey }) {
    validRunKey(runKey);
    const descriptor = await loadLocalWorkbookDescriptor(), entry = approvedWorkbook(descriptor, approvedSha256);
    const source = await repository.getSource();
    // Validate every local byte and raw schema before creating even a queue row.
    const inputs = await readInputs(entry);
    validateWorkbookRaw(inputs.rawBytes, entry, descriptor);
    const payload = workbookDepositPayload(source.id, entry);
    const run = await queue.createRun(pool, { operation: 'acquire', idempotencyKey: runKey });
    const task = await queue.enqueue(pool, { runId: run.id, operation: 'acquire', idempotencyKey: payload.depositKey, payload });
    return { runId: run.id, taskId: task.id, depositKey: payload.depositKey };
  }
  async function enqueueWorkbookExtraction({ originalArtifactId, runKey }) {
    validRunKey(runKey);
    const descriptor = await loadLocalWorkbookDescriptor(), { submission, source, manifest } = await repository.getSubmission(originalArtifactId);
    const entry = approvedWorkbook(descriptor, submission?.sha256);
    validateWorkbookSubmission(submission, source, manifest, entry);
    const payload = workbookExtractionPayload(submission, entry);
    const run = await queue.createRun(pool, { operation: 'extract', idempotencyKey: runKey });
    const task = await queue.enqueue(pool, { runId: run.id, operation: 'extract', idempotencyKey: payload.extractionKey, payload });
    return { runId: run.id, taskId: task.id, extractionKey: payload.extractionKey };
  }
  async function workbooksAll({ runId, limit = 100 }) {
    if (!UUID.test(runId) || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) throw failure('INVALID_RUN');
    const { rows: [run] } = await pool.query('SELECT operation,status FROM catalogo_ops.runs WHERE id=$1', [runId]);
    if (run?.operation !== 'acquire' || run.status === 'cancelled') throw failure('INVALID_RUN');
    const results = [];
    while (results.length < limit) {
      const lease = await queue.claimTask(pool, { runId, workerId, leaseMs: 300_000 });
      if (!lease) break;
      let result, errorCode;
      try { result = await depositLocalWorkbook({ lease, payload: lease.task.payload, repository, storage, readInputs }); }
      catch (error) { errorCode = diagnosticCode(error, 'LOCAL_WORKBOOK_INTEGRITY'); }
      const done = await queue.finishTask(pool, { taskId: lease.task.id, attemptId: lease.attempt.id, token: lease.token,
        requiredRunOperation: 'acquire', ...(errorCode ? { errorCode, retryDelayMs: 60_000 } : {}) });
      results.push({ taskId: lease.task.id, status: done.status, ...(errorCode ? { errorCode } : result) });
    }
    return { runId, processed: results.length, limit, results };
  }
  return { enqueueWorkbook, enqueueWorkbookExtraction, workbooksAll };
}
