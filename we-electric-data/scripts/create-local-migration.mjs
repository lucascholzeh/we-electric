import { spawn } from 'node:child_process';
import { access, copyFile, readdir } from 'node:fs/promises';
import { constants } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { localChildEnvironment } from './supabase-local.mjs';

const name = process.argv[2];
if (!/^[a-z][a-z0-9_]{0,79}$/.test(name || '')) throw new Error('Nome de migration inválido');
const runtime = new URL('../../.catalogo-local/runtime/', import.meta.url);
for (const directory of [runtime, new URL('supabase/', runtime)]) {
  if ((await readdir(directory)).some((entry) => /^\.env(?:\.|$)/i.test(entry))) throw new Error('Ambiente proibido no runtime da CLI');
}
try {
  await access(new URL('supabase/.temp/project-ref', runtime));
  throw new Error('Runtime vinculado a projeto remoto');
} catch (error) { if (error.code !== 'ENOENT') throw error; }
const migrations = new URL('supabase/migrations/', runtime);
const before = new Set(await readdir(migrations));
const cli = new URL(`../node_modules/supabase/bin/supabase${process.platform === 'win32' ? '.exe' : ''}`, import.meta.url);
await new Promise((resolve, reject) => {
  const child = spawn(fileURLToPath(cli), ['migration', 'new', name, '--workdir', fileURLToPath(runtime)], {
    cwd: fileURLToPath(runtime), env: localChildEnvironment(process.env), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.once('error', reject);
  child.once('close', (code) => code === 0 ? resolve() : reject(new Error(`CLI migration new encerrou com ${code}`)));
});
const created = (await readdir(migrations)).filter((entry) => !before.has(entry));
if (created.length !== 1 || !new RegExp(`^\\d{14}_${name}\\.sql$`).test(created[0])) throw new Error('Arquivo gerado pela CLI inesperado');
await copyFile(new URL(created[0], migrations), new URL(`../supabase/migrations/${created[0]}`, import.meta.url), constants.COPYFILE_EXCL);
process.stdout.write(`${created[0]}\n`);
