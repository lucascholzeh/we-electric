import { describe, it, expect, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { createCatalogRuntime, diagnosticCode, LEASE_MS } from './runtime.js';
import { main } from '../../scripts/catalogo-local.mjs';
import { LOCAL_DATABASE_URL, LOCAL_SUPABASE_URL } from '../localSafety.js';
import { extractionPayload } from './extraction/persist.js';

vi.mock('../config.js', () => ({ config: { WE_ENV: 'local', DATABASE_URL: LOCAL_DATABASE_URL, SUPABASE_URL: LOCAL_SUPABASE_URL } }));

const runId = '11111111-1111-4111-8111-111111111111';
const taskId = '22222222-2222-4222-8222-222222222222';
const sourceId = '33333333-3333-4333-8333-333333333333';
const attemptId = '44444444-4444-4444-8444-444444444444';
const token = randomUUID();
const ingestConnectionString = `postgresql://catalogo_ingest_local:${'a'.repeat(64)}@127.0.0.1:15422/postgres`;
const seed = { url: 'https://www.gov.br/inmetro/table.pdf', documentType: 'official_table_pdf', documentEditionLabel: '2013' };
const context = { inventorySchemaVersion: 1, sourceKey: 'inmetro', seedUrl: seed.url,
  documentType: seed.documentType, documentEditionLabel: '2013' };

function fixture() {
  const inventory = { schemaVersion: 1, sources: [{ id: 'inmetro', allowedHosts: ['www.gov.br'],
    allowedPathPrefixes: ['/inmetro/'], permanentStorage: true, seeds: [seed] }] };
  const source = { id: sourceId, source_key: 'inmetro', retention_allowed: true, terms: 'Reviewed document permission' };
  const pool = { options: { connectionString: LOCAL_DATABASE_URL }, query: vi.fn(async () => ({ rows: [source] })) };
  const lease = { task: { id: taskId, run_id: runId, operation: 'acquire',
    payload: { sourceKey: 'inmetro', sourceId, url: seed.url, context: { ...context } } }, attempt: { id: attemptId }, token };
  const queue = { createRun: vi.fn(async () => ({ id: runId })), enqueue: vi.fn(async () => ({ id: taskId })),
    claimTask: vi.fn().mockResolvedValueOnce(lease).mockResolvedValue(null),
    finishTask: vi.fn(async (_pool, input) => ({ status: input.errorCode ? 'pending' : 'succeeded' })),
    creditStatus: vi.fn(async () => ({ initial_balance: 800, cap: 500, committed: 0,
      auto_recharge_disabled: true, verified_at: null, verification_reference: 'operator-secret' })) };
  const acquire = vi.fn(async () => ({ artifact_id: 'original-id', reused: false }));
  const args = { pool, inventory, queue, acquire, repository: {}, storage: {}, http: vi.fn() };
  return { ...args, source, lease, runtime: createCatalogRuntime(args) };
}

describe('local catalog runtime', () => {
  function scopedFixture() {
    const f = fixture();
    const source = f.inventory.sources[0];
    source.retentionAuthorization = { basis: 'user_reported_in_person_permission', independentlyVerified: false,
      scope: 'private_local_retention_and_extraction', evidenceDocument: 'docs/catalogo/autorizacao-fichas-usuario-20261117.md',
      documentTypes: ['technical_sheet_pdf', 'technical_sheet_html'] };
    return f;
  }
  it('discovers only declared technical sheets from a mixed manufacturer inventory', async () => {
    const f = scopedFixture();
    const pdf = { ...seed, url: 'https://www.gov.br/inmetro/technical.pdf', documentType: 'technical_sheet_pdf' };
    const html = { ...seed, url: 'https://www.gov.br/inmetro/technical.html', documentType: 'technical_sheet_html' };
    f.inventory.sources[0].seeds = [seed, pdf, { ...seed, documentType: 'owner_manual_pdf' }, html];
    const discovered = await f.runtime.discoverSeeds({ sourceKey: 'inmetro', runKey: 'scoped' });
    expect(discovered.enqueued).toBe(2);
    expect(f.queue.enqueue.mock.calls.map(([, { payload }]) => payload.url)).toEqual([pdf.url, html.url]);
    expect(f.acquire).not.toHaveBeenCalled();
    expect(f.http).not.toHaveBeenCalled();
  });
  it.each(['owner_manual_pdf', 'commercial_index', 'manual_index', 'official_table_pdf'])(
    'does not create any work or contact the network for an excluded %s seed', async (documentType) => {
      const f = scopedFixture();
      f.inventory.sources[0].seeds = [{ ...seed, documentType }];
      expect(await f.runtime.discoverSeeds({ sourceKey: 'inmetro', runKey: 'scoped' }))
        .toMatchObject({ status: 'blocked', code: 'SOURCE_UNAUTHORIZED', enqueued: 0 });
      expect(f.queue.createRun).not.toHaveBeenCalled();
      expect(f.queue.enqueue).not.toHaveBeenCalled();
      expect(f.acquire).not.toHaveBeenCalled();
      expect(f.http).not.toHaveBeenCalled();
    });
  it('blocks a manually enqueued out-of-scope seed before acquisition despite source-wide DB permission', async () => {
    const f = scopedFixture();
    expect(await f.runtime.runNext({ runId })).toMatchObject({ errorCode: 'SOURCE_UNAUTHORIZED' });
    expect(f.acquire).not.toHaveBeenCalled();
    expect(f.http).not.toHaveBeenCalled();
    expect(f.queue.finishTask).toHaveBeenCalledWith(f.pool, expect.objectContaining({ errorCode: 'SOURCE_UNAUTHORIZED' }));
  });
  it('does not let forged technical task context relabel an excluded inventory seed', async () => {
    const f = scopedFixture();
    f.lease.task.payload.context.documentType = 'technical_sheet_pdf';
    expect(await f.runtime.runNext({ runId })).toMatchObject({ errorCode: 'INVALID_TASK' });
    expect(f.acquire).not.toHaveBeenCalled();
    expect(f.http).not.toHaveBeenCalled();
  });
  it.each([null, { basis: 'published_license' }, { documentTypes: null }, { documentTypes: ['owner_manual_pdf'] }, { documentTypes: [] },
    { documentTypes: ['technical_sheet_pdf', 'owner_manual_pdf'] }, { independentlyVerified: true },
    { scope: 'all_documents' }, { evidenceDocument: '' }])('fails closed for malformed declarations %j', async (grant) => {
    const f = scopedFixture();
    f.inventory.sources[0].seeds = [{ ...seed, documentType: 'technical_sheet_pdf' }];
    f.lease.task.payload.context.documentType = 'technical_sheet_pdf';
    f.inventory.sources[0].retentionAuthorization = grant === null ? null : { ...f.inventory.sources[0].retentionAuthorization, ...grant };
    expect(await f.runtime.discoverSeeds({ sourceKey: 'inmetro', runKey: 'scoped' })).toMatchObject({ status: 'blocked', enqueued: 0 });
    expect(f.queue.createRun).not.toHaveBeenCalled();
    expect(f.queue.enqueue).not.toHaveBeenCalled();
    expect(await f.runtime.runNext({ runId })).toMatchObject({ errorCode: 'SOURCE_UNAUTHORIZED' });
    expect(f.acquire).not.toHaveBeenCalled();
    expect(f.http).not.toHaveBeenCalled();
  });
  it('allows a declared technical PDF through the existing authorized transport', async () => {
    const f = scopedFixture();
    f.inventory.sources[0].seeds = [{ ...seed, documentType: 'technical_sheet_pdf' }];
    f.lease.task.payload.context.documentType = 'technical_sheet_pdf';
    expect(await f.runtime.runNext({ runId })).toMatchObject({ status: 'succeeded' });
    expect(f.acquire).toHaveBeenCalledOnce();
    expect(f.acquire.mock.calls[0][0].context.documentType).toBe('technical_sheet_pdf');
  });
  it.each([undefined, { retention_allowed: false }, { terms: '' }, { terms: ' ' }, { id: 'invalid' }])(
    'does not write or acquire when database authorization is absent: %j', async (change) => {
      const f = fixture();
      f.pool.query.mockResolvedValue({ rows: change === undefined ? [] : [{ ...f.source, ...change }] });
      expect(await f.runtime.discoverSeeds({ sourceKey: 'inmetro', runKey: 'pilot' })).toMatchObject({ status: 'blocked', enqueued: 0 });
      expect(f.pool.query).toHaveBeenCalledOnce();
      expect(f.pool.query.mock.calls[0][0]).toMatch(/^SELECT /);
      expect(f.queue.createRun).not.toHaveBeenCalled();
      expect(f.queue.enqueue).not.toHaveBeenCalled();
      expect(f.acquire).not.toHaveBeenCalled();
      expect(f.http).not.toHaveBeenCalled();
    });
  it('uses existing source authorization and stable run/task keys across discovery', async () => {
    const f = fixture();
    const first = await f.runtime.discoverSeeds({ sourceKey: 'inmetro', runKey: 'pilot' });
    expect(await f.runtime.discoverSeeds({ sourceKey: 'inmetro', runKey: 'pilot' })).toEqual(first);
    expect(f.queue.createRun).toHaveBeenCalledWith(f.pool, { operation: 'acquire', idempotencyKey: 'pilot' });
    expect(f.queue.enqueue.mock.calls[0]).toEqual(f.queue.enqueue.mock.calls[1]);
    expect(f.queue.enqueue.mock.calls[0][1]).toMatchObject({ runId, operation: 'acquire',
      payload: { sourceKey: 'inmetro', sourceId, url: seed.url, context } });
    expect(f.pool.query.mock.calls.every(([sql]) => sql.startsWith('SELECT '))).toBe(true);
  });
  it('validates all inventory seeds before creating work', async () => {
    const f = fixture();
    f.inventory.sources[0].seeds = [seed, { ...seed, url: 'https://www.gov.br/another-agency/file' }];
    await expect(f.runtime.discoverSeeds({ sourceKey: 'inmetro', runKey: 'pilot' })).rejects.toMatchObject({ code: 'UNSAFE_URL' });
    expect(f.queue.createRun).not.toHaveBeenCalled();
  });
  it('uses inventory transport boundaries and a stable context without attempt identity', async () => {
    const f = fixture();
    expect(await f.runtime.runNext({ runId })).toEqual({ taskId, attemptId, status: 'succeeded', artifactId: 'original-id', reused: false });
    expect(f.queue.claimTask).toHaveBeenCalledWith(f.pool, { runId, workerId: 'catalogo-local', leaseMs: LEASE_MS });
    expect(f.acquire).toHaveBeenCalledWith(expect.objectContaining({ task: { id: taskId, runId }, context,
      httpOptions: { allowedHosts: ['www.gov.br'], allowedPathPrefixes: ['/inmetro/'] },
      source: expect.objectContaining({ id: sourceId, usageTerms: f.source.terms, retentionAllowed: true }) }));
    expect(f.queue.finishTask).toHaveBeenCalledWith(f.pool, { taskId, attemptId, token });
    expect(f.acquire.mock.calls[0][0].context).not.toHaveProperty('attemptId');
  });
  it('reuses the same acquisition identity when the queue issues a new attempt', async () => {
    const f = fixture();
    await f.runtime.runNext({ runId });
    f.queue.claimTask.mockResolvedValueOnce({ ...f.lease, attempt: { id: token }, token: attemptId });
    f.acquire.mockResolvedValueOnce({ id: 'original-id', reused: true });
    expect(await f.runtime.runNext({ runId })).toMatchObject({ reused: true });
    const [first, second] = f.acquire.mock.calls.map(([input]) => input);
    expect(first.task).toEqual(second.task);
    expect(first.context).toEqual(second.context);
    expect(f.queue.finishTask).toHaveBeenLastCalledWith(f.pool, { taskId, attemptId: token, token: attemptId });
  });
  it.each(['sourceId', 'url', 'context', 'allowedHosts', 'operation', 'run_id'])(
    'rejects changed task %s without acquisition', async (field) => {
      const f = fixture();
      if (field === 'context') f.lease.task.payload.context.attemptId = attemptId;
      else if (field === 'operation' || field === 'run_id') f.lease.task[field] = 'wrong';
      else f.lease.task.payload[field] = 'https://untrusted.example/';
      const result = await f.runtime.runNext({ runId });
      expect(result.errorCode).toMatch(/^(INVALID_TASK|SOURCE_UNAUTHORIZED)$/);
      expect(f.acquire).not.toHaveBeenCalled();
      expect(f.queue.finishTask).toHaveBeenCalledWith(f.pool, expect.objectContaining({ token, retryDelayMs: 60_000 }));
    });
  it('rechecks retention at execution and respects revocation', async () => {
    const f = fixture();
    f.pool.query.mockResolvedValue({ rows: [] });
    expect(await f.runtime.runNext({ runId })).toMatchObject({ errorCode: 'SOURCE_UNAUTHORIZED' });
    expect(f.acquire).not.toHaveBeenCalled();
  });
  it('preserves recognized diagnostics and removes arbitrary messages and codes', async () => {
    const f = fixture();
    f.acquire.mockRejectedValue(Object.assign(new Error('password://secret'), { code: 'SECRET_API_KEY' }));
    const result = await f.runtime.runNext({ runId });
    expect(result.errorCode).toBe('ACQUISITION_FAILED');
    expect(JSON.stringify(result)).not.toContain('secret');
    expect(diagnosticCode({ code: 'DOCUMENT_TOO_LARGE' })).toBe('DOCUMENT_TOO_LARGE');
  });
  it('stops after completion fails and leaves lease recovery to the queue', async () => {
    const f = fixture();
    f.queue.finishTask.mockRejectedValue(new Error('Expired token with secret'));
    await expect(f.runtime.runAll({ runId })).rejects.toMatchObject({ code: 'LEASE_COMPLETION_FAILED' });
    expect(f.queue.claimTask).toHaveBeenCalledOnce();
    expect(f.queue.finishTask).toHaveBeenCalledOnce();
  });
  it.each([0, -1, 101, 1.5, NaN, '2'])('rejects limit %s before claiming', async (limit) => {
    const f = fixture();
    await expect(f.runtime.runAll({ runId, limit })).rejects.toMatchObject({ code: 'INVALID_LIMIT' });
    expect(f.queue.claimTask).not.toHaveBeenCalled();
  });
  it('runs serially with a hard maximum of 100 and stops at an empty queue', async () => {
    const f = fixture();
    f.queue.claimTask.mockReset().mockResolvedValue(f.lease);
    let active = 0;
    f.acquire.mockImplementation(async () => {
      expect(active++).toBe(0);
      await Promise.resolve();
      active--;
      return { id: 'original-id', reused: true };
    });
    expect((await f.runtime.runAll({ runId })).processed).toBe(100);
    expect(f.acquire).toHaveBeenCalledTimes(100);
    f.queue.claimTask.mockResolvedValue(null);
    expect((await f.runtime.runAll({ runId, limit: 1 })).processed).toBe(0);
  });
  it('exposes credit totals without operator evidence or paid calls', async () => {
    const f = fixture();
    expect(await f.runtime.credits()).toMatchObject({ paidConnectorEnabled: false, budget: { maxCredits: 500, committed: 0 } });
    expect(JSON.stringify(await f.runtime.credits())).not.toContain('operator-secret');
    expect(f.acquire).not.toHaveBeenCalled();
  });
  it.each([
    ['cancelled', [], 'cancelled'],
    ['cancelled', ['uncertain', 'running', 'pending', 'succeeded', 'failed', 'cancelled'], 'cancelled'],
    ['pending', ['uncertain'], 'uncertain'],
    ['succeeded', ['uncertain', 'running', 'pending', 'succeeded', 'failed', 'cancelled'], 'uncertain'],
    ['pending', ['running'], 'running'],
    ['failed', ['running', 'pending', 'succeeded', 'failed', 'cancelled'], 'running'],
    ['pending', ['pending'], 'pending'],
    ['succeeded', ['pending', 'succeeded', 'failed', 'cancelled'], 'pending'],
    ['pending', [], 'pending'],
    ['succeeded', [], 'pending'],
    ['pending', ['succeeded', 'succeeded'], 'succeeded'],
    ['failed', ['succeeded'], 'succeeded'],
    ['running', ['succeeded'], 'succeeded'],
    ['partial', ['succeeded'], 'succeeded'],
    ['pending', ['cancelled', 'cancelled'], 'cancelled'],
    ['pending', ['succeeded', 'failed'], 'partial'],
    ['pending', ['succeeded', 'cancelled'], 'partial'],
    ['pending', ['succeeded', 'failed', 'cancelled', 'succeeded'], 'partial'],
    ['pending', ['failed', 'failed'], 'failed'],
    ['pending', ['failed', 'cancelled'], 'failed'],
  ])('derives task status with stored %s and tasks %j as %s', async (administrativeStatus, states, status) => {
    const f = fixture();
    const tasks = [...new Set(states)].sort().map((state) => ({ status: state, count: states.filter((value) => value === state).length }));
    f.pool.query.mockResolvedValueOnce({ rows: [{ id: runId, operation: 'extract', administrativeStatus, tasks }] });
    expect(await f.runtime.status({ runId })).toEqual({ run: { id: runId, operation: 'extract', status, administrativeStatus }, tasks });
    expect(f.pool.query).toHaveBeenCalledOnce();
    const [sql, values] = f.pool.query.mock.calls[0];
    expect(values).toEqual([runId]);
    expect(sql).toMatch(/^SELECT /);
    expect(sql).toContain('catalogo_ops.runs');
    expect(sql).toContain('catalogo_ops.tasks');
    expect(sql).toMatch(/WHERE r.id=\$1/);
    expect(sql).not.toMatch(/\b(INSERT|UPDATE|DELETE|FOR SHARE|FOR UPDATE|attempts|available_at)\b/i);
    expect(f.queue.createRun).not.toHaveBeenCalled();
    expect(f.queue.claimTask).not.toHaveBeenCalled();
    expect(f.queue.finishTask).not.toHaveBeenCalled();
    expect(f.acquire).not.toHaveBeenCalled();
    expect(f.http).not.toHaveBeenCalled();
  });
  it('rejects a missing run after one read', async () => {
    const f = fixture();
    f.pool.query.mockResolvedValue({ rows: [] });
    await expect(f.runtime.status({ runId })).rejects.toMatchObject({ code: 'INVALID_RUN' });
    expect(f.pool.query).toHaveBeenCalledOnce();
  });
  it.each(['invalid', '', undefined, '11111111-1111-4111-8111-111111111111\' OR true'])('rejects invalid status UUID %j before querying', async (runId) => {
    const f = fixture();
    await expect(f.runtime.status({ runId })).rejects.toMatchObject({ code: 'INVALID_RUN' });
    expect(f.pool.query).not.toHaveBeenCalled();
  });
});

function cliFixture() {
  const end = vi.fn(async () => {});
  const Pool = vi.fn(function (options) { this.options = options; this.end = end; });
  const runtime = { credits: vi.fn(async () => ({ paidConnectorEnabled: false })),
    discoverSeeds: vi.fn(async () => ({ status: 'blocked' })), status: vi.fn(async () => ({})), runAll: vi.fn(async () => ({})) };
  const dependencies = { environment: {}, loadLocalSettings: vi.fn(async () => ({})),
    loadLocalRoleOptions: vi.fn(async () => ({ connectionString: ingestConnectionString, options: '-c role=catalogo_ingest' })),
    importConfig: vi.fn(async () => ({ config: { WE_ENV: 'local', DATABASE_URL: LOCAL_DATABASE_URL, SUPABASE_URL: LOCAL_SUPABASE_URL } })),
    importPg: vi.fn(async () => ({ default: { Pool } })), loadInventory: vi.fn(async () => ({})),
    createRuntime: vi.fn(() => runtime), importAcquisition: vi.fn(async () => ({
      ArtifactRepository: vi.fn(function () {}), PrivateLocalStorage: vi.fn(function () {}),
    })) };
  return { dependencies, Pool, end, runtime };
}

describe('catalogo-local CLI bootstrap (mock configuration, no network)', () => {
  it('selects local mode before config import and fences every Pool connection', async () => {
    const f = cliFixture();
    f.dependencies.importConfig.mockImplementation(async () => {
      expect(f.dependencies.environment.WE_ENV).toBe('local');
      return { config: { WE_ENV: 'local' } };
    });
    await main(['credits'], f.dependencies);
    expect(f.Pool).toHaveBeenCalledWith({ connectionString: ingestConnectionString, options: '-c role=catalogo_ingest', max: 4 });
    expect(f.dependencies.loadLocalRoleOptions).toHaveBeenCalledWith('ingest');
    expect(f.end).toHaveBeenCalledOnce();
    expect(f.dependencies.importAcquisition).not.toHaveBeenCalled();
  });
  it('fails closed when dedicated login credentials are absent, with no administrator fallback', async () => {
    const f = cliFixture();
    f.dependencies.loadLocalRoleOptions.mockRejectedValue(new Error('LOCAL_ROLES_NOT_PROVISIONED'));
    await expect(main(['credits'], f.dependencies)).rejects.toMatchObject({ code: 'INVALID_LOCAL_CONFIG' });
    expect(f.Pool).not.toHaveBeenCalled();
  });
  it.each(['production', 'development', 'test', ''])('rejects explicit WE_ENV=%s before loading config', async (mode) => {
    const f = cliFixture();
    f.dependencies.environment.WE_ENV = mode;
    await expect(main(['credits'], f.dependencies)).rejects.toMatchObject({ code: 'LOCAL_ONLY' });
    expect(f.dependencies.importConfig).not.toHaveBeenCalled();
    expect(f.Pool).not.toHaveBeenCalled();
  });
  it.each(['DATABASE_URL', 'SUPABASE_URL'])('rejects inherited remote %s before config import', async (field) => {
    const f = cliFixture();
    f.dependencies.environment[field] = field === 'DATABASE_URL' ? 'postgres://secret@remote.example/db' : 'https://remote.example';
    await expect(main(['credits'], f.dependencies)).rejects.toMatchObject({ code: 'INVALID_LOCAL_CONFIG' });
    expect(f.dependencies.importConfig).not.toHaveBeenCalled();
    expect(f.Pool).not.toHaveBeenCalled();
  });
  it.each(['DATABASE_URL', 'SUPABASE_URL'])('rejects loaded remote %s before creating Pool', async (field) => {
    const f = cliFixture();
    f.dependencies.importConfig.mockResolvedValue({ config: { WE_ENV: 'local',
      [field]: field === 'DATABASE_URL' ? 'postgres://secret@remote.example/db' : 'https://remote.example' } });
    await expect(main(['credits'], f.dependencies)).rejects.toMatchObject({ code: 'INVALID_LOCAL_CONFIG' });
    expect(f.Pool).not.toHaveBeenCalled();
  });
  it('requires Storage key from local settings and ignores inherited credentials', async () => {
    const f = cliFixture();
    f.dependencies.environment.SUPABASE_SERVICE_ROLE_KEY = 'example';
    await expect(main(['acquire', runId, '1'], f.dependencies)).rejects.toMatchObject({ code: 'INVALID_LOCAL_CONFIG' });
    expect(f.dependencies.importAcquisition).not.toHaveBeenCalled();
    expect(f.end).toHaveBeenCalledOnce();
  });
  it('passes only the local file key to Storage and closes after failure', async () => {
    const f = cliFixture();
    f.dependencies.loadLocalSettings.mockResolvedValue({ SUPABASE_SERVICE_ROLE_KEY: 'test' });
    f.runtime.runAll.mockRejectedValue(new Error('synthetic'));
    await expect(main(['acquire', runId, '2'], f.dependencies)).rejects.toThrow('synthetic');
    const modules = await f.dependencies.importAcquisition.mock.results[0].value;
    expect(modules.PrivateLocalStorage).toHaveBeenCalledWith({ url: LOCAL_SUPABASE_URL, key: 'test' });
    expect(f.end).toHaveBeenCalledOnce();
  });
  it.each([[], ['credits', 'extra'], ['acquire', runId, '101'], ['acquire', runId, '0'], ['discover', 'inmetro'],
    ['status', runId, 'extra']].map((argv) => ({ argv })))('rejects invalid command $argv without config loading', async ({ argv }) => {
    const f = cliFixture();
    await expect(main(argv, f.dependencies)).rejects.toMatchObject({ code: 'INVALID_COMMAND' });
    expect(f.dependencies.importConfig).not.toHaveBeenCalled();
  });
});

describe('extraction runtime dispatch', () => {
  function extractionFixture() {
    const f = fixture();
    const descriptor = { version: 1, id: 'host-selected' };
    const original = { id: sourceId, source_id: sourceId, kind: 'original', sha256: 'a'.repeat(64),
      byte_length: 10, storage_bucket: 'catalogo-artifacts', media_type: 'application/pdf', usage_terms: f.source.terms };
    const payload = extractionPayload({ originalArtifactId: original.id, inputSha256: original.sha256, extractorDescriptor: descriptor });
    f.lease.task.operation = 'extract'; f.lease.task.payload = payload;
    f.pool.query.mockImplementation(async (sql) => ({ rows: sql.includes('catalogo_ops.runs')
      ? [{ operation: 'extract', status: 'pending' }] : [f.source] }));
    const extractionRepository = { getOriginal: vi.fn(async () => original) };
    const extract = vi.fn(async () => ({ id: 'child', reused: true }));
    const runtime = createCatalogRuntime({ ...f, extractionRepository, extractorDescriptor: descriptor, extract });
    return { ...f, original, payload, extract, extractionRepository, runtime };
  }
  it('enqueues explicit immutable input with host descriptor and uses extraction key for task uniqueness', async () => {
    const f = extractionFixture();
    expect(await f.runtime.enqueueExtraction({ originalArtifactId: sourceId, runKey: 'extract-2013' })).toMatchObject({ runId, taskId, extractionKey: f.payload.extractionKey });
    expect(f.queue.createRun).toHaveBeenCalledWith(f.pool, { operation: 'extract', idempotencyKey: 'extract-2013' });
    expect(f.queue.enqueue).toHaveBeenCalledWith(f.pool, { runId, operation: 'extract', idempotencyKey: f.payload.extractionKey, payload: f.payload });
  });
  it.each(['acquire', 'cancelled', 'absent'])('rejects %s run before claiming any task', async (failure) => {
    const f = extractionFixture();
    f.pool.query.mockResolvedValue({ rows: failure === 'absent' ? [] : [{ operation: failure === 'acquire' ? failure : 'extract', status: failure }] });
    await expect(f.runtime.extractAll({ runId })).rejects.toMatchObject({ code: 'INVALID_RUN' });
    expect(f.queue.claimTask).not.toHaveBeenCalled();
  });
  it('passes actual lease and approved descriptor to persistence, then completes separately', async () => {
    const f = extractionFixture();
    expect(await f.runtime.extractAll({ runId, limit: 1 })).toMatchObject({ processed: 1,
      results: [{ artifactId: 'child', reused: true, status: 'succeeded' }] });
    expect(f.extract).toHaveBeenCalledWith(expect.objectContaining({ lease: f.lease, payload: f.payload, repository: f.extractionRepository }));
    expect(f.queue.finishTask).toHaveBeenCalledWith(f.pool, { taskId, attemptId, token, requiredRunOperation: 'extract' });
    expect(f.acquire).not.toHaveBeenCalled();
  });
  it('sanitizes extraction failures and preserves finite diagnostic codes', async () => {
    const f = extractionFixture(); f.extract.mockRejectedValue(new Error('secret credential'));
    expect(await f.runtime.extractNext({ runId })).toMatchObject({ errorCode: 'EXTRACTION_FAILED', status: 'pending' });
    expect(f.queue.finishTask).toHaveBeenCalledWith(f.pool, { taskId, attemptId, token, requiredRunOperation: 'extract', errorCode: 'EXTRACTION_FAILED', retryDelayMs: 60_000 });
  });
  it.each(['HTML_ENCODING', 'HTML_LIMIT', 'HTML_INVALID'])('preserves approved HTML runner diagnostic %s through extraction completion', async (code) => {
    const f = extractionFixture();
    f.extract.mockRejectedValue(Object.assign(new Error(code), { code }));
    expect(await f.runtime.extractNext({ runId })).toMatchObject({ errorCode: code });
    expect(f.queue.finishTask).toHaveBeenCalledWith(f.pool, { taskId, attemptId, token, requiredRunOperation: 'extract', errorCode: code, retryDelayMs: 60_000 });
  });
  it('refuses a changed operation after claim and stops when cancellation blocks completion', async () => {
    const f = extractionFixture(); f.lease.task.operation = 'acquire';
    expect(await f.runtime.extractNext({ runId })).toMatchObject({ errorCode: 'INVALID_EXTRACTION_TASK' });
    expect(f.extract).not.toHaveBeenCalled();
    f.queue.claimTask.mockResolvedValueOnce(f.lease);
    f.queue.finishTask.mockRejectedValue(new Error('cancelled'));
    await expect(f.runtime.extractNext({ runId })).rejects.toMatchObject({ code: 'LEASE_COMPLETION_FAILED' });
  });
});
