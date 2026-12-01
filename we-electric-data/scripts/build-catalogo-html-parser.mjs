import { createHash } from 'node:crypto';
import { cp, copyFile, mkdir, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { HTML_PARSER_MANIFEST, PARSER_MANIFEST, PARSER_STATE, parserDockerCommand, removeParserDirectory, validateHtmlManifest } from '../src/catalogo/extraction/isolatedRunner.js';
import { HTML_VERSION, HTML_ADAPTER_VERSION, HTML_CONTRACT_VERSION, HTML_VALIDATOR_VERSION, HTML_OPTIONS, HTML_LIMITS } from '../src/catalogo/extraction/htmlSchema.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const hash = (value) => createHash('sha256').update(value).digest('hex');
const fail = () => { throw new Error('HTML_BUILD_INPUT_INVALID'); };

async function hashes(directory, current = directory) {
  const entries = await readdir(current, { withFileTypes: true });
  const records = [];
  for (const entry of entries.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
    const path = join(current, entry.name);
    if (entry.isDirectory()) records.push(...await hashes(directory, path));
    else if (entry.isFile()) records.push({ path: relative(directory, path).replaceAll('\\', '/'), sha256: hash(await readFile(path)) });
    else fail();
  }
  return records;
}

// Resolve each dependency from its actual parent, retaining nested version layouts.
// Only the closed mandatory dependency tree is copied, never host node_modules.
async function dependencyDirectories() {
  const found = new Set();
  async function visit(name, parent) {
    if (!/^(?:@[a-z0-9_.-]+\/)?[a-z0-9_.-]+$/i.test(name)) fail();
    const require = createRequire(join(parent, 'package.json'));
    let directory = dirname(require.resolve(name));
    let manifest;
    for (;;) {
      try { const candidate = JSON.parse(await readFile(join(directory, 'package.json'), 'utf8')); if (candidate.name === name) { manifest = candidate; break; } }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
      const next = dirname(directory); if (next === directory) fail(); directory = next;
    }
    const local = relative(join(root, 'node_modules'), directory);
    if (!local || local.startsWith(`..${sep}`) || local === '..') fail();
    if (found.has(directory)) return;
    found.add(directory);
    if (name === 'cheerio' && manifest.version !== HTML_VERSION) fail();
    if (name === 'parse5-htmlparser2-tree-adapter' && manifest.version !== HTML_ADAPTER_VERSION) fail();
    for (const dependency of Object.keys(manifest.dependencies ?? {}).sort()) await visit(dependency, directory);
  }
  await visit('cheerio', root);
  await visit('parse5-htmlparser2-tree-adapter', root);
  return [...found].sort();
}

export async function buildHtmlParserImage() {
  const pdfBefore = await readFile(PARSER_MANIFEST);
  const approved = JSON.parse(pdfBefore);
  if (!/^node@sha256:[a-f0-9]{64}$/.test(approved.baseDigest)) fail();
  const [base] = JSON.parse(await parserDockerCommand(['image', 'inspect', approved.baseDigest]));
  if (!base.RepoDigests?.includes(approved.baseDigest)) fail();
  const dependencies = await dependencyDirectories();
  await mkdir(PARSER_STATE, { recursive: true, mode: 0o700 });
  const context = await mkdtemp(join(PARSER_STATE, 'html-build-'));
  try {
    await copyFile(join(root, 'containers/catalogo-html-parser/Dockerfile'), join(context, 'Dockerfile'));
    for (const file of ['html.js', 'htmlSchema.js', 'htmlWorker.mjs']) await copyFile(join(root, 'src/catalogo/extraction', file), join(context, file));
    await writeFile(join(context, 'package.json'), '{"type":"module","private":true}\n');
    for (const directory of dependencies) {
      const destination = join(context, 'node_modules', relative(join(root, 'node_modules'), directory));
      await mkdir(dirname(destination), { recursive: true });
      await cp(directory, destination, { recursive: true, dereference: false,
        // Nested dependencies are separately selected and hashed through the closure.
        filter: (source) => source === directory || !/(?:^|[\\/])(?:node_modules|\.env(?:\.[^\\/]*)?|\.git|\.npmrc|\.aws|\.codex)(?:[\\/]|$)/i.test(relative(directory, source)),
      });
    }
    const buildInputs = (await hashes(context)).sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
    const buildInputsSha256 = hash(JSON.stringify(buildInputs));
    await parserDockerCommand(['build', '--network', 'none', '--pull=false', '--build-arg', `BASE_IMAGE=${approved.baseDigest}`,
      '--tag', 'we-electric-catalogo-html-parser:local', context]);
    const [image] = JSON.parse(await parserDockerCommand(['image', 'inspect', 'we-electric-catalogo-html-parser:local']));
    const manifest = { schemaVersion: 1, format: 'html', parserName: 'cheerio', parserVersion: HTML_VERSION,
      outputContractVersion: HTML_CONTRACT_VERSION, validatorVersion: HTML_VALIDATOR_VERSION, options: HTML_OPTIONS,
      limits: HTML_LIMITS, imageId: image.Id, baseDigest: approved.baseDigest, buildInputs, buildInputsSha256 };
    validateHtmlManifest(manifest);
    if (!(await readFile(PARSER_MANIFEST)).equals(pdfBefore)) fail();
    await writeFile(HTML_PARSER_MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });
    return manifest;
  } finally { await removeParserDirectory(context); }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try { const image = await buildHtmlParserImage(); process.stdout.write(`${JSON.stringify({ imageId: image.imageId, buildInputsSha256: image.buildInputsSha256, inputs: image.buildInputs.length })}\n`); }
  catch (error) { process.stderr.write(`${error.code ?? 'HTML_BUILD_FAILED'}: ${error.message}\n`); process.exitCode = 1; }
}
