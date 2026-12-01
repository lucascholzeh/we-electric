import { EventEmitter } from 'node:events';
import { resolve } from 'node:path';
import { PassThrough } from 'node:stream';
import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('node:child_process', () => ({ spawn: vi.fn() }));
import { spawn } from 'node:child_process';
import { extractHtmlIsolated, extractPdfIsolated, extractWorkbookIsolated, parserContainerArguments, parserDockerCommand, parserDockerEnvironment, PARSER_LIMITS, validateParserResult, validateHtmlManifest } from './isolatedRunner.js';
import { HTML_VERSION, HTML_CONTRACT_VERSION, HTML_VALIDATOR_VERSION, HTML_OPTIONS, HTML_LIMITS } from './htmlSchema.js';
import { createHash } from 'node:crypto';

const image = `sha256:${'a'.repeat(64)}`;
const name = 'we-catalogo-parser-01234567-0123-4567-8901-012345678901';
const expected = { sha256: 'c'.repeat(64), byteLength: 42 };
function output() { return { schemaVersion: 1, parser: { name: 'sheetjs', version: '0.20.3' }, input: expected,
  sheets: [{ sheetIndex: 0, name: 'Raw', declaredRange: 'AA8', hidden: 0, merges: [],
    cells: [{ sheet: 'Raw', sheetIndex: 0, row: 8, column: 27, address: 'AA8', type: 'n', value: 0 }] }] }; }
function child() {
  const process = new EventEmitter();
  process.stdout = new PassThrough(); process.stderr = new PassThrough();
  process.kill = vi.fn(() => { queueMicrotask(() => process.emit('close', null)); });
  spawn.mockReturnValue(process);
  return process;
}
beforeEach(() => { vi.clearAllMocks(); });

describe('isolated parser boundary', () => {
  it('accepts only a bounded nonempty Buffer', async () => {
    for (const bytes of [undefined, 'xlsx', Buffer.alloc(0), Buffer.alloc(PARSER_LIMITS.inputBytes + 1)]) {
      await expect(extractWorkbookIsolated({ bytes })).rejects.toMatchObject({ code: 'PARSER_INPUT_LIMIT' });
      await expect(extractPdfIsolated({ bytes })).rejects.toMatchObject({ code: 'PARSER_INPUT_LIMIT' });
      await expect(extractHtmlIsolated({ bytes })).rejects.toMatchObject({ code: 'PARSER_INPUT_LIMIT' });
    }
    expect(spawn).not.toHaveBeenCalled();
  });
  it('selects only the fixed HTML worker, flags, mount and strict manifest profile', () => {
    const args = parserContainerArguments({ name, input: resolve('document.html'), image, format: 'html' });
    expect(args[args.indexOf('--mount') + 1]).toBe(`type=bind,source=${resolve('document.html')},target=/input/document.html,readonly`);
    expect(args.slice(-4)).toEqual([image, '--max-old-space-size=384', '--disallow-code-generation-from-strings', '/app/htmlWorker.mjs']);
    const buildInputs = ['Dockerfile', 'package.json', 'html.js', 'htmlSchema.js', 'htmlWorker.mjs', 'node_modules/cheerio/package.json']
      .sort().map((path) => ({ path, sha256: 'a'.repeat(64) }));
    const manifest = { schemaVersion: 1, format: 'html', parserName: 'cheerio', parserVersion: HTML_VERSION,
      outputContractVersion: HTML_CONTRACT_VERSION, validatorVersion: HTML_VALIDATOR_VERSION,
      options: { ...HTML_OPTIONS }, limits: { ...HTML_LIMITS }, imageId: image, baseDigest: `node@sha256:${'b'.repeat(64)}`,
      buildInputs, buildInputsSha256: createHash('sha256').update(JSON.stringify(buildInputs)).digest('hex') };
    expect(validateHtmlManifest(manifest)).toBe(manifest);
    for (const mutate of [(r) => { r.format = 'pdf'; }, (r) => { r.parserVersion = 'other'; },
      (r) => { r.outputContractVersion++; }, (r) => { r.validatorVersion++; }, (r) => { r.options.scriptingEnabled = true; },
      (r) => { r.limits.depth++; }, (r) => { r.extra = true; }, (r) => { r.buildInputsSha256 = 'a'.repeat(64); },
      (r) => { r.buildInputs[0].path = '../secret'; }, (r) => { r.buildInputs.reverse(); }, (r) => { r.imageId = 'node:24'; }]) {
      const altered = structuredClone(manifest); mutate(altered);
      expect(() => validateHtmlManifest(altered)).toThrow('PARSER_IMAGE_NOT_BUILT');
    }
  });
  it('selects only the fixed PDF worker/mount and forbids string code generation', () => {
    const args = parserContainerArguments({ name, input: resolve('document.pdf'), image, format: 'pdf' });
    expect(args[args.indexOf('--mount') + 1]).toBe(`type=bind,source=${resolve('document.pdf')},target=/input/document.pdf,readonly`);
    expect(args.slice(-4)).toEqual([image, '--max-old-space-size=384', '--disallow-code-generation-from-strings', '/app/pdfWorker.mjs']);
    expect(() => parserContainerArguments({ name, input: resolve('file'), image, format: '../../other' })).toThrow('PARSER_INVALID_CONFIGURATION');
  });
  it('does not pass credentials, remote Docker, proxies or Node hooks to Docker', () => {
    const env = parserDockerEnvironment({ PATH: 'local', SYSTEMROOT: 'system', DOCKER_HOST: 'tcp://remote',
      DOCKER_CONTEXT: 'production', DOCKER_CONFIG: 'secret', DATABASE_URL: 'private', CUSTOM_SECRET: 'private',
      HTTP_PROXY: 'private', NODE_OPTIONS: '--import malicious.js' });
    expect(Object.keys(env).sort()).toEqual(['DOCKER_HOST', 'PATH', 'SYSTEMROOT']);
    expect(env.DOCKER_HOST).toMatch(/^(npipe:|unix:)/);
  });
  it('uses immutable image, exactly one readonly mount and all fixed restrictions', () => {
    const args = parserContainerArguments({ name, input: resolve('document.xlsx'), image });
    for (const pair of [['--network', 'none'], ['--user', '65534:65534'], ['--cap-drop', 'ALL'],
      ['--security-opt', 'no-new-privileges:true'], ['--memory', '512m'], ['--memory-swap', '512m'],
      ['--cpus', '1'], ['--pull', 'never'], ['--pids-limit', '64']]) {
      expect(args[args.indexOf(pair[0]) + 1]).toBe(pair[1]);
    }
    expect(args).toContain('--read-only'); expect(args.filter((arg) => arg === '--mount')).toHaveLength(1);
    expect(args).not.toContain('--env'); expect(args.slice(-3)).toEqual([image, '--max-old-space-size=384', '/app/worker.mjs']);
  });
  it('rejects mount delimiters, relative input and mutable images', () => {
    for (const overrides of [{ input: resolve('a,b') }, { input: 'relative.xlsx' }, { image: 'node:24' }, { name: 'other' }]) {
      expect(() => parserContainerArguments({ name, input: resolve('file'), image, ...overrides })).toThrow('PARSER_INVALID_CONFIGURATION');
    }
  });
  it('validates the exact document and complete cell coordinates before returning', () => {
    expect(validateParserResult(output(), expected)).toEqual(output());
    for (const mutate of [(r) => { r.input = { ...expected, sha256: 'other' }; },
      (r) => { r.sheets[0].cells[0].address = 'A8'; }, (r) => { r.sheets[0].cells[0].value = {}; },
      (r) => { r.parser.version = '0.18.5'; }, (r) => { r.sheets[0].cells[0].sheetIndex = 7; },
      (r) => { r.extra = 'untrusted'; }]) {
      const result = output(); mutate(result); expect(() => validateParserResult(result, expected)).toThrow('PARSER_INVALID_RESULT');
    }
  });
  it('bounds output before retaining it and kills the CLI', async () => {
    const process = child(); const result = parserDockerCommand(['start', '--attach', name], { outputBytes: 10 });
    process.stdout.write(Buffer.alloc(11));
    await expect(result).rejects.toMatchObject({ code: 'PARSER_OUTPUT_LIMIT' }); expect(process.kill).toHaveBeenCalledWith('SIGKILL');
  });
  it('enforces a deadline even if the child never exits', async () => {
    const process = child(); const result = parserDockerCommand(['start', '--attach', name], { timeoutMs: 10 });
    await expect(result).rejects.toMatchObject({ code: 'PARSER_TIMEOUT' }); expect(process.kill).toHaveBeenCalled();
  });
  it('does not disclose subprocess stderr on parser failure', async () => {
    const process = child(); const result = parserDockerCommand(['start', '--attach', name]);
    process.stderr.write('secret=123'); process.emit('close', 1);
    await expect(result).rejects.toMatchObject({ message: 'PARSER_PROCESS_FAILED' });
  });
  it('preserves only the fixed worker diagnostic code', async () => {
    const process = child(); const result = parserDockerCommand(['start', '--attach', name]);
    process.stderr.write('{"code":"WORKBOOK_LIMIT"}'); process.emit('close', 1);
    await expect(result).rejects.toMatchObject({ code: 'WORKBOOK_LIMIT' });
  });
  it.each(['HTML_ENCODING', 'HTML_LIMIT', 'HTML_INVALID'])('preserves the closed HTML diagnostic %s', async (code) => {
    const process = child(); const result = parserDockerCommand(['start', '--attach', name]);
    process.stderr.write(JSON.stringify({ code })); process.emit('close', 1);
    await expect(result).rejects.toMatchObject({ code });
  });
});
