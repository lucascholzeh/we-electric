import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { chmod, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDF_VERSION, validatePdfResult } from './pdfSchema.js';
import { HTML_VERSION, HTML_CONTRACT_VERSION, HTML_VALIDATOR_VERSION, HTML_OPTIONS, HTML_LIMITS, validateHtmlResult } from './htmlSchema.js';

export const PARSER_LIMITS = Object.freeze({ inputBytes: 50 * 1024 * 1024, outputBytes: 16 * 1024 * 1024, timeoutMs: 120_000 });
export const PARSER_STATE = fileURLToPath(new URL('../../../../.catalogo-local/parser/', import.meta.url));
export const PARSER_MANIFEST = join(PARSER_STATE, 'image.json');
export const HTML_PARSER_MANIFEST = join(PARSER_STATE, 'html-image.json');
const IMAGE_ID = /^sha256:[a-f0-9]{64}$/;
const CONTAINER_NAME = /^we-catalogo-parser-[a-f0-9-]{36}$/;
const WORKSPACE = fileURLToPath(new URL('../../../../', import.meta.url));
const WORKER_CODES = new Set(['PARSER_VERSION', 'DOCUMENT_SIZE', 'WORKBOOK_FORMAT', 'WORKBOOK_INVALID', 'WORKBOOK_LIMIT', 'OUTPUT_LIMIT', 'PARSER_FAILED',
  'PDF_FORMAT', 'PDF_INVALID', 'PDF_ENCRYPTED', 'PDF_PAGE_LIMIT', 'PDF_ITEM_LIMIT', 'HTML_ENCODING', 'HTML_LIMIT', 'HTML_INVALID']);

function failure(code) { return Object.assign(new Error(code), { code }); }

// An allowlist, rather than removing known key names, excludes credentials,
// inherited Docker contexts, proxies, NODE_OPTIONS and remote daemon settings.
export function parserDockerEnvironment(source = process.env) {
  const environment = {};
  for (const name of ['PATH', 'Path', 'SystemRoot', 'SYSTEMROOT', 'WINDIR', 'TEMP', 'TMP']) {
    if (source[name] !== undefined) environment[name] = source[name];
  }
  environment.DOCKER_HOST = process.platform === 'win32'
    ? 'npipe:////./pipe/dockerDesktopLinuxEngine' : 'unix:///var/run/docker.sock';
  return environment;
}

// Shared by the real-container diagnostic. No arbitrary environment, command,
// mounts, privileges, network or resource overrides are accepted.
export function parserContainerArguments({ name, input, image, format = 'xlsx' }) {
  if (!CONTAINER_NAME.test(name) || !IMAGE_ID.test(image)
    || !['xlsx', 'pdf', 'html'].includes(format) || typeof input !== 'string' || !isAbsolute(input) || /[,\r\n\0]/.test(input)) throw failure('PARSER_INVALID_CONFIGURATION');
  return ['create', '--name', name, '--pull', 'never', '--network', 'none', '--read-only',
    '--user', '65534:65534', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges:true',
    '--memory', '512m', '--memory-swap', '512m', '--cpus', '1', '--pids-limit', '64',
    '--ulimit', 'core=0', '--log-driver', 'none', '--mount', `type=bind,source=${input},target=/input/document.${format},readonly`,
    '--entrypoint', 'node', image, '--max-old-space-size=384',
    ...(format === 'html' ? ['--disallow-code-generation-from-strings', '/app/htmlWorker.mjs']
      : format === 'pdf' ? ['--disallow-code-generation-from-strings', '/app/pdfWorker.mjs'] : ['/app/worker.mjs'])];
}

// Docker output is untrusted as well. Stop reading and terminate the CLI when
// either stream exceeds its budget; the caller separately removes its container.
export function parserDockerCommand(args, { timeoutMs = PARSER_LIMITS.timeoutMs, outputBytes = PARSER_LIMITS.outputBytes } = {}) {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > PARSER_LIMITS.timeoutMs
    || !Number.isSafeInteger(outputBytes) || outputBytes < 1 || outputBytes > PARSER_LIMITS.outputBytes) throw failure('PARSER_INVALID_CONFIGURATION');
  return new Promise((resolvePromise, reject) => {
    const child = spawn('docker', args, { env: parserDockerEnvironment(), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const chunks = [];
    let size = 0;
    let stderrSize = 0;
    const stderr = [];
    let rejected;
    const stop = (code) => { rejected ??= failure(code); child.kill('SIGKILL'); };
    const timer = setTimeout(() => stop('PARSER_TIMEOUT'), timeoutMs);
    child.stdout.on('data', (chunk) => {
      size += chunk.length;
      if (size > outputBytes) stop('PARSER_OUTPUT_LIMIT');
      else if (!rejected) chunks.push(chunk);
    });
    child.stderr.on('data', (chunk) => {
      stderrSize += chunk.length;
      if (stderrSize > 64 * 1024) stop('PARSER_OUTPUT_LIMIT');
      else if (!rejected) stderr.push(chunk);
    });
    child.once('error', () => { clearTimeout(timer); reject(failure('PARSER_DOCKER_UNAVAILABLE')); });
    child.once('close', (code) => {
      clearTimeout(timer);
      if (rejected) reject(rejected);
      else if (code !== 0) {
        let workerCode;
        try {
          const diagnostic = JSON.parse(Buffer.concat(stderr).toString('utf8'));
          if (object(diagnostic) && Object.keys(diagnostic).length === 1 && WORKER_CODES.has(diagnostic.code)) workerCode = diagnostic.code;
        } catch { /* Never return arbitrary subprocess diagnostics. */ }
        reject(failure(workerCode ?? 'PARSER_PROCESS_FAILED'));
      }
      else resolvePromise(Buffer.concat(chunks).toString('utf8'));
    });
  });
}

function object(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }
function exactKeys(value, required, optional = []) {
  return object(value) && required.every((key) => Object.hasOwn(value, key))
    && Object.keys(value).every((key) => required.includes(key) || optional.includes(key));
}
function text(value) { return typeof value === 'string'; }
function integer(value, minimum, maximum) { return Number.isSafeInteger(value) && value >= minimum && value <= maximum; }
function scalar(value) { return value === null || text(value) || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value)); }
function columnName(column) {
  let name = '';
  while (column > 0) { column -= 1; name = String.fromCharCode(65 + column % 26) + name; column = Math.floor(column / 26); }
  return name;
}

export function validateParserResult(result, { sha256, byteLength }) {
  let valid = exactKeys(result, ['schemaVersion', 'parser', 'input', 'sheets']) && result.schemaVersion === 1
    && exactKeys(result.parser, ['name', 'version']) && result.parser.name === 'sheetjs' && result.parser.version === '0.20.3'
    && exactKeys(result.input, ['sha256', 'byteLength']) && result.input.sha256 === sha256 && result.input.byteLength === byteLength
    && Array.isArray(result.sheets) && result.sheets.length <= 100;
  if (valid) valid = result.sheets.every((sheet, index) => exactKeys(sheet, ['sheetIndex', 'name', 'declaredRange', 'hidden', 'merges', 'cells'])
    && sheet.sheetIndex === index && text(sheet.name) && (sheet.declaredRange === null || text(sheet.declaredRange))
    && [0, 1, 2].includes(sheet.hidden) && Array.isArray(sheet.merges) && sheet.merges.every(text)
    && Array.isArray(sheet.cells) && sheet.cells.every((cell) => exactKeys(cell, ['sheet', 'sheetIndex', 'row', 'column', 'address', 'type', 'value'], ['formula', 'formatted', 'numberFormat'])
      && cell.sheet === sheet.name && cell.sheetIndex === index && integer(cell.row, 1, 1048576) && integer(cell.column, 1, 16384)
      && cell.address === `${columnName(cell.column)}${cell.row}` && ['b', 'n', 'e', 's', 'd', 'z'].includes(cell.type)
      && scalar(cell.value) && (cell.formula === undefined || text(cell.formula)) && (cell.formatted === undefined || text(cell.formatted))
      && (cell.numberFormat === undefined || text(cell.numberFormat))));
  if (!valid) throw failure('PARSER_INVALID_RESULT');
  return result;
}

export function validateHtmlManifest(manifest) {
  const fixed = (actual, expected) => exactKeys(actual, Object.keys(expected))
    && Object.entries(expected).every(([key, value]) => actual[key] === value);
  if (!exactKeys(manifest, ['schemaVersion', 'format', 'parserName', 'parserVersion', 'outputContractVersion', 'validatorVersion',
    'options', 'limits', 'imageId', 'baseDigest', 'buildInputs', 'buildInputsSha256'])
    || manifest.schemaVersion !== 1 || manifest.format !== 'html' || manifest.parserName !== 'cheerio'
    || manifest.parserVersion !== HTML_VERSION || manifest.outputContractVersion !== HTML_CONTRACT_VERSION
    || manifest.validatorVersion !== HTML_VALIDATOR_VERSION || !fixed(manifest.options, HTML_OPTIONS) || !fixed(manifest.limits, HTML_LIMITS)
    || !IMAGE_ID.test(manifest.imageId) || !/^node@sha256:[a-f0-9]{64}$/.test(manifest.baseDigest)
    || !Array.isArray(manifest.buildInputs) || manifest.buildInputs.length < 5
    || manifest.buildInputs.some((entry, i) => !exactKeys(entry, ['path', 'sha256']) || typeof entry.path !== 'string'
      || !/^[a-zA-Z0-9@_.+/-]+$/.test(entry.path) || entry.path.startsWith('/') || entry.path.split('/').some((part) => ['', '.', '..'].includes(part))
      || !/^[a-f0-9]{64}$/.test(entry.sha256) || (i > 0 && manifest.buildInputs[i - 1].path >= entry.path))
    || !['Dockerfile', 'package.json', 'html.js', 'htmlSchema.js', 'htmlWorker.mjs', 'node_modules/cheerio/package.json']
      .every((path) => manifest.buildInputs.some((entry) => entry.path === path))
    || createHash('sha256').update(JSON.stringify(manifest.buildInputs)).digest('hex') !== manifest.buildInputsSha256) throw failure('PARSER_IMAGE_NOT_BUILT');
  return manifest;
}

async function readImage(remaining, format) {
  let manifest;
  try { manifest = JSON.parse(await readFile(format === 'html' ? HTML_PARSER_MANIFEST : PARSER_MANIFEST, 'utf8')); }
  catch { throw failure('PARSER_IMAGE_NOT_BUILT'); }
  if (format === 'html') validateHtmlManifest(manifest);
  else if (!IMAGE_ID.test(manifest.imageId) || manifest.parserVersion !== '0.20.3') throw failure('PARSER_IMAGE_NOT_BUILT');
  if (format === 'pdf' && (manifest.pdfParserVersion !== PDF_VERSION || !/^[a-f0-9]{64}$/.test(manifest.buildInputsSha256))) throw failure('PARSER_IMAGE_NOT_BUILT');
  const inspected = JSON.parse(await parserDockerCommand(['image', 'inspect', manifest.imageId], { timeoutMs: remaining() }));
  if (inspected.length !== 1 || inspected[0].Id !== manifest.imageId) throw failure('PARSER_IMAGE_NOT_BUILT');
  return manifest.imageId;
}

export async function removeParserContainer(name) {
  if (!CONTAINER_NAME.test(name)) throw failure('PARSER_INVALID_CONFIGURATION');
  // Exact random name; no filters, volume removal or unrelated container IDs.
  await parserDockerCommand(['rm', '--force', name], { timeoutMs: 10_000, outputBytes: 64 * 1024 });
}

function isChild(parent, target) {
  const child = relative(parent, target);
  return child !== '' && child !== '..' && !child.startsWith(`..${sep}`) && !isAbsolute(child);
}

export async function assertParserDirectory(directory) {
  const [workspace, state, target] = await Promise.all([realpath(WORKSPACE), realpath(PARSER_STATE), realpath(directory)]);
  if (!isChild(workspace, state) || !isChild(state, target)) throw failure('PARSER_INVALID_CONFIGURATION');
}

export async function removeParserDirectory(directory) {
  await assertParserDirectory(directory);
  await rm(directory, { recursive: true, force: true });
}

export async function extractWorkbookIsolated({ bytes } = {}) {
  return extractIsolated(bytes, 'xlsx');
}

export async function extractPdfIsolated({ bytes } = {}) {
  return extractIsolated(bytes, 'pdf');
}

export async function extractHtmlIsolated({ bytes } = {}) {
  return extractIsolated(bytes, 'html');
}

async function extractIsolated(bytes, format) {
  if (!Buffer.isBuffer(bytes) || bytes.length === 0 || bytes.length > PARSER_LIMITS.inputBytes) throw failure('PARSER_INPUT_LIMIT');
  const snapshot = Buffer.from(bytes);
  const expected = { sha256: createHash('sha256').update(snapshot).digest('hex'), byteLength: snapshot.length };
  const name = `we-catalogo-parser-${randomUUID()}`;
  const deadline = Date.now() + PARSER_LIMITS.timeoutMs;
  const remaining = () => { const ms = deadline - Date.now(); if (ms < 1) throw failure('PARSER_TIMEOUT'); return ms; };
  let directory;
  let containerMayExist = false;
  let primaryError;
  let result;
  try {
    const image = await readImage(remaining, format);
    await mkdir(PARSER_STATE, { recursive: true, mode: 0o700 });
    directory = await mkdtemp(join(PARSER_STATE, 'input-'));
    await assertParserDirectory(directory);
    const input = resolve(directory, `document.${format}`);
    await writeFile(input, snapshot, { mode: 0o444, flag: 'wx' });
    containerMayExist = true;
    await parserDockerCommand(parserContainerArguments({ name, input, image, format }), { timeoutMs: remaining() });
    const stdout = await parserDockerCommand(['start', '--attach', name], { timeoutMs: remaining() });
    remaining();
    let parsed;
    try { parsed = JSON.parse(stdout); } catch { throw failure('PARSER_INVALID_RESULT'); }
    if (format === 'html') {
      let textLength;
      try { textLength = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(snapshot).length; }
      catch { throw failure('PARSER_INVALID_RESULT'); }
      result = validateHtmlResult(parsed, { ...expected, textLength });
    } else result = format === 'pdf' ? validatePdfResult(parsed, expected) : validateParserResult(parsed, expected);
    remaining();
  } catch (error) { primaryError = error; }
  finally {
    if (containerMayExist) {
      try { await removeParserContainer(name); }
      catch { primaryError = failure('PARSER_CLEANUP_FAILED'); }
    }
    if (directory) {
      try {
        await assertParserDirectory(directory);
        await chmod(join(directory, `document.${format}`), 0o600).catch(() => {});
        await removeParserDirectory(directory);
      }
      catch { primaryError = failure('PARSER_CLEANUP_FAILED'); }
    }
  }
  if (primaryError) throw primaryError;
  return result;
}
