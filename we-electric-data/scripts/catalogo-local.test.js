import { describe, it, expect, vi } from 'vitest';
import { main } from './catalogo-local.mjs';
import { LOCAL_DATABASE_URL, LOCAL_SUPABASE_URL } from '../src/localSafety.js';

const id = '11111111-1111-4111-8111-111111111111';
function fixture() {
  const end = vi.fn(async () => {});
  const Pool = vi.fn(function (options) { this.options = options; this.end = end; });
  const runtime = { enqueueExtraction: vi.fn(async () => ({ runId: id })), extractAll: vi.fn(async () => ({ processed: 1 })),
    enqueueFirecrawlPdf: vi.fn(async () => ({ runId: id })),
    documentaryPrepare: vi.fn(async () => ({ manifest: { version: 1 }, manifestSha256: 'a'.repeat(64) })),
    documentaryRegister: vi.fn(async () => ({ extractionArtifactId: id, reused: false })),
    documentarySupersede: vi.fn(async () => ({ extractionArtifactId: id, reused: false })),
    documentarySearch: vi.fn(async () => ({ candidates: [], nextAfterId: null })),
    enqueueWorkbook: vi.fn(async () => ({ runId: id })), workbooksAll: vi.fn(async () => ({ processed: 1 })) };
  const ExtractionRepository = vi.fn(function () {});
  const PrivateLocalStorage = vi.fn(function () {});
  const dependencies = { environment: {}, loadLocalSettings: vi.fn(async () => ({ SUPABASE_SERVICE_ROLE_KEY: 'local-test' })),
    importConfig: vi.fn(async () => ({ config: { WE_ENV: 'local', DATABASE_URL: LOCAL_DATABASE_URL, SUPABASE_URL: LOCAL_SUPABASE_URL } })),
    loadLocalRoleOptions: vi.fn(async () => ({ connectionString: `postgresql://catalogo_ingest_local:${'a'.repeat(64)}@127.0.0.1:15422/postgres`, options: '-c role=catalogo_ingest' })),
    importPg: vi.fn(async () => ({ default: { Pool } })), loadInventory: vi.fn(async () => ({})),
    importExtraction: vi.fn(async () => ({ ExtractionRepository })),
    importFirecrawlPdf: vi.fn(async () => ({ FirecrawlPdfRepository: vi.fn(function () {}) })),
    importWorkbooks: vi.fn(async () => ({ LocalWorkbookRepository: vi.fn(function () {}) })),
    importCandidates: vi.fn(async () => ({ CandidateRepository: vi.fn(function () {}) })),
    importSilverReview: vi.fn(async () => ({ SilverReviewRepository: vi.fn(function () {}) })),
    importAcquisition: vi.fn(async () => ({ ArtifactRepository: vi.fn(function () {}), PrivateLocalStorage })),
    createRuntime: vi.fn(() => runtime) };
  return { dependencies, runtime, ExtractionRepository, PrivateLocalStorage, Pool, end };
}
describe('local extraction commands', () => {
  it('enqueues explicit original without requiring a Storage credential', async () => {
    const f = fixture(); f.dependencies.loadLocalSettings.mockResolvedValue({});
    expect(await main(['extract-enqueue', id, 'reviewed-run'], f.dependencies)).toEqual({ runId: id });
    expect(f.runtime.enqueueExtraction).toHaveBeenCalledWith({ command: 'extract-enqueue', originalArtifactId: id, runKey: 'reviewed-run' });
    expect(f.ExtractionRepository).toHaveBeenCalledOnce();
    expect(f.PrivateLocalStorage).not.toHaveBeenCalled();
    expect(f.end).toHaveBeenCalledOnce();
  });
  it('executes the extraction run using only host-selected modules and local Storage', async () => {
    const f = fixture();
    expect(await main(['extract', id, '2'], f.dependencies)).toEqual({ processed: 1 });
    expect(f.runtime.extractAll).toHaveBeenCalledWith({ command: 'extract', runId: id, limit: 2 });
    expect(f.PrivateLocalStorage).toHaveBeenCalledWith({ url: LOCAL_SUPABASE_URL, key: 'local-test' });
    expect(f.dependencies.createRuntime).toHaveBeenCalledWith(expect.objectContaining({ extractionRepository: expect.any(Object) }));
    expect(f.end).toHaveBeenCalledOnce();
  });
  it.each([['extract', id, '101'], ['extract', id, '0'], ['extract-enqueue', id],
    ['extract-enqueue', id, 'run', '--image'], ['extract', id, '1', '/any/file']])('rejects unsupported arguments %j before configuration', async (...argv) => {
    const f = fixture();
    await expect(main(argv, f.dependencies)).rejects.toMatchObject({ code: 'INVALID_COMMAND' });
    expect(f.Pool).not.toHaveBeenCalled();
  });
  it('rejects remote configuration and missing dedicated credentials before connecting', async () => {
    const f = fixture(); f.dependencies.environment.SUPABASE_URL = 'https://remote.example';
    await expect(main(['extract', id], f.dependencies)).rejects.toMatchObject({ code: 'INVALID_LOCAL_CONFIG' });
    expect(f.Pool).not.toHaveBeenCalled();
    const g = fixture(); g.dependencies.loadLocalRoleOptions.mockRejectedValue(new Error('missing'));
    await expect(main(['extract', id], g.dependencies)).rejects.toMatchObject({ code: 'INVALID_LOCAL_CONFIG' });
    expect(g.Pool).not.toHaveBeenCalled();
  });
});

describe('closed local documentary commands', () => {
  it('passes only a descriptor token to read-only preparation', async () => {
    const f = fixture(), descriptorSelection = `fixture-documentary@2:${'a'.repeat(64)}`;
    await main(['documentary-prepare', id, descriptorSelection], f.dependencies);
    expect(f.runtime.documentaryPrepare).toHaveBeenCalledExactlyOnceWith({ command: 'documentary-prepare', extractionArtifactId: id, descriptorSelection });
    expect(f.dependencies.readProposal).toBeUndefined();
  });
  it('uses reviewer credentials and the supersession wrapper for corrections', async () => {
    const f = fixture(), input = { manifest: { version: 1 }, reviewReference: 'correction evidence', expectedManifestSha256: 'b'.repeat(64) };
    f.dependencies.readProposal = vi.fn(async () => JSON.stringify(input));
    await main(['documentary-supersede', 'supersession.json'], f.dependencies);
    expect(f.runtime.documentarySupersede).toHaveBeenCalledExactlyOnceWith(input);
    expect(f.runtime.documentaryRegister).not.toHaveBeenCalled();
    expect(f.dependencies.loadLocalRoleOptions).toHaveBeenCalledWith('reviewer');
    expect(f.dependencies.importCandidates).not.toHaveBeenCalled();
    expect(f.PrivateLocalStorage).toHaveBeenCalledOnce();
    expect(f.end).toHaveBeenCalledOnce();
  });
  it.each([['Fox', undefined, undefined, null, null], ['Pulse', 'fiat_stellantis', undefined, 'fiat_stellantis', null],
    ['Fox', '-', id, null, id]])('searches %s read-only through candidate inspection', async (text, source, cursor, sourceKey, afterId) => {
    const f = fixture(), argv = ['documentary-search', text, source, cursor].filter((value) => value !== undefined);
    expect(await main(argv, f.dependencies)).toEqual({ candidates: [], nextAfterId: null });
    expect(f.runtime.documentarySearch).toHaveBeenCalledExactlyOnceWith({ command: 'documentary-search', text, sourceKey, afterId });
    expect(f.dependencies.loadLocalRoleOptions).toHaveBeenCalledWith('ingest');
    expect(f.PrivateLocalStorage).toHaveBeenCalledWith({ url: LOCAL_SUPABASE_URL, key: 'local-test' });
    expect(f.runtime.documentaryRegister).not.toHaveBeenCalled(); expect(f.end).toHaveBeenCalledOnce();
  });
  it.each([['documentary-search'], ['documentary-search', 'Fox', '-', id, 'extra']])('rejects malformed search arguments %j', async (...argv) => {
    const f = fixture(); await expect(main(argv, f.dependencies)).rejects.toMatchObject({ code: 'INVALID_COMMAND' });
    expect(f.Pool).not.toHaveBeenCalled();
  });
  it('prepares read-only using ingest and private local Storage', async () => {
    const f = fixture();
    expect(await main(['documentary-prepare', id], f.dependencies)).toMatchObject({ manifestSha256: 'a'.repeat(64) });
    expect(f.dependencies.loadLocalRoleOptions).toHaveBeenCalledWith('ingest');
    expect(f.runtime.documentaryPrepare).toHaveBeenCalledWith({ command: 'documentary-prepare', extractionArtifactId: id });
    expect(f.runtime.documentaryRegister).not.toHaveBeenCalled();
    expect(f.PrivateLocalStorage).toHaveBeenCalledWith({ url: LOCAL_SUPABASE_URL, key: 'local-test' });
    expect(f.end).toHaveBeenCalledOnce();
  });
  it('registers a parsed wrapper through the reviewer repository', async () => {
    const f = fixture(), registration = { manifest: { version: 1 }, reviewReference: 'reviewed document' };
    f.dependencies.readProposal = vi.fn(async () => JSON.stringify(registration));
    expect(await main(['documentary-register', 'registration.json'], f.dependencies)).toEqual({ extractionArtifactId: id, reused: false });
    expect(f.dependencies.loadLocalRoleOptions).toHaveBeenCalledWith('reviewer');
    expect(f.dependencies.importSilverReview).toHaveBeenCalledOnce();
    expect(f.dependencies.importCandidates).not.toHaveBeenCalled();
    expect(f.runtime.documentaryRegister).toHaveBeenCalledExactlyOnceWith(registration);
    expect(f.end).toHaveBeenCalledOnce();
  });
  it.each(['{', ' '.repeat(1024 * 1024 + 1)])('rejects malformed or oversized registration before runtime write', async (text) => {
    const f = fixture(); f.dependencies.readProposal = vi.fn(async () => text);
    await expect(main(['documentary-register', 'registration.json'], f.dependencies)).rejects.toMatchObject({ code: 'DOCUMENTARY_MANIFEST_INVALID' });
    expect(f.runtime.documentaryRegister).not.toHaveBeenCalled();
    expect(f.end).toHaveBeenCalledOnce();
  });
  it.each([['documentary-prepare'], ['documentary-prepare', id, 'layout.json'], ['documentary-prepare', id, '../maps.json'],
    ['documentary-supersede'], ['documentary-supersede', 'file.json', '--policy'], ['documentary-register'],
    ['documentary-register', 'file.json', '--policy']])('rejects open arguments %j before configuration', async (...argv) => {
    const f = fixture(); await expect(main(argv, f.dependencies)).rejects.toMatchObject({ code: 'INVALID_COMMAND' });
    expect(f.Pool).not.toHaveBeenCalled();
    expect(f.dependencies.loadLocalSettings).not.toHaveBeenCalled();
  });
  it.each(['documentary-prepare', 'documentary-register', 'documentary-supersede'])('rejects missing Storage key and remote %s', async (command) => {
    const f = fixture(); f.dependencies.loadLocalSettings.mockResolvedValue({});
    await expect(main([command, id], f.dependencies)).rejects.toMatchObject({ code: 'INVALID_LOCAL_CONFIG' });
    expect(f.dependencies.createRuntime).not.toHaveBeenCalled();
    const g = fixture(); g.dependencies.environment.DATABASE_URL = 'postgresql://remote.example/postgres';
    await expect(main([command, id], g.dependencies)).rejects.toMatchObject({ code: 'INVALID_LOCAL_CONFIG' });
    expect(g.Pool).not.toHaveBeenCalled();
  });
});

describe('closed Firecrawl PDF CLI', () => {
  it('enqueues exactly a response ID and run key with host-selected PDF repository and local Storage', async () => {
    const f = fixture();
    expect(await main(['firecrawl-pdf-enqueue', id, 'offline-pdf-run'], f.dependencies)).toEqual({ runId: id });
    expect(f.runtime.enqueueFirecrawlPdf).toHaveBeenCalledWith({ command: 'firecrawl-pdf-enqueue', responseArtifactId: id, runKey: 'offline-pdf-run' });
    expect(f.dependencies.importFirecrawlPdf).toHaveBeenCalledOnce();
    expect(f.dependencies.loadLocalRoleOptions).toHaveBeenCalledWith('ingest');
    expect(f.PrivateLocalStorage).toHaveBeenCalledWith({ url: LOCAL_SUPABASE_URL, key: 'local-test' });
    expect(f.end).toHaveBeenCalledOnce();
  });
  it.each([['firecrawl-pdf-enqueue', id], ['firecrawl-pdf-enqueue', id, 'run', '--field'],
    ['firecrawl-pdf-enqueue', id, 'run', '--image'], ['firecrawl-pdf-enqueue', id, 'run', '--encoding']])('rejects incomplete or open arguments %j', async (...argv) => {
    const f = fixture(); await expect(main(argv, f.dependencies)).rejects.toMatchObject({ code: 'INVALID_COMMAND' });
    expect(f.dependencies.loadLocalSettings).not.toHaveBeenCalled();
  });
  it('requires a dedicated private Storage key before preparing the response', async () => {
    const f = fixture(); f.dependencies.loadLocalSettings.mockResolvedValue({});
    await expect(main(['firecrawl-pdf-enqueue', id, 'run'], f.dependencies)).rejects.toMatchObject({ code: 'INVALID_LOCAL_CONFIG' });
    expect(f.dependencies.createRuntime).not.toHaveBeenCalled(); expect(f.end).toHaveBeenCalledOnce();
  });
});

describe('closed local workbook CLI', () => {
  const sha = '584ce92296f5650409dc6225af0d48b11130da7ffcb06a5f3faddee41db8ff3c';
  it('enqueues only a hash and uses host-selected repository without Storage credentials', async () => {
    const f=fixture(); f.dependencies.loadLocalSettings.mockResolvedValue({});
    expect(await main(['workbook-enqueue',sha,'received-four'],f.dependencies)).toEqual({runId:id});
    expect(f.runtime.enqueueWorkbook).toHaveBeenCalledWith({command:'workbook-enqueue',approvedSha256:sha,runKey:'received-four'});
    expect(f.dependencies.importWorkbooks).toHaveBeenCalledOnce(); expect(f.PrivateLocalStorage).not.toHaveBeenCalled();
    expect(f.dependencies.loadLocalRoleOptions).toHaveBeenCalledWith('ingest'); expect(f.end).toHaveBeenCalledOnce();
  });
  it('processes a bounded workbook run with private local Storage', async () => {
    const f=fixture();
    expect(await main(['workbooks',id,'4'],f.dependencies)).toEqual({processed:1});
    expect(f.runtime.workbooksAll).toHaveBeenCalledWith({command:'workbooks',runId:id,limit:4});
    expect(f.PrivateLocalStorage).toHaveBeenCalledWith({url:LOCAL_SUPABASE_URL,key:'local-test'});
  });
  it.each([['workbook-enqueue','../file','run'],['workbook-enqueue','https://inmetro.gov.br/input','run'],
    ['workbook-enqueue',sha,'run','--path'],['workbooks',id,'101'],['workbooks',id,'0'],['workbooks',id,'1','--source']])(
    'rejects arbitrary path/URL/extra arguments %j before loading configuration',async(...argv)=>{
      const f=fixture(); await expect(main(argv,f.dependencies)).rejects.toMatchObject({code:'INVALID_COMMAND'});
      expect(f.dependencies.loadLocalSettings).not.toHaveBeenCalled(); expect(f.Pool).not.toHaveBeenCalled();
    });
});
