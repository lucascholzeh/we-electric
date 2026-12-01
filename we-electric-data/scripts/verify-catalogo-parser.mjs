import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { chmod, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { extractWorkbookIsolated, PARSER_LIMITS, PARSER_MANIFEST, PARSER_STATE, parserContainerArguments,
  parserDockerCommand, removeParserContainer, removeParserDirectory, assertParserDirectory } from '../src/catalogo/extraction/isolatedRunner.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const evidenceDirectory = fileURLToPath(new URL('../../.catalogo-local/evidence/', import.meta.url));
const digest = (value) => createHash('sha256').update(value).digest('hex');

const diagnosticWorker = `import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
const mode=fs.readFileSync('/input/document.xlsx','utf8');
if(mode==='timeout'){setInterval(()=>{},1000);}
else if(mode==='oversize'){for(let i=0;i<18;i++)process.stdout.write('x'.repeat(1024*1024));}
else {
 const refused=(path)=>{try{fs.appendFileSync(path,'blocked');return false;}catch(e){return ['EROFS','EACCES','EPERM'].includes(e.code);}};
 const noNetwork=await new Promise(resolve=>{const socket=net.connect({host:'1.1.1.1',port:53});socket.setTimeout(1000);socket.once('connect',()=>{socket.destroy();resolve(false);});socket.once('error',()=>resolve(true));socket.once('timeout',()=>{socket.destroy();resolve(false);});});
 const status=fs.readFileSync('/proc/self/status','utf8');
 process.stdout.write(JSON.stringify({uid:process.getuid(),rootReadOnly:refused('/blocked-write'),inputReadOnly:refused('/input/document.xlsx'),
  noNetwork,interfaces:Object.keys(os.networkInterfaces()),zeroCapabilities:/CapEff:\\s+0+\\n/.test(status),noNewPrivileges:/NoNewPrivs:\\s+1/.test(status),
  noSecretEnv:!Object.keys(process.env).some(key=>/SECRET|DATABASE|SUPABASE|FIRECRAWL|OPENAI|DOCKER/.test(key)),
  noWorkspace:!fs.existsSync('/workspace')&&!fs.existsSync('/app/src')&&!fs.existsSync('/app/.env'),
  noDockerSocket:!fs.existsSync('/var/run/docker.sock'),appFiles:fs.readdirSync('/app').sort()}));
}
`;

async function diagnosticImage(mainImage) {
  const context = await mkdtemp(join(PARSER_STATE, 'probe-build-'));
  try {
    await writeFile(join(context, 'worker.mjs'), diagnosticWorker);
    await writeFile(join(context, 'Dockerfile'), `FROM ${mainImage}\nCOPY --chown=65534:65534 worker.mjs /app/worker.mjs\n`);
    await parserDockerCommand(['build', '--network', 'none', '--pull=false', '--tag', 'we-electric-catalogo-parser:diagnostic', context]);
    const [image] = JSON.parse(await parserDockerCommand(['image', 'inspect', 'we-electric-catalogo-parser:diagnostic']));
    assert.match(image.Id, /^sha256:[a-f0-9]{64}$/);
    return image.Id;
  } finally { await removeParserDirectory(context); }
}

async function probe(image, mode) {
  const directory = await mkdtemp(join(PARSER_STATE, 'probe-input-'));
  const input = join(directory, 'document.xlsx');
  const name = `we-catalogo-parser-${randomUUID()}`;
  let created = false;
  try {
    await writeFile(input, mode, { mode: 0o444 });
    created = true;
    await parserDockerCommand(parserContainerArguments({ name, input, image }));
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
    assert.equal(inspection.Mounts.length, 1);
    assert.equal(inspection.Mounts[0].Destination, '/input/document.xlsx');
    assert.equal(inspection.Mounts[0].RW, false);
    if (mode === 'timeout') {
      await assert.rejects(parserDockerCommand(['start', '--attach', name], { timeoutMs: 2000 }), { code: 'PARSER_TIMEOUT' });
      const state = (await parserDockerCommand(['inspect', '--format', '{{.State.Running}}', name])).trim();
      assert.equal(state, 'true');
      return { mode, rejected: 'PARSER_TIMEOUT', testDeadlineMs: 2000, productionDeadlineMs: PARSER_LIMITS.timeoutMs, containerWasRunning: true };
    }
    if (mode === 'oversize') {
      await assert.rejects(parserDockerCommand(['start', '--attach', name]), { code: 'PARSER_OUTPUT_LIMIT' });
      return { mode, rejected: 'PARSER_OUTPUT_LIMIT', limitBytes: PARSER_LIMITS.outputBytes };
    }
    const report = JSON.parse(await parserDockerCommand(['start', '--attach', name]));
    assert.equal(report.uid, 65534);
    for (const key of ['rootReadOnly', 'inputReadOnly', 'noNetwork', 'zeroCapabilities', 'noNewPrivileges', 'noSecretEnv', 'noWorkspace', 'noDockerSocket']) assert.equal(report[key], true, key);
    assert.deepEqual(report.interfaces, ['lo']);
    assert.deepEqual(report.appFiles, ['node_modules', 'package.json', 'pdf.js', 'pdfSchema.js', 'pdfWorker.mjs', 'workbook.js', 'worker.mjs']);
    return { mode, ...report, inspection: { memory: inspection.HostConfig.Memory, nanoCpus: inspection.HostConfig.NanoCpus,
      mountCount: inspection.Mounts.length, readonlyMount: !inspection.Mounts[0].RW, network: inspection.HostConfig.NetworkMode } };
  } finally {
    if (created) await removeParserContainer(name);
    await assertParserDirectory(directory);
    await chmod(input, 0o600).catch(() => {});
    await removeParserDirectory(directory);
    const remaining = (await parserDockerCommand(['ps', '-aq', '--filter', `name=^/${name}$`])).trim();
    assert.equal(remaining, '', 'probe container must be removed after every outcome');
  }
}

export async function verifyParserControls() {
  await mkdir(PARSER_STATE, { recursive: true, mode: 0o700 });
  const manifest = JSON.parse(await readFile(PARSER_MANIFEST, 'utf8'));
  const image = await diagnosticImage(manifest.imageId);
  const previous = process.env.CATALOGO_SECRET_SENTINEL;
  process.env.CATALOGO_SECRET_SENTINEL = `sentinel-${randomUUID()}`;
  try {
    const probes = [];
    for (const mode of ['controls', 'timeout', 'oversize']) probes.push(await probe(image, mode));
    return { mainImage: manifest.imageId, diagnosticImage: image, limits: PARSER_LIMITS, probes };
  } finally {
    if (previous === undefined) delete process.env.CATALOGO_SECRET_SENTINEL;
    else process.env.CATALOGO_SECRET_SENTINEL = previous;
  }
}

async function workbookEvidence() {
  const records = [];
  let deterministic;
  for (const name of ['Tabela_PBEV_2023_convertida.xlsx', 'Tabela_PBEV_2024_convertida.xlsx', 'Tabela_PBEV_2025_convertida.xlsx', 'Tabela_PBEV_2026_convertida.xlsx']) {
    const bytes = await readFile(join(root, 'inmetro', name));
    const started = Date.now();
    const result = await extractWorkbookIsolated({ bytes });
    assert.equal(result.input.sha256, digest(bytes));
    assert(result.sheets.length > 0);
    const outputSha256 = digest(JSON.stringify(result));
    if (!deterministic) {
      const mutable = Buffer.from(bytes);
      const pending = extractWorkbookIsolated({ bytes: mutable });
      mutable.fill(0);
      const second = await pending;
      assert.equal(digest(JSON.stringify(second)), outputSha256);
      deterministic = { inputSha256: result.input.sha256, outputSha256, repeated: true, callerMutationIgnored: true };
    }
    records.push({ file: name, artifactKind: 'derived_workbook', provenanceStatus: 'incomplete',
      input: result.input, outputSha256, elapsedMs: Date.now() - started,
      sheets: result.sheets.map((sheet) => ({ name: sheet.name, sheetIndex: sheet.sheetIndex, declaredRange: sheet.declaredRange,
        cellCount: sheet.cells.length, firstCells: sheet.cells.slice(0, 12) })) });
    process.stdout.write(`Parser isolado: ${name} verificado.\n`);
  }
  const evidence = { schemaVersion: 1, parser: { name: 'sheetjs', version: '0.20.3' },
    provenanceNote: 'Arquivos locais convertidos; parentes e anos de conteudo nao inferidos do nome.', deterministic, records };
  await writeFile(join(evidenceDirectory, 'etapa4-workbooks.json'), `${JSON.stringify(evidence, null, 2)}\n`);
  return { workbooks: records.length, deterministic: true };
}

export async function verifyParser() {
  await mkdir(PARSER_STATE, { recursive: true, mode: 0o700 });
  await mkdir(evidenceDirectory, { recursive: true, mode: 0o700 });
  const manifest = JSON.parse(await readFile(PARSER_MANIFEST, 'utf8'));
  const image = await diagnosticImage(manifest.imageId);
  const sentinel = `sentinel-${randomUUID()}`;
  const previous = process.env.CATALOGO_SECRET_SENTINEL;
  process.env.CATALOGO_SECRET_SENTINEL = sentinel;
  try {
    const probes = [];
    for (const mode of ['controls', 'timeout', 'oversize']) probes.push(await probe(image, mode));
    await assert.rejects(extractWorkbookIsolated({ bytes: Buffer.alloc(PARSER_LIMITS.inputBytes + 1) }), { code: 'PARSER_INPUT_LIMIT' });
    await assert.rejects(extractWorkbookIsolated({ bytes: Buffer.from('invalid workbook') }), { code: 'WORKBOOK_FORMAT' });
    const workbooks = await workbookEvidence();
    const evidence = { schemaVersion: 1, mainImage: manifest.imageId, diagnosticImage: image, limits: PARSER_LIMITS, probes,
      oversizedInputRejected: true, invalidWorkbookRejected: true, ...workbooks };
    await writeFile(join(evidenceDirectory, 'etapa4-isolamento.json'), `${JSON.stringify(evidence, null, 2)}\n`);
    return evidence;
  } finally {
    if (previous === undefined) delete process.env.CATALOGO_SECRET_SENTINEL;
    else process.env.CATALOGO_SECRET_SENTINEL = previous;
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try { const evidence = await verifyParser(); process.stdout.write(`Isolamento verificado: ${evidence.probes.length} probes, ${evidence.workbooks} XLSX.\n`); }
  catch (error) { process.stderr.write(`${error.code ?? 'PARSER_VERIFICATION_FAILED'}\n`); process.exitCode = 1; }
}
