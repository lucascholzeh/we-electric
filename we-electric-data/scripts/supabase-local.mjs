import { spawn } from 'node:child_process';
import { writeFile, mkdir, copyFile, readdir, access } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { assertLocalUrl, LOCAL_DATABASE_URL } from '../src/localSafety.js';
import { openLocalDockerProxy } from './localDockerProxy.js';

const cwd = fileURLToPath(new URL('../../.catalogo-local/runtime/', import.meta.url));
const cli = fileURLToPath(new URL(`../node_modules/supabase/bin/supabase${process.platform === 'win32' ? '.exe' : ''}`, import.meta.url));
const network = 'we-electric-catalogo-loopback';
const project = 'we-electric-catalogo-local';
let activeDockerHost;

export function localChildEnvironment(source) {
  const environment = { ...source };
  for (const key of Object.keys(environment)) {
    if (/^(SUPABASE_|DOCKER_|DATABASE_URL$|PG[A-Z_]+$|FIRECRAWL_|OPENAI_API_KEY$)/i.test(key)) delete environment[key];
  }
  environment.DOCKER_HOST = process.platform === 'win32'
    ? 'npipe:////./pipe/dockerDesktopLinuxEngine' : 'unix:///var/run/docker.sock';
  return environment;
}

function run(command, args, { allowFailure = false } = {}) {
  return new Promise((resolve, reject) => {
    // Não herdar credenciais externas nem configurações de conexão de produção.
    const childEnv = localChildEnvironment(process.env);
    if (activeDockerHost) childEnv.DOCKER_HOST = activeDockerHost;
    const child = spawn(command, args, { cwd, env: childEnv, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (data) => { stdout += data; });
    child.stderr.on('data', (data) => { stderr += data; });
    child.once('error', reject);
    child.once('close', (code) => {
      if (code && !allowFailure) {
        // CLI pode imprimir chaves locais. Mensagens nunca devolvem o stdout.
        const safeError = stderr.replace(/eyJ[\w.-]+|sb_[\w-]+/g, '[redigido]')
          .replace(/postgres(?:ql)?:\/\/[^\s]+/g, '[banco local]');
        reject(new Error(`${command} encerrou com ${code}: ${safeError.slice(-4000)}`));
      } else resolve({ code, stdout });
    });
  });
}

async function checkPorts() {
  const { stdout } = await run('docker', ['ps', '-aq', '--filter', `label=com.supabase.cli.project=${project}`]);
  const ids = stdout.trim().split(/\s+/).filter(Boolean);
  if (!ids.length) throw new Error('Nenhum container do catálogo encontrado');
  const inspection = JSON.parse((await run('docker', ['inspect', ...ids])).stdout);
  const ports = [];
  for (const container of inspection) {
    if (container.Name === `/supabase_db_${project}` && !container.Config.Image.endsWith(':17.11.0.006')) {
      throw new Error('Imagem Postgres local fora da versão validada');
    }
    if (container.Name === `/supabase_storage_${project}` && !container.Config.Image.endsWith(':v1.84.19')) {
      throw new Error('Imagem Storage local incompatível com o esquema persistido');
    }
    for (const [port, bindings] of Object.entries(container.NetworkSettings.Ports || {})) {
      for (const binding of bindings || []) {
        if (!['127.0.0.1', '::1'].includes(binding.HostIp)) {
          throw new Error(`Porta ${port} fora de loopback; interrompa o ambiente local`);
        }
        ports.push(`${binding.HostIp}:${binding.HostPort}`);
      }
    }
  }
  if (!ports.includes('127.0.0.1:15421') || !ports.includes('127.0.0.1:15422')) {
    throw new Error('DB/API locais não estão nas portas esperadas');
  }
  process.stdout.write(`Portas verificadas: ${ports.sort().join(', ')}\n`);
}

export async function manageLocal(operation = 'start') {
if (!['start', 'check', 'stop', 'migrate'].includes(operation)) throw new Error('Use start, check, migrate ou stop');
await mkdir(new URL('../../.catalogo-local/runtime/supabase/.temp/', import.meta.url), { recursive: true });
for (const directory of [cwd, `${cwd}/supabase`]) {
  if ((await readdir(directory)).some((name) => /^\.env(?:\.|$)/i.test(name))) {
    throw new Error('Arquivo de ambiente proibido no runtime isolado da CLI');
  }
}
try {
  await access(`${cwd}/supabase/.temp/project-ref`);
  throw new Error('Runtime local não pode estar vinculado a projeto remoto');
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
await copyFile(new URL('../supabase/config.toml', import.meta.url), `${cwd}/supabase/config.toml`);
await writeFile(`${cwd}/supabase/.temp/postgres-version`, '17.11.0.006');
// The persisted Storage schema includes object versioning (migration 74).
// CLI 2.75 defaults to an older server whose uploads require a removed index.
await writeFile(`${cwd}/supabase/.temp/storage-version`, 'v1.84.19');
if (operation === 'migrate') {
  const source = new URL('../supabase/migrations/', import.meta.url);
  const names = await readdir(source);
  if (!names.length || names.some((name) => !/^\d{14}_[a-z0-9_]+\.sql$/.test(name))) {
    throw new Error('Diretório de migrations local inválido');
  }
  await mkdir(`${cwd}/supabase/migrations`, { recursive: true });
  const existing = await readdir(`${cwd}/supabase/migrations`);
  if (existing.some((name) => !names.includes(name))) {
    throw new Error('Migration do runtime não existe na fonte versionada');
  }
  for (const name of names) await copyFile(new URL(name, source), `${cwd}/supabase/migrations/${name}`);
}
const proxy = await openLocalDockerProxy({ project, directory: cwd });
activeDockerHost = proxy.dockerHost;
try {
if (operation === 'stop') {
  await run(cli, ['stop', '--workdir', cwd]);
  process.stdout.write('Supabase local parado; volumes preservados.\n');
} else {
  if (operation === 'start') {
    const version = (await run(cli, ['--version'])).stdout.trim();
    if (version !== '2.75.0') throw new Error('CLI local deve ser 2.75.0; bind não validado para outra versão');
    const existing = await run('docker', ['network', 'inspect', network], { allowFailure: true });
    if (existing.code) {
      await run('docker', ['network', 'create', '-o', 'com.docker.network.bridge.host_binding_ipv4=127.0.0.1', network]);
    } else if (JSON.parse(existing.stdout)[0].Options?.['com.docker.network.bridge.host_binding_ipv4'] !== '127.0.0.1') {
      throw new Error('Rede existente não restringe o bind a loopback');
    }
    process.stdout.write('Iniciando Supabase local; downloads de imagens podem levar alguns minutos.\n');
    const progress = setInterval(() => process.stdout.write('Supabase local: aguardando imagens/healthchecks...\n'), 20000);
    try {
      await run(cli, ['start', '--workdir', cwd, '--network-id', network, '--exclude', 'imgproxy,postgres-meta']);
    } finally { clearInterval(progress); }
  }
  await checkPorts();
  if (operation === 'migrate') {
    await run(cli, ['migration', 'up', '--local', '--workdir', cwd]);
    process.stdout.write('Migrations locais aplicadas; nenhum destino remoto permitido.\n');
  }
  const status = JSON.parse((await run(cli, ['status', '--workdir', cwd, '-o', 'json'])).stdout);
  const databaseUrl = assertLocalUrl(status.DB_URL, 'DATABASE_URL');
  const storageUrl = assertLocalUrl(status.API_URL, 'SUPABASE_URL');
  if (!status.SERVICE_ROLE_KEY) throw new Error('CLI não retornou credencial local de Storage');
  // O endereço padrão é público e já definido na configuração local. Persistir
  // apenas overrides evita classificar esse default como credencial do operador.
  const databaseOverride = databaseUrl === LOCAL_DATABASE_URL ? '' : `DATABASE_URL=${databaseUrl}\n`;
  const localEnv = `WE_ENV=local\n${databaseOverride}SUPABASE_URL=${storageUrl}\nSUPABASE_SERVICE_ROLE_KEY=${status.SERVICE_ROLE_KEY}\n`;
  await writeFile(new URL('../.env.catalogo.local', import.meta.url), localEnv, { mode: 0o600 });
  process.stdout.write('DB/API/Storage locais conferidos; credenciais somente no arquivo local ignorado pelo Git.\n');
}
} catch (error) {
  if (operation !== 'stop') {
    try {
      await run(cli, ['stop', '--workdir', cwd]);
      process.stderr.write('Falha no ambiente local: containers parados, volumes preservados.\n');
    } catch {
      throw new AggregateError([error], 'Falha na verificação e na parada do ambiente local; confira containers manualmente');
    }
  }
  throw error;
} finally {
  activeDockerHost = undefined;
  await proxy.close();
}
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  await manageLocal(process.argv[2]);
}
