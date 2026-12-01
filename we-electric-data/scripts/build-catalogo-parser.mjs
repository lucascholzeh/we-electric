import { createHash } from 'node:crypto';
import { cp, copyFile, mkdir, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PARSER_MANIFEST, PARSER_STATE, parserDockerCommand, removeParserDirectory } from '../src/catalogo/extraction/isolatedRunner.js';
import { PDF_VERSION, PDF_LIMITS, PDF_OPTIONS, PDF_TEXT_OPTIONS } from '../src/catalogo/extraction/pdfSchema.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const fail = (message) => { throw new Error(message); };

async function inputHashes(directory, current = directory) {
  const entries = await readdir(current, { withFileTypes: true });
  const records = [];
  for (const entry of entries.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
    const path = join(current, entry.name);
    if (entry.isDirectory()) records.push(...await inputHashes(directory, path));
    else if (entry.isFile()) records.push({ path: relative(directory, path).replaceAll('\\', '/'),
      sha256: createHash('sha256').update(await readFile(path)).digest('hex') });
    else fail('PARSER_BUILD_INPUT_TYPE');
  }
  return records;
}

export async function buildParserImage() {
  const dependency = JSON.parse(await readFile(join(root, 'node_modules/xlsx/package.json'), 'utf8'));
  if (dependency.version !== '0.20.3') fail('PARSER_DEPENDENCY_VERSION');
  const pdfDependency = JSON.parse(await readFile(join(root, 'node_modules/pdfjs-dist/package.json'), 'utf8'));
  if (pdfDependency.version !== PDF_VERSION) fail('PARSER_DEPENDENCY_VERSION');
  await mkdir(PARSER_STATE, { recursive: true, mode: 0o700 });
  const context = await mkdtemp(join(PARSER_STATE, 'build-'));
  try {
    // Explicitly construct the context. Never use the repository as build context.
    await copyFile(join(root, 'containers/catalogo-parser/Dockerfile'), join(context, 'Dockerfile'));
    await copyFile(join(root, 'src/catalogo/extraction/worker.mjs'), join(context, 'worker.mjs'));
    await copyFile(join(root, 'src/catalogo/extraction/workbook.js'), join(context, 'workbook.js'));
    for (const file of ['pdfWorker.mjs', 'pdf.js', 'pdfSchema.js']) await copyFile(join(root, 'src/catalogo/extraction', file), join(context, file));
    await writeFile(join(context, 'package.json'), '{"type":"module","private":true}\n');
    const pdfDirectory = join(context, 'pdfjs-dist');
    await mkdir(join(pdfDirectory, 'legacy/build'), { recursive: true });
    // Text-only JavaScript and local decoding data. No optional native canvas,
    // browser viewer, images, scripts, WASM or host platform binaries.
    for (const file of ['package.json', 'LICENSE', 'legacy/build/pdf.mjs', 'legacy/build/pdf.worker.mjs']) {
      await copyFile(join(root, 'node_modules/pdfjs-dist', file), join(pdfDirectory, file));
    }
    for (const directory of ['cmaps', 'standard_fonts']) await cp(join(root, 'node_modules/pdfjs-dist', directory), join(pdfDirectory, directory), { recursive: true });
    await cp(join(root, 'node_modules/xlsx'), join(context, 'xlsx'), {
      recursive: true, dereference: false,
      filter: (source) => !/(?:^|[\\/])(?:\.env(?:\.[^\\/]*)?|\.git|\.npmrc|\.aws|\.codex)(?:[\\/]|$)/i.test(source),
    });
    const buildInputs = await inputHashes(context);
    const buildInputsSha256 = createHash('sha256').update(JSON.stringify(buildInputs)).digest('hex');
    // Pull only during this explicit build, pin its recorded immutable digest.
    process.stdout.write('Parser: obtendo base oficial node:24-slim...\n');
    await parserDockerCommand(['pull', 'node:24-slim']);
    const [base] = JSON.parse(await parserDockerCommand(['image', 'inspect', 'node:24-slim']));
    const baseDigest = base.RepoDigests?.find((digest) => /^node@sha256:[a-f0-9]{64}$/.test(digest));
    if (!baseDigest) fail('PARSER_BASE_NOT_PINNED');
    await parserDockerCommand(['build', '--network', 'none', '--pull=false', '--build-arg', `BASE_IMAGE=${baseDigest}`,
      '--tag', 'we-electric-catalogo-parser:local', context]);
    const [image] = JSON.parse(await parserDockerCommand(['image', 'inspect', 'we-electric-catalogo-parser:local']));
    if (!/^sha256:[a-f0-9]{64}$/.test(image.Id)) fail('PARSER_IMAGE_NOT_PINNED');
    const manifest = { schemaVersion: 1, imageId: image.Id, baseDigest, parserVersion: '0.20.3', pdfParserVersion: PDF_VERSION,
      pdfOutputSchemaVersion: 1, pdfLimits: PDF_LIMITS, pdfOptions: PDF_OPTIONS, pdfTextOptions: PDF_TEXT_OPTIONS, buildInputsSha256, buildInputs };
    await writeFile(PARSER_MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });
    return manifest;
  } finally { await removeParserDirectory(context); }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try { const result = await buildParserImage(); process.stdout.write(`${JSON.stringify({ imageId: result.imageId, buildInputsSha256: result.buildInputsSha256, pdfParserVersion: result.pdfParserVersion })}\n`); }
  catch { process.stderr.write('PARSER_BUILD_FAILED\n'); process.exitCode = 1; }
}
