import { readFile, open } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { assertLocalUrl, LOCAL_DATABASE_URL, LOCAL_SUPABASE_URL } from '../src/localSafety.js';
import { createCatalogRuntime, diagnosticCode, loadInventory, runtimeError } from '../src/catalogo/runtime.js';
import { loadLocalRoleOptions } from '../src/catalogo/localRoles.js';
import { createPaidCatalogRuntime } from '../src/catalogo/paidRuntime.js';
import { reviewPaidCharge,finishPaidTask } from '../src/catalogo/paidReview.js';
import { approvePaidPolicy } from '../src/catalogo/operations.js';
import { parseGoldCommand, createGoldRuntime } from '../src/catalogo/gold.js';
import { goldDiagnosticCode } from '../src/catalogo/goldRepository.js';

const SETTINGS = new URL('../.env.catalogo.local', import.meta.url);
export const HELP = `catalogo-local (local DB15422 / private Storage15421)
discover <sourceKey> <runKey>
acquire <runId> [limit]
paid-enqueue <task.json> (explicit hosted request)
paid-acquire <runId> [limit=1]
paid-recover <reservationId> (offline only)
paid-policy <policy.json> (reviewer)
paid-review <review.json> (reviewer)
paid-finish <reservationId> <reviewId> (reviewer)
paid-credits
gold-build <key> <description> (reviewer)
gold-validate <revision> <reason> (reviewer)
gold-activate <key> <revision> <expectedPublicationId|none> <reason> (publisher)
gold-rollback <key> <revision> <expectedPublicationId> <reason> (publisher)
gold-show [revision] (filtered published read)
workbook-enqueue <approvedSha256> <runKey>
workbooks <runId> [limit]
extract-enqueue <originalArtifactId> <runKey>
firecrawl-html-enqueue <responseArtifactId> <runKey>
firecrawl-pdf-enqueue <responseArtifactId> <runKey>
extract <runId> [limit]
candidates-enqueue <extractionArtifactId> <runKey>
candidates <runId> [limit]
candidates-list <batchId> [afterOrdinal]
candidate-show <candidateId>
documentary-prepare <extractionArtifactId> [name@version:mapSha256] (read only)
documentary-register <registration.json> (reviewer)
documentary-supersede <supersession.json> (reviewer; manifest, reviewReference, expectedManifestSha256)
documentary-search <text> [sourceKey|-] [afterId] (read only, max50)
review-check <proposal.json> (reviewer, read only; explicit policyVersion in proposal)
review-apply <proposal.json> (reviewer, atomic decision)
status <runId>
credits`;

export async function readReviewProposalFile(filename) {
  const file = await open(filename, 'r');
  try {
    const metadata = await file.stat();
    const maxBytes = 1024 * 1024;
    if (!metadata.isFile() || metadata.size > maxBytes) throw runtimeError('INVALID_REVIEW_PROPOSAL');
    const buffer = Buffer.alloc(maxBytes + 1);
    let total = 0;
    for (;;) {
      const { bytesRead } = await file.read(buffer, total, buffer.length - total, null);
      total += bytesRead;
      if (total > maxBytes) throw runtimeError('INVALID_REVIEW_PROPOSAL');
      if (!bytesRead) break;
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, total));
  } finally { await file.close(); }
}

export async function readDocumentaryRegistrationFile(filename) {
  try { return await readReviewProposalFile(filename); }
  catch { throw runtimeError('DOCUMENTARY_MANIFEST_INVALID'); }
}

async function localSettings() {
  let contents;
  try { contents = await readFile(SETTINGS, 'utf8'); }
  catch (error) { if (error.code === 'ENOENT') return {}; throw error; }
  const { parse } = await import('dotenv');
  return parse(contents);
}

function localUrls(configuration) {
  const connectionString = assertLocalUrl(configuration.DATABASE_URL ?? LOCAL_DATABASE_URL, 'DATABASE_URL');
  const url = assertLocalUrl(configuration.SUPABASE_URL ?? LOCAL_SUPABASE_URL, 'SUPABASE_URL');
  if (new URL(connectionString).port !== '15422' || new URL(url).port !== '15421') throw runtimeError('INVALID_LOCAL_CONFIG');
  return { connectionString, url };
}

function commandInput(argv) {
  if (!Array.isArray(argv)) throw runtimeError('INVALID_COMMAND');
  if (argv[0]?.startsWith('gold-')) return parseGoldCommand(argv);
  const [command, first, second, ...extra] = argv;
  if (command === 'documentary-search') {
    if (!first || extra.length > 1) throw runtimeError('INVALID_COMMAND');
    return { command, text: first, sourceKey: second === undefined || second === '-' ? null : second, afterId: extra[0] ?? null };
  }
  if (extra.length) throw runtimeError('INVALID_COMMAND');
  if (command === '--help' && first === undefined) return { command };
  if (['paid-enqueue','paid-policy','paid-review'].includes(command)&&first&&second===undefined) return { command,proposalPath:first };
  if (command==='paid-finish'&&first&&second) return { command,reservationId:first,reviewId:second };
  if (command==='paid-recover'&&first&&second===undefined) return { command,reservationId:first };
  if (command==='paid-credits'&&first===undefined) return { command };
  if (command==='paid-acquire'&&first&&(second===undefined||/^[1-9]\d*$/u.test(second))) {
    const limit=second===undefined?1:Number(second); if(limit<=100) return { command,runId:first,limit };
  }
  if (command === 'discover' && first && second) return { command, sourceKey: first, runKey: second };
  if (command === 'workbook-enqueue' && first && second && /^[a-f0-9]{64}$/.test(first)) return { command, approvedSha256: first, runKey: second };
  if (command === 'extract-enqueue' && first && second) return { command, originalArtifactId: first, runKey: second };
  if (command === 'firecrawl-html-enqueue' && first && second) return { command, responseArtifactId: first, runKey: second };
  if (command === 'firecrawl-pdf-enqueue' && first && second) return { command, responseArtifactId: first, runKey: second };
  if (command === 'candidates-enqueue' && first && second) return { command, extractionArtifactId: first, runKey: second };
  if (command === 'candidates-list' && first && (second === undefined || /^(0|[1-9]\d*)$/.test(second))) {
    const afterOrdinal = second === undefined ? -1 : Number(second);
    if (Number.isSafeInteger(afterOrdinal) && afterOrdinal < 100000) return { command, batchId: first, afterOrdinal };
  }
  if (command === 'candidate-show' && first && second === undefined) return { command, candidateId: first };
  if (command === 'documentary-prepare' && first && (second === undefined || /^[A-Za-z0-9][A-Za-z0-9._-]*@[A-Za-z0-9][A-Za-z0-9._-]*:[a-f0-9]{64}$/u.test(second))) {
    return { command, extractionArtifactId: first, ...(second === undefined ? {} : { descriptorSelection: second }) };
  }
  if (['documentary-register', 'documentary-supersede'].includes(command) && first && second === undefined) return { command, proposalPath: first };
  if (['review-check', 'review-apply'].includes(command) && first && second === undefined) return { command, proposalPath: first };
  if (['acquire', 'extract', 'candidates', 'workbooks'].includes(command) && first && (second === undefined || /^[1-9]\d*$/.test(second))) {
    const limit = second === undefined ? 100 : Number(second);
    if (limit <= 100) return { command, runId: first, limit };
  }
  if (command === 'status' && first && second === undefined) return { command, runId: first };
  if (command === 'credits' && first === undefined) return { command };
  throw runtimeError('INVALID_COMMAND');
}

// Configuration is loaded only after choosing local mode. Storage credentials
// come exclusively from the ignored local settings file, never the legacy .env.
export async function main(argv, dependencies = {}) {
  const environment = dependencies.environment ?? process.env;
  const input = commandInput(argv);
  if (input.command === '--help') return { help: HELP };
  if (environment.WE_ENV !== undefined && environment.WE_ENV !== 'local') throw runtimeError('LOCAL_ONLY');
  environment.WE_ENV = 'local';
  try { localUrls(environment); } catch { throw runtimeError('INVALID_LOCAL_CONFIG'); }
  const settings = await (dependencies.loadLocalSettings ?? localSettings)();
  const { config } = await (dependencies.importConfig ?? (() => import('../src/config.js')))();
  if (config.WE_ENV !== 'local') throw runtimeError('LOCAL_ONLY');
  let options;
  try { options = localUrls(config); } catch { throw runtimeError('INVALID_LOCAL_CONFIG'); }
  let roleOptions;
  const reviewCommand = ['review-check', 'review-apply'].includes(input.command);
  const documentaryRegistration = ['documentary-register', 'documentary-supersede'].includes(input.command);
  const paidCommand = input.command.startsWith('paid-');
  const paidReviewer = ['paid-policy','paid-review','paid-finish'].includes(input.command);
  const goldCommand = input.command.startsWith('gold-');
  const goldRole = ['gold-activate', 'gold-rollback'].includes(input.command) ? 'publisher' : 'reviewer';
  try { roleOptions = await (dependencies.loadLocalRoleOptions ?? loadLocalRoleOptions)(goldCommand ? goldRole : reviewCommand||paidReviewer||documentaryRegistration ? 'reviewer' : 'ingest'); }
  catch { throw runtimeError('INVALID_LOCAL_CONFIG'); }
  const inventory = goldCommand ? undefined : await (dependencies.loadInventory ?? loadInventory)();
  const { default: pg } = await (dependencies.importPg ?? (() => import('pg')))();
  const pool = new pg.Pool({ ...roleOptions, max: 4 });
  try {
    if (goldCommand) {
      const { GoldRepository } = await (dependencies.importGold ?? (() => import('../src/catalogo/goldRepository.js')))();
      const runtime = createGoldRuntime(new GoldRepository(pool, goldRole));
      const { command: _command, operation, ...request } = input;
      return await runtime[operation](request);
    }
    let repository;
    let storage;
    let extractionRepository;
    let candidateRepository;
    let silverReviewRepository;
    let localWorkbookRepository;
    let firecrawlHtmlRepository;
    let firecrawlPdfRepository;
    if (['firecrawl-pdf-enqueue', 'extract'].includes(input.command)) {
      const { FirecrawlPdfRepository } = await (dependencies.importFirecrawlPdf ?? (() => import('../src/catalogo/firecrawlPdfRepository.js')))();
      firecrawlPdfRepository = new FirecrawlPdfRepository(pool);
    }
    if (['firecrawl-html-enqueue', 'extract'].includes(input.command)) {
      const { FirecrawlHtmlRepository } = await (dependencies.importFirecrawlHtml ?? (() => import('../src/catalogo/firecrawlHtmlRepository.js')))();
      firecrawlHtmlRepository = new FirecrawlHtmlRepository(pool);
    }
    if (['workbook-enqueue', 'workbooks', 'extract-enqueue', 'extract'].includes(input.command)) {
      const { LocalWorkbookRepository } = await (dependencies.importWorkbooks ?? (() => import('../src/catalogo/localWorkbookRepository.js')))();
      localWorkbookRepository = new LocalWorkbookRepository(pool);
    }
    if (['candidates-enqueue', 'candidates', 'candidates-list', 'candidate-show', 'status', 'documentary-prepare', 'documentary-search'].includes(input.command)) {
      const { CandidateRepository } = await (dependencies.importCandidates ?? (() => import('../src/catalogo/candidateRepository.js')))();
      candidateRepository = new CandidateRepository(pool);
    }
    if (reviewCommand || documentaryRegistration) {
      const { SilverReviewRepository } = await (dependencies.importSilverReview ?? (() => import('../src/catalogo/silverReviewRepository.js')))();
      silverReviewRepository = new SilverReviewRepository(pool);
    }
    if (['extract', 'extract-enqueue'].includes(input.command)) {
      const { ExtractionRepository } = await (dependencies.importExtraction ?? (() => import('../src/catalogo/extractionRepository.js')))();
      extractionRepository = new ExtractionRepository(pool);
    }
    if (['acquire', 'workbooks', 'extract', 'firecrawl-html-enqueue', 'firecrawl-pdf-enqueue', 'candidates-enqueue', 'candidates', 'candidate-show', 'review-check', 'review-apply','paid-acquire','paid-recover','paid-review', 'documentary-prepare', 'documentary-register', 'documentary-supersede', 'documentary-search'].includes(input.command)) {
      const key = settings.SUPABASE_SERVICE_ROLE_KEY;
      if (typeof key !== 'string' || !key.trim()) throw runtimeError('INVALID_LOCAL_CONFIG');
      const { ArtifactRepository, PrivateLocalStorage } = await (dependencies.importAcquisition ?? (async () => {
        const [repositoryModule, storageModule] = await Promise.all([
          import('../src/catalogo/artifactRepository.js'), import('../src/catalogo/privateStorage.js'),
        ]);
        return { ...repositoryModule, ...storageModule };
      }))();
      repository = new ArtifactRepository(pool);
      storage = new PrivateLocalStorage({ url: options.url, key });
    }
    if (paidCommand) {
      const paid=(dependencies.createPaidRuntime??createPaidCatalogRuntime)({ pool,inventory,repository,storage,credential:environment.FIRECRAWL_API_KEY });
      if (input.command==='paid-acquire') return await paid.runAll(input);
      if (input.command==='paid-recover') return await paid.recover(input);
      if (input.command==='paid-credits') return await paid.credits();
      if (input.command==='paid-finish') return await (dependencies.finishPaidTask??finishPaidTask)(pool,input);
      let proposal;
      try { proposal=JSON.parse(await (dependencies.readProposal??readReviewProposalFile)(input.proposalPath)); }
      catch { throw runtimeError('INVALID_REVIEW_PROPOSAL'); }
      if (input.command==='paid-enqueue') return await paid.enqueuePaid(proposal);
      if (input.command==='paid-policy') return await (dependencies.approvePaidPolicy??approvePaidPolicy)(pool,proposal);
      return await (dependencies.reviewPaidCharge??reviewPaidCharge)({ ...proposal,pool,repository,storage });
    }
    const runtime = (dependencies.createRuntime ?? createCatalogRuntime)({ pool, inventory, repository, storage, extractionRepository,
      candidateRepository, silverReviewRepository, localWorkbookRepository, firecrawlHtmlRepository, firecrawlPdfRepository });
    if (input.command === 'workbook-enqueue') return await runtime.enqueueWorkbook(input);
    if (input.command === 'workbooks') return await runtime.workbooksAll(input);
    if (input.command === 'candidates-enqueue') return await runtime.enqueueCandidates(input);
    if (input.command === 'candidates') return await runtime.candidatesAll(input);
    if (input.command === 'candidates-list') return await runtime.candidatesList(input);
    if (input.command === 'candidate-show') return await runtime.candidateShow(input);
    if (input.command === 'documentary-prepare') return await runtime.documentaryPrepare(input);
    if (input.command === 'documentary-search') return await runtime.documentarySearch(input);
    if (documentaryRegistration) {
      let registration;
      try {
        const text = await (dependencies.readProposal ?? readDocumentaryRegistrationFile)(input.proposalPath);
        if (Buffer.byteLength(text) > 1024 * 1024) throw runtimeError('DOCUMENTARY_MANIFEST_INVALID');
        registration = JSON.parse(text);
      } catch { throw runtimeError('DOCUMENTARY_MANIFEST_INVALID'); }
      return input.command === 'documentary-supersede' ? await runtime.documentarySupersede(registration) : await runtime.documentaryRegister(registration);
    }
    if (reviewCommand) {
      const readProposal = dependencies.readProposal ?? readReviewProposalFile;
      let proposal;
      try {
        const text = await readProposal(input.proposalPath);
        if (Buffer.byteLength(text) > 1024 * 1024) throw runtimeError('INVALID_REVIEW_PROPOSAL');
        proposal = JSON.parse(text);
      } catch { throw runtimeError('INVALID_REVIEW_PROPOSAL'); }
      return input.command === 'review-check' ? await runtime.reviewCheck({ proposal }) : await runtime.reviewApply({ proposal });
    }
    if (input.command === 'discover') return await runtime.discoverSeeds(input);
    if (input.command === 'acquire') return await runtime.runAll(input);
    if (input.command === 'extract-enqueue') return await runtime.enqueueExtraction(input);
    if (input.command === 'firecrawl-html-enqueue') return await runtime.enqueueFirecrawlHtml(input);
    if (input.command === 'firecrawl-pdf-enqueue') return await runtime.enqueueFirecrawlPdf(input);
    if (input.command === 'extract') return await runtime.extractAll(input);
    if (input.command === 'status') return await runtime.status(input);
    return await runtime.credits();
  } finally { await pool.end(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { process.stdout.write(`${JSON.stringify({ success: true, data: await main(process.argv.slice(2)) })}\n`); }
  catch (error) {
    process.stderr.write(`${JSON.stringify({ success: false, error: process.argv[2]?.startsWith('gold-')
      ? goldDiagnosticCode(error) : diagnosticCode(error) })}\n`);
    process.exitCode = 1;
  }
}
