// Disposable PostgreSQL, actual restricted logins and immutable loopback Storage.
// Reads the authorized captured response B; never acquires or contacts a provider.
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import pg from 'pg';
import { parse } from 'dotenv';
import { manageLocal } from './supabase-local.mjs';
import { LOCAL_DATABASE_URL, LOCAL_SUPABASE_URL } from '../src/localSafety.js';
import { loadLocalRoleOptions } from '../src/catalogo/localRoles.js';
import { ArtifactRepository } from '../src/catalogo/artifactRepository.js';
import { FirecrawlPdfRepository } from '../src/catalogo/firecrawlPdfRepository.js';
import { PrivateLocalStorage } from '../src/catalogo/privateStorage.js';
import * as queue from '../src/catalogo/operations.js';
import { persistFirecrawlResponse, replayFirecrawlResponse } from '../src/catalogo/acquisition/response.js';
import { canonicalJson, extractionHash, loadApprovedExtractor } from '../src/catalogo/extraction/persist.js';
import { prepareFirecrawlPdf, persistFirecrawlPdf, deriveFirecrawlPdf,
  firecrawlPdfEnvelope, firecrawlPdfPayload } from '../src/catalogo/extraction/firecrawlPdf.js';
import { extractPdfIsolated, HTML_PARSER_MANIFEST, PARSER_MANIFEST } from '../src/catalogo/extraction/isolatedRunner.js';
import { syntheticPdf } from './fixtures/pdf.mjs';
import { createCatalogRuntime, loadInventory } from '../src/catalogo/runtime.js';

process.env.WE_ENV = 'local';
const evidence = new URL('../../.catalogo-local/firecrawl-pdf/verification.json', import.meta.url);
await mkdir(new URL('.', evidence), { recursive: true });
await writeFile(evidence, JSON.stringify({ status: 'RUNNING', startedAt: new Date().toISOString(), externalProviderCalls: 0, paidCalls: 0 }) + '\n');
const suffix = randomBytes(6).toString('hex');
const database = `catalogo_pdf_bridge_${suffix}`;
const directory = new URL('../supabase/migrations/', import.meta.url);
const names = (await readdir(directory)).filter((name) => /^\d{14}_[a-z0-9_]+\.sql$/u.test(name)).sort();
assert.equal(names.length, 12); assert.ok(names.at(-1).endsWith('_catalogo_firecrawl_pdf.sql'));
const hashes = await Promise.all(names.map(async (name) => ({ name, sha256: extractionHash(await readFile(new URL(name, directory))) })));
const imageHashes = await Promise.all([HTML_PARSER_MANIFEST, PARSER_MANIFEST].map(async (path) => ({ path, sha256: extractionHash(await readFile(path)) })));
const descriptor = await loadApprovedExtractor();
const checks = []; const uploaded = new Set(); const pools = [];
let fixture; let created = false; let connected = false; let mainState; let versions; let failure; let parserCalls = 0; let rawResult; let realInput;
let approvedContainerRuns = 0; let actualSample;
let externalCalls = 0; let paidCalls = 0;
const nativeFetch = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  const parsed = new URL(url);
  if (parsed.hostname !== '127.0.0.1' || parsed.port !== '15421') { externalCalls++; throw new Error('External network forbidden by bridge verifier'); }
  return nativeFetch(url, options);
};
const forbidden = () => { paidCalls++; throw new Error('Acquisition or paid adapter forbidden'); };
const settings = parse(await readFile(new URL('../.env.catalogo.local', import.meta.url), 'utf8'));
const storageConfig = { url: LOCAL_SUPABASE_URL, key: settings.SUPABASE_SERVICE_ROLE_KEY };
const privateStorage = new PrivateLocalStorage(storageConfig);
const storage = { assertPrivateLocal: privateStorage.assertPrivateLocal.bind(privateStorage), getIfExists: privateStorage.getIfExists.bind(privateStorage),
  putImmutable: async (object) => { uploaded.add(object.path); return privateStorage.putImmutable(object); } };
const admin = new pg.Client({ connectionString: LOCAL_DATABASE_URL });
const check = async (name, body) => { await body(); checks.push(name); process.stdout.write(`PASS ${name}\n`); };
const scalar = async (sql, values = [], client = fixture) => Object.values((await client.query(sql, values)).rows[0])[0];
const principalState = () => admin.query(`SELECT (SELECT jsonb_agg(to_jsonb(s) ORDER BY id) FROM bronze.sources s) AS sources,
 (SELECT jsonb_agg(to_jsonb(a) ORDER BY id) FROM bronze.artifacts a) AS artifacts,
 (SELECT jsonb_agg(to_jsonb(i) ORDER BY idempotency_key) FROM bronze.acquisition_intents i) AS intents,
 (SELECT jsonb_agg(to_jsonb(a) ORDER BY idempotency_key) FROM bronze.acquisitions a) AS acquisitions,
 (SELECT jsonb_agg(to_jsonb(r) ORDER BY id) FROM catalogo_ops.credit_reservations r) AS reservations,
 (SELECT jsonb_agg(to_jsonb(a) ORDER BY id) FROM catalogo_ops.attempts a) AS attempts,
 (SELECT jsonb_agg(to_jsonb(b)) FROM catalogo_ops.credit_budgets b) AS budgets,
 (SELECT jsonb_agg(to_jsonb(p) ORDER BY id) FROM catalogo_ops.paid_policies p) AS paid_policies,
 (SELECT jsonb_agg(to_jsonb(p) ORDER BY reservation_id) FROM catalogo_ops.paid_requests p) AS paid_requests,
 (SELECT jsonb_agg(to_jsonb(p) ORDER BY id) FROM catalogo_ops.paid_charge_reviews p) AS paid_reviews,
 (SELECT jsonb_agg(to_jsonb(p) ORDER BY reservation_id) FROM catalogo_ops.paid_task_finishes p) AS paid_finishes,
 (SELECT count(*) FROM silver.candidates) AS candidates,(SELECT count(*) FROM silver.vehicles) AS vehicles,
 (SELECT count(*) FROM silver.observations) AS observations,(SELECT count(*) FROM gold.vehicles) AS gold`);
async function removeObjects(paths) {
  if (!paths.length) return;
  for (const path of paths) assert(uploaded.has(path), 'Cleanup is limited to owned fixture objects');
  const response = await fetch(`${storageConfig.url}/storage/v1/object/catalogo-artifacts`, { method: 'DELETE', redirect: 'error', signal: AbortSignal.timeout(30000),
    headers: { authorization: `Bearer ${storageConfig.key}`, apikey: storageConfig.key, 'content-type': 'application/json' }, body: JSON.stringify({ prefixes: paths }) });
  assert.ok(response.ok, `Owned fixture Storage cleanup failed (${response.status})`); await response.arrayBuffer();
}

try {
  await manageLocal('check'); await privateStorage.assertPrivateLocal();
  await admin.connect(); connected = true;
  versions = (await admin.query('SELECT version FROM supabase_migrations.schema_migrations ORDER BY version')).rows;
  assert.ok([11, 12].includes(versions.length)); assert.deepEqual(versions, names.slice(0, versions.length).map((name) => ({ version: name.slice(0, 14) })));
  mainState = (await principalState()).rows;
  const mainOptions = await loadLocalRoleOptions('ingest');
  const mainIngest = new pg.Pool({ ...mainOptions, max: 4 }); pools.push(mainIngest);
  const donorId = 'db012e77-0b76-4eda-b473-e0233750b0b1';
  const donor = (await mainIngest.query(`SELECT i.record,row_to_json(a) AS response FROM bronze.acquisition_intents i
    JOIN bronze.artifacts a ON a.id=i.artifact_id WHERE a.id=$1 AND i.status='completed'`, [donorId])).rows[0];
  assert.ok(donor); assert.equal(donor.response.sha256, '84a185684e973931c72b1d12a7c20ae88970aed3cf5c609ac8922e06ec93d70e');
  const donorReplay = await replayFirecrawlResponse({ idempotencyKey: donor.record.idempotencyKey, repository: new ArtifactRepository(mainIngest), storage });
  const rawBytes = await storage.getIfExists({ bucket: donor.response.storage_bucket, path: donor.response.storage_path, sha256: donor.response.sha256 });
  assert.equal(rawBytes.length, Number(donor.response.byte_length));
  await admin.query(`CREATE DATABASE ${database}`); created = true;
  const fixtureUrl = new URL(LOCAL_DATABASE_URL); fixtureUrl.pathname = `/${database}`;
  fixture = new pg.Client({ connectionString: fixtureUrl.href }); await fixture.connect();
  await fixture.query(`CREATE SCHEMA storage; CREATE TABLE storage.buckets(id text PRIMARY KEY,name text,public boolean,file_size_limit bigint);
    CREATE TABLE storage.objects(id uuid PRIMARY KEY,bucket_id text,name text);
    ALTER TABLE storage.buckets ENABLE ROW LEVEL SECURITY; ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY`);
  for (const name of names) {
    let sql = await readFile(new URL(name, directory), 'utf8');
    if (name.endsWith('_catalogo_foundation.sql')) sql = sql.replace(/DO \$\$[\s\S]*?END \$\$;/u, '-- Reuse unchanged installed cluster roles in this disposable database.');
    await fixture.query(sql);
  }
  async function restricted(kind) {
    const options = await loadLocalRoleOptions(kind); const url = new URL(options.connectionString); url.pathname = `/${database}`;
    const pool = new pg.Pool({ ...options, connectionString: url.href, max: 8 }); pools.push(pool); return pool;
  }
  const ingest = await restricted('ingest'); const reviewer = await restricted('reviewer');
  const repository = new FirecrawlPdfRepository(ingest); const responseRepository = new ArtifactRepository(ingest);
  const inventory = await loadInventory();
  const source = async (key, kind, terms) => (await reviewer.query(`INSERT INTO bronze.sources(source_key,kind,name,terms,retention_allowed)
    VALUES($1,$2,'Offline PDF bridge fixture',$3,true) RETURNING *`, [key, kind, terms])).rows[0];
  const target = await source(donor.record.context.target.sourceKey, 'manufacturer', donor.record.context.target.usageTerms);
  const provider = await source('firecrawl', 'complementary', donor.record.context.provider.usageTerms);
  const authorize = () => scalar(`INSERT INTO catalogo_ops.response_authorizations(target_source_id,provider_source_id,target_terms,provider_terms,
    processing_reference,provider_retention_reference) VALUES($1,$2,$3,$4,'Offline synthetic processing','Offline synthetic retention') RETURNING id`,
  [target.id, provider.id, target.terms, provider.terms], reviewer);
  await reviewer.query("SELECT catalogo_ops.verify_credit_budget(500,true,'Offline fixture budget',1,'Offline fixture estimate')");
  await queue.approvePaidPolicy(reviewer, { idempotencyKey: 'offline-pdf-fixture-policy', availableBalance: 500,
    hostedReference: 'Synthetic offline-only fixture approval', balanceReference: 'Synthetic fixture balance',
    rechargeReference: 'Synthetic no purchases or recharge', costReference: 'Synthetic fixed one credit request',
    accountOptionsReference: 'Synthetic fixed request fixture options' });
  const toSource = (row) => ({ id: row.id, sourceKey: row.source_key, usageTerms: row.terms, retentionAllowed: true });
  async function capture(bytes = rawBytes) {
    const authorizationId = await authorize();
    const run = await queue.createRun(ingest, { operation: 'acquire_firecrawl', idempotencyKey: randomUUID() });
    await queue.enqueue(ingest, { runId: run.id, operation: 'acquire_firecrawl', idempotencyKey: randomUUID(), maxAttempts: 1,
      payload: { targetSourceId: target.id, providerSourceId: provider.id, authorizationId, url: donor.record.context.target.url } });
    const lease = await queue.claimTask(ingest, { runId: run.id, workerId: 'offline-pdf-fixture', leaseMs: 300000 });
    const reservationId = await queue.inTransaction(ingest, async (client) =>
      (await client.query('SELECT * FROM catalogo_ops.reserve_paid_request($1,$2)', [lease.attempt.id, lease.token])).rows[0].reservation_id);
    const response = await persistFirecrawlResponse({ capture: { bytes, byteLength: bytes.length, statusCode: 200,
      contractVersion: 2, receivedAt: donor.record.artifact.acquiredAt, endpoint: 'https://api.firecrawl.dev/v2/scrape',
      headers: { contentType: 'application/json', date: null, retryAfter: null } }, credential: 'offline-synthetic-credential',
    targetSource: toSource(target), providerSource: toSource(provider), targetUrl: donor.record.context.target.url,
    task: { id: lease.task.id, runId: run.id }, attemptId: lease.attempt.id, reservationId, authorizationId, repository: responseRepository, storage });
    await queue.uncertainCredits(ingest, reservationId);
    return { response, authorizationId, captureRunId: run.id, captureLease: lease, reservationId };
  }
  const cachedRunner = async ({ bytes }) => { parserCalls++; assert.equal(extractionHash(bytes), realInput.manifest.pdfSha256); return structuredClone(rawResult); };
  async function task(input, leaseMs = 300000) {
    const payload = await prepareFirecrawlPdf({ responseArtifactId: input.response.id, descriptor, repository, responseRepository, storage, inventory });
    const run = await queue.createRun(ingest, { operation: 'extract', idempotencyKey: randomUUID() });
    await queue.enqueue(ingest, { runId: run.id, operation: 'extract', idempotencyKey: payload.extractionKey, payload });
    const lease = await queue.claimTask(ingest, { runId: run.id, workerId: 'offline-pdf-fixture', leaseMs });
    return { ...input, lease, payload, approvedDescriptor: descriptor, repository, storage, inventory, runner: cachedRunner };
  }
  const input = async () => task(await capture());
  const delegate = (overrides) => Object.assign(Object.fromEntries(['withExtractionLock', 'withAuthorizedPdf', 'recordDerived', 'recordExtraction'].map((key) => [key, repository[key].bind(repository)])), overrides);
  const record = (i, mode = 'check', value = {}) => ingest.query('SELECT catalogo_ops.record_firecrawl_pdf($1,$2,$3,$4,$5,$6)', [i.lease.task.id, i.lease.attempt.id, i.lease.token, i.payload, mode, value]);
  const count = (i) => scalar('SELECT count(*)::int FROM bronze.artifacts WHERE parent_id=$1', [i.response.id]);
  const fixturePaidState = () => scalar(`SELECT jsonb_build_object(
    'reservations',(SELECT jsonb_agg(to_jsonb(r) ORDER BY id) FROM catalogo_ops.credit_reservations r),
    'budgets',(SELECT jsonb_agg(to_jsonb(b)) FROM catalogo_ops.credit_budgets b),
    'requests',(SELECT jsonb_agg(to_jsonb(p) ORDER BY reservation_id) FROM catalogo_ops.paid_requests p),
    'captureAttempts',(SELECT jsonb_agg(to_jsonb(a) ORDER BY a.id) FROM catalogo_ops.attempts a
      JOIN catalogo_ops.tasks t ON t.id=a.task_id WHERE t.operation='acquire_firecrawl'))`);

  await check('restricted-logins-private-function-rls-and-append-only-manifest', async () => {
    for (const pool of [ingest, reviewer]) assert.equal(await scalar('SELECT rolsuper OR rolbypassrls FROM pg_roles WHERE rolname=current_user', [], pool), false);
    assert.equal(await scalar("SELECT has_function_privilege(current_user,'catalogo_ops.record_firecrawl_pdf(uuid,uuid,uuid,jsonb,text,jsonb)','EXECUTE')", [], reviewer), false);
    for (const role of ['catalogo_api', 'catalogo_publisher', 'anon', 'authenticated', 'service_role']) {
      assert.equal(await scalar("SELECT has_table_privilege($1,'bronze.firecrawl_pdf_derivations','SELECT')", [role]), false);
      assert.equal(await scalar("SELECT has_function_privilege($1,'catalogo_ops.record_firecrawl_pdf(uuid,uuid,uuid,jsonb,text,jsonb)','EXECUTE')", [role]), false);
    }
    assert.equal(await scalar("SELECT relrowsecurity FROM pg_class WHERE oid='bronze.firecrawl_pdf_derivations'::regclass"), true);
    assert.equal(await scalar(`SELECT EXISTS(SELECT 1 FROM unnest(proconfig) c WHERE c IN ('search_path=""','search_path='))
      FROM pg_proc WHERE oid='catalogo_ops.record_firecrawl_pdf(uuid,uuid,uuid,jsonb,text,jsonb)'::regprocedure`), true);
    for (const sql of ['DELETE FROM bronze.firecrawl_pdf_derivations', "UPDATE bronze.firecrawl_pdf_derivations SET bridge_key='changed'", 'INSERT INTO bronze.firecrawl_pdf_derivations SELECT * FROM bronze.firecrawl_pdf_derivations']) await assert.rejects(ingest.query(sql), { code: '42501' });
  });
  await check('v2-shaped-legacy-page-reservation-cannot-stand-in-for-committed-c2-request', async () => {
    const run = await queue.createRun(ingest, { operation: 'acquire', idempotencyKey: randomUUID() });
    await queue.enqueue(ingest, { runId: run.id, operation: 'synthetic-page-capture', idempotencyKey: randomUUID() });
    const lease = await queue.claimTask(ingest, { runId: run.id, workerId: 'offline-pdf-negative-fixture', leaseMs: 300000 });
    const reservationId = await queue.reserveCredits(ingest, { attemptId: lease.attempt.id, pages: 1, token: lease.token });
    const authorizationId = await authorize();
    const response = await persistFirecrawlResponse({ capture: { bytes: rawBytes, byteLength: rawBytes.length, statusCode: 200,
      contractVersion: 2, receivedAt: donor.record.artifact.acquiredAt, endpoint: 'https://api.firecrawl.dev/v2/scrape',
      headers: { contentType: 'application/json', date: null, retryAfter: null } }, credential: 'offline-synthetic-credential',
    targetSource: toSource(target), providerSource: toSource(provider), targetUrl: donor.record.context.target.url,
    task: { id: lease.task.id, runId: run.id }, attemptId: lease.attempt.id, reservationId, authorizationId, repository: responseRepository, storage });
    await assert.rejects(repository.getResponse(response.id), /FIRECRAWL_PDF_INVALID/u);
    const payload = firecrawlPdfPayload({ responseArtifactId: response.id, responseSha256: donor.response.sha256, extractorDescriptor: descriptor });
    const extractionRun = await queue.createRun(ingest, { operation: 'extract', idempotencyKey: randomUUID() });
    await queue.enqueue(ingest, { runId: extractionRun.id, operation: 'extract', idempotencyKey: payload.extractionKey, payload });
    const extractionLease = await queue.claimTask(ingest, { runId: extractionRun.id, workerId: 'offline-pdf-negative-fixture', leaseMs: 300000 });
    await assert.rejects(record({ lease: extractionLease, payload }), /FIRECRAWL_PDF_INVALID/u);
    assert.equal(await count({ response }), 0);
  });
  function encodedPdf(bytes) {
    const envelope = structuredClone(donorReplay.payload);
    envelope.data.rawHtml = bytes.toString('base64');
    return Buffer.from(JSON.stringify(envelope));
  }
  await check('synthetic-valid-invalid-truncated-encrypted-and-page-limited-pdf-before-first-derive', async () => {
    const valid = await task(await capture(encodedPdf(syntheticPdf())));
    approvedContainerRuns++;
    const child = await persistFirecrawlPdf({ ...valid, runner: undefined });
    assert.equal(await count(valid), 1); assert.equal(child.kind, 'extraction');
    const invalids = [[Buffer.from('%PDF-1.7\nnot a document'), /PDF_INVALID/u],
      [syntheticPdf().subarray(0, 40), /PDF_INVALID/u], [syntheticPdf({ encryptedPassword: 'fixture' }), /PDF_ENCRYPTED/u],
      [syntheticPdf({ pages: 501 }), /PDF_PAGE_LIMIT/u]];
    for (const [bytes, error] of invalids) {
      const i = await task(await capture(encodedPdf(bytes)));
      approvedContainerRuns++;
      await assert.rejects(persistFirecrawlPdf({ ...i, runner: undefined }), error);
      assert.equal(await count(i), 0);
      assert.equal(await scalar('SELECT count(*)::int FROM bronze.firecrawl_pdf_derivations WHERE response_artifact_id=$1', [i.response.id]), 0);
      assert.equal([...uploaded].filter((path) => path.startsWith(`firecrawl-pdf/${i.payload.bridgeKey}/`)).length, 0);
    }
  });
  let first;
  await check('real-approved-container-extraction-deterministic-durable-and-local-locators', async () => {
    const i = await input();
    const row = await repository.getResponse(i.response.id);
    realInput = deriveFirecrawlPdf({ replay: { ...donorReplay, artifactId: i.response.id }, ...row, payload: i.payload, inventory });
    assert.equal(realInput.bytes.length, 1666612); assert.equal(realInput.manifest.fieldLength, 2222152);
    assert.equal(realInput.manifest.fieldSha256, '84a15c5fa5fa394c5c21a214f3c3d8d5f1784fd9c65395f13c25e60266436fd1');
    approvedContainerRuns++;
    first = await persistFirecrawlPdf({ ...i, runner: undefined });
    const bytes = await storage.getIfExists({ bucket: first.storage_bucket, path: first.storage_path, sha256: first.sha256 });
    const envelope = JSON.parse(bytes.toString('utf8')); rawResult = envelope.result;
    assert.ok(rawResult.pages.length > 0);
    const locatedText = rawResult.pages.flatMap((page) => page.items.filter((item) => item.str.trim()).map((item) => ({
      page: page.pageNumber, itemIndex: item.itemIndex, text: item.str, transform: item.transform, width: item.width, height: item.height })));
    assert.ok(locatedText.some((item) => /Corolla|Cross|COROLLA|CROSS/u.test(item.text)));
    actualSample = locatedText.slice(0, 12);
    assert.ok(actualSample.every((item) => item.transform.length === 6 && item.transform.every(Number.isFinite)));
    const derived = await scalar('SELECT to_jsonb(a) FROM bronze.artifacts a WHERE id=$1', [first.parent_id]);
    assert.equal(derived.kind, 'derived'); assert.equal(derived.parent_id, i.response.id); assert.equal(derived.source_id, target.id);
    assert.equal(derived.provenance_status, 'incomplete'); assert.equal(derived.source_url, donor.record.context.target.url);
    assert.equal((await count(i)), 1); assert.equal(await scalar('SELECT count(*)::int FROM bronze.artifacts WHERE parent_id=$1', [derived.id]), 1);
    assert.equal(firecrawlPdfEnvelope(i.payload, derived, realInput.manifest, rawResult).sha256, first.sha256);
    approvedContainerRuns++;
    const twice = await extractPdfIsolated({ bytes: realInput.bytes }); assert.equal(canonicalJson(twice), canonicalJson(rawResult));
    const callsBefore = parserCalls; const reused = await persistFirecrawlPdf(i);
    assert.equal(reused.id, first.id); assert.equal(reused.reused, true); assert.equal(parserCalls, callsBefore);
    const secondRun = await task(i); const acrossRuns = await persistFirecrawlPdf(secondRun);
    assert.equal(acrossRuns.id, first.id); assert.equal(acrossRuns.run_id, first.run_id); assert.equal(acrossRuns.reused, true);
  });
  await check('closed-sql-payload-manifest-parent-and-storage-path-guards', async () => {
    const i = await input();
    for (const changed of [{ ...i.payload, options: { unsafe: true } }, { ...i.payload, extractionKey: 'a'.repeat(64) },
      { ...i.payload, responseSha256: 'b'.repeat(64) }, { ...i.payload, extractorDescriptor: { ...descriptor, imageId: 'sha256:' + 'c'.repeat(64) } }]) {
      await assert.rejects(record({ ...i, payload: changed }));
    }
    await assert.rejects(record({ ...i, lease: { ...i.lease, token: randomUUID() } }), /EXTRACTION_LEASE_REJECTED/u);
    const m = structuredClone(realInput.manifest); m.responseArtifactId = i.response.id; m.bridgeKey = i.payload.bridgeKey;
    const row = await repository.getResponse(i.response.id); m.target = row.record.context.target; m.provider = row.record.context.provider; m.authorizationId = row.record.context.authorizationId;
    for (const mutation of [{ ...m, field: '$.data.markdown' }, { ...m, pdfSha256: null }, { ...m, byteLength: 1.5 },
      { ...m, fieldLength: m.fieldLength + 4 }, { ...m, encoding: 'utf8' }, { ...m, target: m.provider }, { ...m, extra: true }]) await assert.rejects(record(i, 'derive', mutation));
    await assert.rejects(record(i, 'extract', { sha256: 'a'.repeat(64), byteLength: 2 }));
    await assert.rejects(ingest.query(`INSERT INTO bronze.artifacts(source_id,run_id,kind,parent_id,sha256,storage_path,media_type,byte_length,usage_terms,provenance_status)
      VALUES($1,$2,'derived',$3,$4,$5,'application/pdf',1,$6,'incomplete')`, [target.id, i.lease.task.run_id, i.response.id, 'a'.repeat(64), `firecrawl-pdf/${i.payload.bridgeKey}/manual.pdf`, target.terms]), /FIRECRAWL_(PDF|HTML)_INVALID/u);
    assert.equal(await count(i), 0);
    // A reserved path is guarded even without a response parent; a PDF parent
    // is guarded even when the attacker supplies an unrelated path.
    await assert.rejects(ingest.query(`INSERT INTO bronze.artifacts(source_id,run_id,kind,sha256,storage_path,media_type,byte_length,usage_terms,provenance_status)
      VALUES($1,$2,'derived',$3,$4,'application/pdf',1,$5,'incomplete')`,
    [target.id, i.lease.task.run_id, 'a'.repeat(64), `firecrawl-pdf/${i.payload.bridgeKey}/direct.pdf`, target.terms]), /FIRECRAWL_PDF_INVALID/u);
    await assert.rejects(ingest.query(`INSERT INTO bronze.artifacts(source_id,run_id,kind,parent_id,sha256,storage_path,media_type,byte_length,usage_terms,provenance_status)
      VALUES($1,$2,'extraction',$3,$4,$5,'application/json',1,$6,'incomplete')`,
    [target.id, i.lease.task.run_id, first.parent_id, 'a'.repeat(64), `manual/${randomUUID()}`, target.terms]), /FIRECRAWL_PDF_INVALID/u);
  });
  await check('concurrent-same-response-two-runs-share-identity-and-one-parser', async () => {
    const a = await input(); const b = await task(a); const before = parserCalls;
    const [left, right] = await Promise.all([persistFirecrawlPdf(a), persistFirecrawlPdf(b)]);
    assert.equal(left.id, right.id); assert.equal(Number(left.reused) + Number(right.reused), 1); assert.equal(parserCalls - before, 1);
  });
  await check('crashes-before-upload-after-upload-and-after-sql-recover-immutable-identities', async () => {
    for (const stage of ['before-derived', 'after-derived-upload', 'after-extraction-upload']) {
      const i = await input();
      const value = stage === 'before-derived' ? { ...i, storage: { ...storage, putImmutable: async () => { throw new Error('Synthetic before upload'); } } }
        : { ...i, repository: delegate(stage === 'after-derived-upload' ? { recordDerived: async () => { throw new Error('Synthetic after upload'); } }
          : { recordExtraction: async () => { throw new Error('Synthetic after upload'); } }) };
      await assert.rejects(persistFirecrawlPdf(value), /Synthetic/u);
      const recovered = await persistFirecrawlPdf(i); assert.equal(recovered.reused, false);
      const repeated = await persistFirecrawlPdf(i); assert.equal(repeated.id, recovered.id); assert.equal(repeated.reused, true);
    }
  });
  await check('missing-derived-and-child-rebuilt-only-from-intact-authorized-raw', async () => {
    const i = await input(); const child = await persistFirecrawlPdf(i);
    const derived = await scalar('SELECT to_jsonb(a) FROM bronze.artifacts a WHERE id=$1', [child.parent_id]);
    await removeObjects([derived.storage_path, child.storage_path]);
    const recovered = await persistFirecrawlPdf(i); assert.equal(recovered.id, child.id); assert.equal(recovered.parent_id, derived.id);
    await removeObjects([i.response.storage_path]);
    await assert.rejects(persistFirecrawlPdf(i), /RESPONSE_BYTES_MISSING/u);
  });
  await check('corrupt-raw-derived-and-child-never-overwritten-or-reacquired', async () => {
    const i = await input(); const child = await persistFirecrawlPdf(i);
    const derived = await scalar('SELECT to_jsonb(a) FROM bronze.artifacts a WHERE id=$1', [child.parent_id]);
    for (const path of [i.response.storage_path, derived.storage_path, child.storage_path]) {
      const before = parserCalls;
      await assert.rejects(persistFirecrawlPdf({ ...i, storage: { ...storage, getIfExists: async (object) => object.path === path ? Buffer.from('corrupted') : storage.getIfExists(object) } }));
      assert.equal(parserCalls, before);
    }
  });
  await check('expired-lease-before-access-and-during-upload-rolls-back-sql', async () => {
    const before = await input(); await fixture.query("UPDATE catalogo_ops.tasks SET leased_until=clock_timestamp()-interval '1 second' WHERE id=$1", [before.lease.task.id]);
    await assert.rejects(persistFirecrawlPdf(before), /EXTRACTION_LEASE_REJECTED/u); assert.equal(await count(before), 0);
    const during = await task(await capture(), 1000);
    await assert.rejects(persistFirecrawlPdf({ ...during, storage: { ...storage, putImmutable: async (object) => {
      await storage.putImmutable(object); await new Promise((resolve) => setTimeout(resolve, 1100));
    } } }), /EXTRACTION_LEASE_REJECTED/u); assert.equal(await count(during), 0);
  });
  await check('lease-expiry-during-parser-leaves-no-validated-derived', async () => {
    const i = await task(await capture(), 1000);
    await assert.rejects(persistFirecrawlPdf({ ...i, runner: async (request) => {
      const output = await cachedRunner(request); await new Promise((resolve) => setTimeout(resolve, 1100)); return output;
    } }), /EXTRACTION_LEASE_REJECTED/u);
    assert.equal(await count(i), 0);
  });
  for (const kind of ['target', 'provider']) {
    await check(`${kind}-changed-terms-rejected-on-read-after-parser-and-reuse`, async () => {
      const source = kind === 'target' ? target : provider;
      const fresh = await input(); const existing = await input(); await persistFirecrawlPdf(existing);
      try {
        await assert.rejects(persistFirecrawlPdf({ ...fresh, runner: async (request) => {
          const output = await cachedRunner(request);
          await reviewer.query('UPDATE bronze.sources SET terms=$1 WHERE id=$2', [source.terms + ' changed', source.id]); return output;
        } }), /authorization/u);
        assert.equal(await count(fresh), 0);
        await assert.rejects(persistFirecrawlPdf(fresh), /authorization/u);
        await assert.rejects(persistFirecrawlPdf(existing), /authorization/u);
      } finally { await reviewer.query('UPDATE bronze.sources SET terms=$1 WHERE id=$2', [source.terms, source.id]); }
    });
  }
  for (const kind of ['target', 'provider', 'grant']) {
    await check(`${kind}-revocation-before-access-and-during-parser-rejects-write`, async () => {
      const i = await input(); const existing = await input(); await persistFirecrawlPdf(existing);
      async function revoke() {
        if (kind === 'grant') await reviewer.query('UPDATE catalogo_ops.response_authorizations SET revoked_at=clock_timestamp() WHERE id=ANY($1::uuid[])', [[i.authorizationId, existing.authorizationId]]);
        else await reviewer.query('UPDATE bronze.sources SET retention_allowed=false WHERE id=$1', [kind === 'target' ? target.id : provider.id]);
      }
      try {
        await assert.rejects(persistFirecrawlPdf({ ...i, runner: async (request) => { const result = await cachedRunner(request); await revoke(); return result; } }), /authorization/u);
        const writes = uploaded.size;
        await assert.rejects(persistFirecrawlPdf(i), /authorization/u); assert.equal(uploaded.size, writes);
        await assert.rejects(persistFirecrawlPdf(existing), /authorization/u); assert.equal(uploaded.size, writes);
        assert.equal(await count(i), 0);
      } finally { if (kind !== 'grant') await reviewer.query('UPDATE bronze.sources SET retention_allowed=true WHERE id=$1', [kind === 'target' ? target.id : provider.id]); }
    });
    await check(`${kind}-revocation-is-fenced-during-storage-upload`, async () => {
      const i = await input(); const client = await reviewer.connect(); let blocked = 0;
      try {
        await persistFirecrawlPdf({ ...i, storage: { ...storage, putImmutable: async (object) => {
          await client.query('BEGIN');
          try {
            await client.query("SET LOCAL lock_timeout='100ms'");
            await assert.rejects(client.query(kind === 'grant' ? 'UPDATE catalogo_ops.response_authorizations SET revoked_at=clock_timestamp() WHERE id=$1'
              : 'UPDATE bronze.sources SET retention_allowed=false WHERE id=$1', [kind === 'grant' ? i.authorizationId : kind === 'target' ? target.id : provider.id]), { code: '55P03' }); blocked++;
          } finally { await client.query('ROLLBACK'); }
          return storage.putImmutable(object);
        } } }); assert.equal(blocked, 2);
      } finally { client.release(); }
    });
  }
  for (const kind of ['capture-run', 'extract-run', 'extract-task']) {
    const cancellation = (i) => kind === 'extract-task'
      ? { sql: "UPDATE catalogo_ops.tasks SET status='cancelled' WHERE id=$1", id: i.lease.task.id }
      : { sql: "UPDATE catalogo_ops.runs SET status='cancelled' WHERE id=$1", id: kind === 'capture-run' ? i.captureRunId : i.lease.task.run_id };
    await check(`${kind}-cancellation-before-read-blocks-reuse`, async () => {
      const i = await input(); await persistFirecrawlPdf(i);
      const changed = cancellation(i); await fixture.query(changed.sql, [changed.id]);
      const calls = parserCalls; await assert.rejects(persistFirecrawlPdf(i)); assert.equal(parserCalls, calls);
    });
    await check(`${kind}-cancellation-during-parser-prevents-child`, async () => {
      const i = await input();
      await assert.rejects(persistFirecrawlPdf({ ...i, runner: async (request) => {
        const result = await cachedRunner(request);
        if (kind === 'extract-task') await fixture.query("UPDATE catalogo_ops.tasks SET status='cancelled' WHERE id=$1", [i.lease.task.id]);
        else await fixture.query("UPDATE catalogo_ops.runs SET status='cancelled' WHERE id=$1", [kind === 'capture-run' ? i.captureRunId : i.lease.task.run_id]);
        return result;
      } }));
      assert.equal(await count(i), 0);
    });
    await check(`${kind}-cancellation-fenced-through-both-uploads`, async () => {
      const i = await input(); const changed = cancellation(i); let blocked = 0;
      await persistFirecrawlPdf({ ...i, storage: { ...storage, putImmutable: async (object) => {
        try {
          await fixture.query("SET lock_timeout='100ms'");
          await assert.rejects(fixture.query(changed.sql, [changed.id]), { code: '55P03' }); blocked++;
        } finally { await fixture.query('RESET lock_timeout'); }
        return storage.putImmutable(object);
      } } });
      assert.equal(blocked, 2);
    });
  }
  for (const kind of ['derived-creation-run', 'child-creation-run']) {
    await check(`${kind}-cancellation-blocks-cross-run-reuse`, async () => {
      const original = await input();
      await assert.rejects(persistFirecrawlPdf({ ...original, repository: delegate({ recordExtraction: async () => { throw new Error('Synthetic after upload'); } }) }), /Synthetic/u);
      const creator = await task(original); const child = await persistFirecrawlPdf(creator);
      const reuser = await task(original);
      const runId = kind === 'derived-creation-run' ? original.lease.task.run_id : creator.lease.task.run_id;
      assert.equal(child.run_id, creator.lease.task.run_id);
      await fixture.query("UPDATE catalogo_ops.runs SET status='cancelled' WHERE id=$1", [runId]);
      const calls = parserCalls; await assert.rejects(persistFirecrawlPdf(reuser), /EXTRACTION_LEASE_REJECTED/u); assert.equal(parserCalls, calls);
    });
  }
  await check('runtime-enqueue-and-extract-finish-without-acquisition-credit-or-semantic-effects', async () => {
    const captured = await capture();
    const runtime = createCatalogRuntime({ pool: ingest, inventory, repository: responseRepository, storage,
      firecrawlPdfRepository: repository, extractorDescriptor: descriptor, extractionRunner: cachedRunner, http: forbidden, acquire: forbidden,
      queue: { ...queue, reserveCredits: forbidden, reservePaidRequest: forbidden } });
    const before = await fixturePaidState();
    const work = await runtime.enqueueFirecrawlPdf({ responseArtifactId: captured.response.id, runKey: randomUUID() });
    const completed = await runtime.extractAll({ runId: work.runId, limit: 1 }); assert.equal(completed.results[0].status, 'succeeded');
    assert.deepEqual(await fixturePaidState(), before);
    assert.equal(await scalar('SELECT count(*)::int FROM silver.candidates'), 0);
    assert.equal(await scalar('SELECT count(*)::int FROM silver.vehicles'), 0);
    assert.equal(await scalar('SELECT count(*)::int FROM silver.observations'), 0);
  });
} catch (error) { failure = error; }
finally {
  try {
    await Promise.all(pools.map((pool) => pool.end())); if (fixture) await fixture.end();
    if (created) await admin.query(`DROP DATABASE ${database} WITH (FORCE)`);
    if (connected) {
      await removeObjects([...uploaded]);
      assert.equal(await scalar('SELECT count(*)::int FROM pg_database WHERE datname=$1', [database], admin), 0);
      if (mainState) assert.deepEqual((await principalState()).rows, mainState);
      assert.deepEqual((await admin.query('SELECT version FROM supabase_migrations.schema_migrations ORDER BY version')).rows, versions);
      assert.equal(await scalar("SELECT count(*)::int FROM storage.objects WHERE bucket_id='catalogo-artifacts' AND name=ANY($1::text[])", [[...uploaded]], admin), 0);
    }
    for (const item of hashes) assert.equal(extractionHash(await readFile(new URL(item.name, directory))), item.sha256);
    for (const item of imageHashes) assert.equal(extractionHash(await readFile(item.path)), item.sha256);
    assert.equal(externalCalls, 0); assert.equal(paidCalls, 0);
  } catch (error) { failure ??= error; }
  finally { if (connected) await admin.end(); globalThis.fetch = nativeFetch; }
}
if (failure) {
  await writeFile(evidence, JSON.stringify({ status: 'FAIL', failedAt: new Date().toISOString(), checks, errorCode: failure.code ?? failure.name,
    message: failure.message, externalProviderCalls: externalCalls, paidCalls }) + '\n'); throw failure;
}
const summary = { status: 'PASS', verifiedAt: new Date().toISOString(), target: 'disposable-twelve-migrations-real-restricted-logins-private-storage',
  checks, migrationHashes: hashes, imageHashes, installedMigrations: versions.length, principalUnchanged: true,
  realPdfSha256: realInput.manifest.pdfSha256, realPdfBytes: realInput.bytes.length, realFieldLength: realInput.manifest.fieldLength,
  realFieldSha256: realInput.manifest.fieldSha256, outputPages: rawResult.pages.length,
  outputItems: rawResult.pages.reduce((total, page) => total + page.items.length, 0), actualSample, fixtureStoragePaths: uploaded.size,
  parserRunsInApprovedContainer: approvedContainerRuns, cachedFixtureParserCalls: parserCalls,
  cleanup: { fixtureDatabase: true, fixtureObjects: true }, externalProviderCalls: 0, paidCalls: 0 };
await writeFile(evidence, JSON.stringify(summary, null, 2) + '\n'); process.stdout.write(JSON.stringify(summary) + '\n');
