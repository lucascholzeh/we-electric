import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { chmod, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { extractHtmlIsolated, HTML_PARSER_MANIFEST, PARSER_MANIFEST, PARSER_STATE, PARSER_LIMITS, parserContainerArguments,
  parserDockerCommand, removeParserContainer, removeParserDirectory, validateHtmlManifest } from '../src/catalogo/extraction/isolatedRunner.js';
import { HTML_VERSION, HTML_OPTIONS, HTML_LIMITS, validateHtmlResult } from '../src/catalogo/extraction/htmlSchema.js';
import { loadApprovedExtractor } from '../src/catalogo/extraction/persist.js';

const workspace = fileURLToPath(new URL('../../', import.meta.url));
const review = join(workspace, '.catalogo-local/html-review');
const originalSha = 'c97a7e4bc311ce983b28c4b16992c5a404d81c4874320ac52313f713e6a16187';
const hash = (value) => createHash('sha256').update(value).digest('hex');
const synthetic = '\ufeff<!doctype html><html><head><meta charset=utf-8><base href="https://ignored.invalid"><script>process.stdout.write("EXECUTED");fetch("https://unreachable.invalid")</script></head><body><!--position--><p id=same id=dropped title="a &amp; b">  A &amp; \u{1f600}\n </p><p id=same>two</p><a href="../relative?x=1&amp;y=2">link</a><area href="javascript:alert(1)"><a href="data:text/html,inert">data</a><iframe src="https://unreachable.invalid" onload="throw 1"></iframe><template><b>template text</b></template><svg viewBox="0 0 1 1"><a href=plain xlink:href=namespaced>x</a><linearGradient gradientUnits=userSpaceOnUse></linearGradient></svg><table></table><table><thead><tr><th colspan=2>A<tr><th>B<th>C</thead><tbody><tr><td rowspan=2>one<table><tr><td>inner</table><td>two</table></body></html>';

const diagnosticWorker = `import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
const mode=fs.readFileSync('/input/document.html','utf8');
if(mode==='timeout'){setInterval(()=>{},1000);}
else if(mode==='oversize'){for(let i=0;i<18;i++)process.stdout.write('x'.repeat(1024*1024));}
else {
 const refused=(path)=>{try{fs.appendFileSync(path,'blocked');return false;}catch(e){return ['EROFS','EACCES','EPERM'].includes(e.code);}};
 const noNetwork=await new Promise(resolve=>{const socket=net.connect({host:'1.1.1.1',port:53});socket.setTimeout(1000);socket.once('connect',()=>{socket.destroy();resolve(false);});socket.once('error',()=>resolve(true));socket.once('timeout',()=>{socket.destroy();resolve(false);});});
 const status=fs.readFileSync('/proc/self/status','utf8');
 let evalBlocked=false;try{eval('1')}catch(e){evalBlocked=e instanceof EvalError;}
 process.stdout.write(JSON.stringify({uid:process.getuid(),rootReadOnly:refused('/blocked-write'),inputReadOnly:refused('/input/document.html'),
  noNetwork,interfaces:Object.keys(os.networkInterfaces()),zeroCapabilities:/CapEff:\\s+0+\\n/.test(status),noNewPrivileges:/NoNewPrivs:\\s+1/.test(status),evalBlocked,
  noSecretEnv:!Object.keys(process.env).some(key=>/SECRET|DATABASE|SUPABASE|FIRECRAWL|OPENAI|DOCKER/.test(key)),
  noWorkspace:!fs.existsSync('/workspace')&&!fs.existsSync('/app/src')&&!fs.existsSync('/app/.env'),
  noDockerSocket:!fs.existsSync('/var/run/docker.sock'),appFiles:fs.readdirSync('/app').sort()}));
}
`;

async function diagnosticImage(mainImage) {
  const context = await mkdtemp(join(PARSER_STATE, 'html-probe-build-'));
  try {
    await writeFile(join(context, 'htmlWorker.mjs'), diagnosticWorker);
    await writeFile(join(context, 'Dockerfile'), `FROM ${mainImage}\nCOPY --chown=65534:65534 htmlWorker.mjs /app/htmlWorker.mjs\n`);
    await parserDockerCommand(['build', '--network', 'none', '--pull=false', '--tag', 'we-electric-catalogo-html-parser:diagnostic', context]);
    const [image] = JSON.parse(await parserDockerCommand(['image', 'inspect', 'we-electric-catalogo-html-parser:diagnostic']));
    assert.match(image.Id, /^sha256:[a-f0-9]{64}$/);
    return image.Id;
  } finally { await removeParserDirectory(context); }
}

async function probe(image, mode) {
  const directory = await mkdtemp(join(PARSER_STATE, 'html-probe-input-'));
  const input = join(directory, 'document.html');
  const name = `we-catalogo-parser-${randomUUID()}`;
  let created = false;
  try {
    await writeFile(input, mode, { mode: 0o444 });
    created = true;
    await parserDockerCommand(parserContainerArguments({ name, input, image, format: 'html' }));
    const [inspection] = JSON.parse(await parserDockerCommand(['inspect', name]));
    assert.equal(inspection.HostConfig.NetworkMode, 'none');
    assert.equal(inspection.HostConfig.ReadonlyRootfs, true);
    assert.equal(inspection.HostConfig.Memory, 512 * 1024 * 1024);
    assert.equal(inspection.HostConfig.MemorySwap, 512 * 1024 * 1024);
    assert.equal(inspection.HostConfig.NanoCpus, 1_000_000_000);
    assert.equal(inspection.HostConfig.PidsLimit, 64);
    assert.deepEqual(inspection.HostConfig.CapDrop, ['ALL']);
    assert(inspection.HostConfig.SecurityOpt.includes('no-new-privileges:true'));
    assert.equal(inspection.Config.User, '65534:65534');
    assert.equal(inspection.HostConfig.LogConfig.Type, 'none');
    assert(inspection.HostConfig.Ulimits.some((limit) => limit.Name === 'core' && limit.Soft === 0 && limit.Hard === 0));
    assert.equal(inspection.Mounts.length, 1);
    assert.equal(inspection.Mounts[0].Destination, '/input/document.html');
    assert.equal(inspection.Mounts[0].RW, false);
    if (mode === 'timeout') {
      await assert.rejects(parserDockerCommand(['start', '--attach', name], { timeoutMs: 2000 }), { code: 'PARSER_TIMEOUT' });
      return { mode, rejected: 'PARSER_TIMEOUT', testDeadlineMs: 2000, productionDeadlineMs: PARSER_LIMITS.timeoutMs };
    }
    if (mode === 'oversize') {
      await assert.rejects(parserDockerCommand(['start', '--attach', name]), { code: 'PARSER_OUTPUT_LIMIT' });
      return { mode, rejected: 'PARSER_OUTPUT_LIMIT', limitBytes: PARSER_LIMITS.outputBytes };
    }
    const report = JSON.parse(await parserDockerCommand(['start', '--attach', name]));
    assert.equal(report.uid, 65534);
    for (const key of ['rootReadOnly', 'inputReadOnly', 'noNetwork', 'zeroCapabilities', 'noNewPrivileges', 'noSecretEnv', 'noWorkspace', 'noDockerSocket', 'evalBlocked']) assert.equal(report[key], true, key);
    assert.deepEqual(report.interfaces, ['lo']);
    assert.deepEqual(report.appFiles, ['html.js', 'htmlSchema.js', 'htmlWorker.mjs', 'node_modules', 'package.json']);
    return { mode, ...report, inspection: { memory: inspection.HostConfig.Memory, memorySwap: inspection.HostConfig.MemorySwap,
      nanoCpus: inspection.HostConfig.NanoCpus, pids: inspection.HostConfig.PidsLimit, mountCount: inspection.Mounts.length,
      readonlyMount: !inspection.Mounts[0].RW, network: inspection.HostConfig.NetworkMode, logDriver: inspection.HostConfig.LogConfig.Type } };
  } finally {
    if (created) await removeParserContainer(name);
    await chmod(input, 0o600).catch(() => {});
    await removeParserDirectory(directory);
    assert.equal((await parserDockerCommand(['ps', '-aq', '--filter', `name=^/${name}$`])).trim(), '');
  }
}

async function extractionEvidence() {
  const bytes = Buffer.from(synthetic);
  const mutable = Buffer.from(bytes);
  const pending = extractHtmlIsolated({ bytes: mutable });
  mutable.fill(0);
  const result = await pending;
  assert.deepEqual(await extractHtmlIsolated({ bytes }), result);
  assert.equal(result.document.textLength, synthetic.length);
  assert(result.nodes.some((node) => node.value === '  A & \u{1f600}\n '));
  assert(result.nodes.some((node) => node.value?.includes('process.stdout.write("EXECUTED")')));
  assert.deepEqual(result.links.map((link) => link.href), ['../relative?x=1&y=2', 'javascript:alert(1)', 'data:text/html,inert', 'plain']);
  const template = result.nodes.find((node) => node.tag === 'template');
  const bold = result.nodes.find((node) => node.tag === 'b');
  assert.equal(bold.parent, template.index); assert.deepEqual(bold.path, [...template.path, 0, 0]);
  const svg = result.nodes.find((node) => node.tag === 'svg');
  assert.equal(svg.attributes[0].name, 'viewBox');
  const svgLink = result.nodes.find((node) => node.namespace === 'http://www.w3.org/2000/svg' && node.tag === 'a');
  assert.equal(svgLink.attributes.length, 2);
  assert.deepEqual(result.tables.map((table) => table.rows.map((row) => row.cells.length)), [[], [1, 2, 2], [1]]);
  const slices = result.nodes.filter((node) => node.locator).map((node) => ({ index: node.index, locator: node.locator,
    source: synthetic.slice(node.locator.startOffset, node.locator.endOffset) }));
  assert(slices.every((entry) => entry.source.length > 0));
  // JSON escapes U+0001 as six bytes. Distributed text crosses the output
  // budget without first exhausting the fixed heap while constructing the DOM.
  const outputFixture = Buffer.from(`<p>${'\u0001'.repeat(6144)}</p>`.repeat(512));
  const minimumSerializedTextBytes = 6144 * 512 * 6;
  assert(minimumSerializedTextBytes > HTML_LIMITS.outputBytes);
  const diagnostics = [];
  for (const [name, input, code] of [['invalid-utf8', Buffer.from([0xc3, 0x28]), 'HTML_ENCODING'],
    ['conflicting-charset', Buffer.from('<meta charset=windows-1252>'), 'HTML_ENCODING'],
    ['empty', Buffer.from(' \n\t'), 'HTML_INVALID'],
    ['merged-attributes-without-locator', Buffer.from('<html><body>x<html merged=yes>'), 'HTML_INVALID'],
    ['depth', Buffer.from('<div>'.repeat(HTML_LIMITS.depth + 1)), 'HTML_LIMIT'],
    ['nodes', Buffer.from('<!--x-->'.repeat(HTML_LIMITS.visitedNodes)), 'HTML_LIMIT'],
    ['tables', Buffer.from('<table></table>'.repeat(HTML_LIMITS.tables + 1)), 'HTML_LIMIT'],
    ['output', outputFixture, 'OUTPUT_LIMIT'],
    ['input', Buffer.alloc(HTML_LIMITS.inputBytes + 1), 'PARSER_INPUT_LIMIT']]) {
    await assert.rejects(extractHtmlIsolated({ bytes: input }), { code }); diagnostics.push({ name, code });
  }
  await writeFile(join(review, 'synthetic.raw.json'), JSON.stringify(result), { mode: 0o600 });
  await writeFile(join(review, 'synthetic.locators.json'), JSON.stringify(slices, null, 2), { mode: 0o600 });
  return { inputSha256: hash(bytes), outputSha256: hash(JSON.stringify(result)), repeated: true,
    callerMutationIgnored: true, scriptTextPreservedWithoutExecution: true, diagnostics, locatorSamples: slices.length,
    outputFixture: { paragraphs: 512, textCodePoint: 'U+0001', charactersPerParagraph: 6144,
      inputByteLength: outputFixture.length, minimumSerializedTextBytes, limitBytes: HTML_LIMITS.outputBytes } };
}

async function originalEvidence(image) {
  const manifest = JSON.parse(await readFile(join(workspace, '.catalogo-local/originals/inmetro-manifest.json'), 'utf8'));
  const original = manifest.find((entry) => entry.sha256 === originalSha);
  assert(original); assert.equal(original.artifactId, '34646338-fb5c-47ba-819d-94c06f79b791');
  const bytes = await readFile(join(workspace, '.catalogo-local/originals', `${originalSha}.html`));
  assert.equal(hash(bytes), originalSha); assert.equal(bytes.length, 159054); assert.equal(bytes.length, original.byteLength);
  const first = await extractHtmlIsolated({ bytes });
  assert.deepEqual(await extractHtmlIsolated({ bytes }), first);
  validateHtmlResult(first, { sha256: originalSha, byteLength: bytes.length, textLength: new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes).length });
  assert(first.nodes.some((node) => node.type === 'text' && /inmetro/i.test(node.value)));
  assert(first.links.length > 0);
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  const samples = first.links.slice(0, 8).map((link) => {
    const node = first.nodes[link.node]; assert(node.locator); const attribute = node.attributes.find((entry) => entry.name === 'href' && entry.namespace === null);
    assert(text.slice(attribute.locator.startOffset, attribute.locator.endOffset).toLowerCase().startsWith('href'));
    return { ...link, path: node.path, locator: node.locator, attributeLocator: attribute.locator,
      source: text.slice(attribute.locator.startOffset, attribute.locator.endOffset) };
  });
  const raw = JSON.stringify(first);
  await writeFile(join(review, `${originalSha}.raw.json`), raw, { mode: 0o600 });
  const record = { originalArtifactId: original.artifactId, inputSha256: originalSha, inputByteLength: bytes.length,
    outputSha256: hash(raw), outputByteLength: Buffer.byteLength(raw), nodes: first.nodes.length, links: first.links.length,
    tables: first.tables.length, repeated: true, samples, imageId: image.imageId, buildInputsSha256: image.buildInputsSha256 };
  await writeFile(join(review, `${originalSha}.metadata.json`), JSON.stringify(record, null, 2), { mode: 0o600 });
  return record;
}

export async function verifyHtml() {
  await mkdir(review, { recursive: true, mode: 0o700 });
  const pdfBefore = await readFile(PARSER_MANIFEST);
  const descriptor = await loadApprovedExtractor();
  const image = validateHtmlManifest(JSON.parse(await readFile(HTML_PARSER_MANIFEST, 'utf8')));
  const beforeContainers = (await parserDockerCommand(['ps', '-aq', '--filter', 'name=^/we-catalogo-parser-'])).trim();
  const synthetic = await extractionEvidence();
  process.stdout.write('HTML sintetico: determinismo, localizadores e diagnosticos verificados.\n');
  const original = await originalEvidence(image);
  process.stdout.write(`HTML INMETRO: ${original.nodes} nos, ${original.links} links, ${original.tables} tabelas.\n`);
  const probeImage = await diagnosticImage(image.imageId);
  const previous = process.env.CATALOGO_SECRET_SENTINEL;
  process.env.CATALOGO_SECRET_SENTINEL = `sentinel-${randomUUID()}`;
  const probes = [];
  try { for (const mode of ['controls', 'timeout', 'oversize']) probes.push(await probe(probeImage, mode)); }
  finally { if (previous === undefined) delete process.env.CATALOGO_SECRET_SENTINEL; else process.env.CATALOGO_SECRET_SENTINEL = previous; }
  assert.equal((await parserDockerCommand(['ps', '-aq', '--filter', 'name=^/we-catalogo-parser-'])).trim(), beforeContainers);
  assert((await readFile(PARSER_MANIFEST)).equals(pdfBefore));
  assert.deepEqual(await loadApprovedExtractor(), descriptor);
  const evidence = { schemaVersion: 1, parser: { name: 'cheerio', version: HTML_VERSION }, options: HTML_OPTIONS, limits: HTML_LIMITS,
    imageId: image.imageId, buildInputsSha256: image.buildInputsSha256, synthetic, original,
    controls: { diagnosticImage: probeImage, probes, cleanupAfterSuccessTimeoutLimitError: true },
    pdfPreservation: { manifestSha256Before: hash(pdfBefore), manifestSha256After: hash(await readFile(PARSER_MANIFEST)),
      descriptorSha256Before: hash(JSON.stringify(descriptor)), descriptorSha256After: hash(JSON.stringify(await loadApprovedExtractor())),
      imageId: descriptor.imageId, buildInputsSha256: descriptor.buildInputsSha256, approvedLoadUnchanged: true,
      noPdfOrWorkbookReparse: true } };
  await writeFile(join(review, 'verification.json'), `${JSON.stringify(evidence, null, 2)}\n`, { mode: 0o600 });
  return evidence;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try { const evidence = await verifyHtml(); process.stdout.write(`HTML verificado: original ${evidence.original.inputSha256}, isolamento e preservacao PDF.\n`); }
  catch (error) { process.stderr.write(`${error.code ?? 'HTML_VERIFICATION_FAILED'}: ${error.message}\n`); process.exitCode = 1; }
}
