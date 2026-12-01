import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { extractPdfIsolated, extractWorkbookIsolated, PARSER_MANIFEST } from '../src/catalogo/extraction/isolatedRunner.js';
import { PDF_VERSION, PDF_LIMITS, validatePdfResult } from '../src/catalogo/extraction/pdfSchema.js';
import { syntheticPdf } from './fixtures/pdf.mjs';
import { verifyParserControls } from './verify-catalogo-parser.mjs';

const workspace = fileURLToPath(new URL('../../', import.meta.url));
const originalsDirectory = join(workspace, '.catalogo-local/originals');
const reviewDirectory = join(workspace, '.catalogo-local/pdf-review');
const hash = (value) => createHash('sha256').update(value).digest('hex');

async function syntheticEvidence() {
  const bytes = syntheticPdf({ rotate: 90, userUnit: 2, activeContent: true });
  const mutable = Buffer.from(bytes);
  const pending = extractPdfIsolated({ bytes: mutable });
  mutable.fill(0);
  const first = await pending;
  const second = await extractPdfIsolated({ bytes });
  assert.deepEqual(second, first);
  const page = first.pages[0];
  assert.deepEqual(page.view, [10, 20, 290, 380]);
  assert.equal(page.rotate, 90); assert.equal(page.userUnit, 2);
  assert.equal(page.viewport.width, 720); assert.equal(page.viewport.height, 560);
  const text = page.items.find((item) => item.str === 'zero 0 / km/le');
  assert(text); assert.deepEqual(text.transform, [12, 0, 0, 12, 40, 250]);
  assert.equal(text.height, 12); assert.equal(text.dir, 'ltr'); assert.equal(text.hasEOL, true);
  assert(page.items.some((item) => item.str === 'different line'));
  assert(page.items.some((item) => item.hasEOL));
  const diagnostics = [];
  for (const [name, input, code] of [['corrupt', Buffer.from('%PDF-1.7\ninvalid\n%%EOF'), 'PDF_INVALID'],
    ['format', Buffer.from('invalid PDF'), 'PDF_FORMAT'],
    ['password', syntheticPdf({ encryptedPassword: 'test' }), 'PDF_ENCRYPTED'],
    ['empty-password', syntheticPdf({ encryptedPassword: '' }), 'PDF_ENCRYPTED'],
    ['page-limit', syntheticPdf({ pages: 501 }), 'PDF_PAGE_LIMIT'],
    ['input-limit', Buffer.alloc(PDF_LIMITS.inputBytes + 1), 'PARSER_INPUT_LIMIT']]) {
    await assert.rejects(extractPdfIsolated({ bytes: input }), { code });
    diagnostics.push({ name, code });
  }
  return { inputSha256: hash(bytes), outputSha256: hash(JSON.stringify(first)), repeated: true,
    callerMutationIgnored: true, activeContentNotExecuted: true, diagnostics };
}

async function originalsEvidence(image) {
  const manifest = JSON.parse(await readFile(join(originalsDirectory, 'inmetro-manifest.json'), 'utf8'));
  const originals = manifest.filter((entry) => entry.mediaType === 'application/pdf');
  assert.equal(originals.length, 2);
  const records = [];
  for (const original of originals) {
    assert.equal(basename(original.file), original.file);
    assert.equal(original.file, `${original.sha256}.pdf`);
    const bytes = await readFile(join(originalsDirectory, original.file));
    assert.equal(hash(bytes), original.sha256); assert.equal(bytes.length, original.byteLength);
    const rawFile = `${original.sha256}.raw.json`;
    const metadataFile = `${original.sha256}.metadata.json`;
    let rawBytes;
    let metadata;
    try { metadata = JSON.parse(await readFile(join(reviewDirectory, metadataFile), 'utf8')); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (metadata) {
      assert.equal(metadata.image.imageId, image.imageId); assert.equal(metadata.image.buildInputsSha256, image.buildInputsSha256);
      rawBytes = await readFile(join(reviewDirectory, rawFile));
      assert.equal(hash(rawBytes), metadata.outputSha256);
      validatePdfResult(JSON.parse(rawBytes), original);
    } else {
      const started = Date.now();
      const raw = await extractPdfIsolated({ bytes });
      rawBytes = Buffer.from(JSON.stringify(raw));
      metadata = { schemaVersion: 1, original, parser: { name: 'pdfjs', version: PDF_VERSION, outputSchemaVersion: 1 },
        image, rawFile, outputSha256: hash(rawBytes), outputByteLength: rawBytes.length, elapsedMs: Date.now() - started,
        pages: raw.pages.length, items: raw.pages.reduce((count, page) => count + page.items.length, 0) };
      await writeFile(join(reviewDirectory, rawFile), rawBytes, { flag: 'wx', mode: 0o600 });
      await writeFile(join(reviewDirectory, metadataFile), `${JSON.stringify(metadata, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
    }
    records.push({ originalArtifactId: original.artifactId, inputSha256: original.sha256, rawFile, metadataFile,
      outputSha256: metadata.outputSha256, outputByteLength: rawBytes.length, pages: metadata.pages, items: metadata.items });
    process.stdout.write(`PDF isolado preservado: ${original.sha256} (${metadata.pages} paginas, ${metadata.items} itens).\n`);
  }
  return records;
}

export async function verifyPdf() {
  await mkdir(reviewDirectory, { recursive: true, mode: 0o700 });
  const image = JSON.parse(await readFile(PARSER_MANIFEST, 'utf8'));
  assert.equal(image.pdfParserVersion, PDF_VERSION);
  assert(image.buildInputs.every((entry) => !/napi|canvas|\.(?:node|dll|exe|wasm)$/.test(entry.path)));
  const synthetic = await syntheticEvidence();
  const records = await originalsEvidence(image);
  const controls = await verifyParserControls();
  // One existing workbook suffices to exercise the unchanged XLSX worker in the new image.
  const workbook = await readFile(join(workspace, 'we-electric-data/inmetro/Tabela_PBEV_2023_convertida.xlsx'));
  const xlsx = await extractWorkbookIsolated({ bytes: workbook });
  const previous = JSON.parse(await readFile(join(workspace, '.catalogo-local/evidence/etapa4-workbooks.json'), 'utf8'));
  const baseline = previous.records.find((entry) => entry.input.sha256 === hash(workbook));
  assert(baseline); assert.equal(hash(JSON.stringify(xlsx)), baseline.outputSha256);
  const evidence = { schemaVersion: 1, imageId: image.imageId, buildInputsSha256: image.buildInputsSha256,
    parser: { name: 'pdfjs', version: PDF_VERSION }, limits: PDF_LIMITS, noNativeCanvasInImage: true,
    synthetic, records, controls, xlsxRegression: { inputSha256: hash(workbook), outputSha256: baseline.outputSha256, identical: true } };
  await writeFile(join(reviewDirectory, 'verification.json'), `${JSON.stringify(evidence, null, 2)}\n`, { mode: 0o600 });
  return evidence;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try { const result = await verifyPdf(); process.stdout.write(`PDF verificado: ${result.records.length} originais, diagnosticos sinteticos e isolamento.\n`); }
  catch (error) { process.stderr.write(`${error.code ?? 'PDF_VERIFICATION_FAILED'}: ${error.message}\n`); process.exitCode = 1; }
}
