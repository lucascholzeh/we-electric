import { mkdir, lstat, open, readFile, readdir, chmod } from 'node:fs/promises';
import { resolve, dirname, relative, sep } from 'node:path';
import { execFileSync } from 'node:child_process';
import { sha256, fail } from './security.js';

export const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u;
export const HASH = /^[a-f0-9]{64}$/u;
export function packagePath(root, path) {
  if (typeof path !== 'string' || !/^(?:tables\/(?:bronze|silver|gold|catalogo_ops)\.[a-z_]+\.jsonl|assets\/[a-f0-9]{64}|migrations\/[0-9]{14}_[a-z_]+\.sql|pilot\.json|state\.json|manifest\.json)$/u.test(path)) fail('TRANSFER_UNSAFE_PATH');
  const destination = resolve(root, path);
  if (relative(root, destination).startsWith(`..${sep}`)) fail('TRANSFER_UNSAFE_PATH');
  return destination;
}
async function assertDirectory(path) {
  const info = await lstat(path);
  if (!info.isDirectory() || info.isSymbolicLink()) fail('TRANSFER_UNSAFE_PATH');
}
export async function preparePackage(base, id) {
  if (!UUID.test(id)) fail('TRANSFER_INVALID_ID');
  await assertDirectory(dirname(base));
  await mkdir(base, { mode: 0o700 }).catch(error => { if (error.code !== 'EEXIST') throw error; });
  await assertDirectory(base);
  const root = resolve(base, id);
  await mkdir(root, { mode: 0o700 }).catch(error => { if (error.code !== 'EEXIST') throw error; });
  await assertDirectory(root);
  let ownerSid;
  if (process.platform === 'win32') {
    const identity = execFileSync('whoami.exe', ['/user', '/fo', 'csv', '/nh'], { encoding: 'utf8', windowsHide: true });
    const sid = identity.match(/S-1-[0-9-]+/u)?.[0];
    if (!sid) fail('TRANSFER_PRIVATE_DIRECTORY_REQUIRED');
    ownerSid = sid;
    execFileSync('icacls.exe', [root, '/inheritance:r', '/grant:r', `*${sid}:(OI)(CI)F`], { stdio: 'pipe', windowsHide: true });
    // Refuse pre-existing explicit grants to another identity on resume.
    const escaped = root.replaceAll("'", "''");
    const grants = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      `(Get-Acl -LiteralPath '${escaped}').Access | ForEach-Object { $_.IdentityReference.Translate([System.Security.Principal.SecurityIdentifier]).Value }`],
    { encoding: 'utf8', windowsHide: true }).trim().split(/\r?\n/u);
    if (!grants.length || grants.some(identitySid => identitySid !== sid)) fail('TRANSFER_PRIVATE_DIRECTORY_REQUIRED');
  } else await chmod(root, 0o700);
  for (const folder of ['tables', 'assets', 'migrations']) {
    await mkdir(resolve(root, folder), { mode: 0o700 }).catch(error => { if (error.code !== 'EEXIST') throw error; });
    await assertDirectory(resolve(root, folder));
  }
  if (ownerSid) {
    const escaped = root.replaceAll("'", "''");
    // Existing child files/directories may have their own explicit ACLs.
    // Checking only the parent would leave those grants intact on resume.
    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      `$ErrorActionPreference='Stop'; $nodes=@(Get-Item -LiteralPath '${escaped}') + @(Get-ChildItem -LiteralPath '${escaped}' -Force -Recurse); foreach($node in $nodes) { if($node.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Unsafe path' }; $acl=Get-Acl -LiteralPath $node.FullName; if($acl.GetOwner([System.Security.Principal.SecurityIdentifier]).Value -ne '${ownerSid}') { throw 'Unsafe owner' }; foreach($grant in $acl.Access) { if($grant.IdentityReference.Translate([System.Security.Principal.SecurityIdentifier]).Value -ne '${ownerSid}') { throw 'Unsafe grant' } } }`],
    { stdio: 'pipe', windowsHide: true });
  }
  return root;
}
export async function readRegular(root, path) {
  const target = packagePath(root, path);
  await assertDirectory(dirname(target));
  const info = await lstat(target);
  if (!info.isFile() || info.isSymbolicLink() || info.nlink !== 1) fail('TRANSFER_UNSAFE_FILE');
  return readFile(target);
}
export async function putImmutable(root, path, bytes) {
  const destination = packagePath(root, path);
  await assertDirectory(dirname(destination));
  let handle;
  try { handle = await open(destination, 'wx', 0o600); }
  catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const previous = await readRegular(root, path);
    if (sha256(previous) !== sha256(bytes)) fail('TRANSFER_RESUME_DIVERGENCE');
    return;
  }
  try { await handle.writeFile(bytes); await handle.sync(); } finally { await handle.close(); }
}
export async function verifyFiles(root, files, { complete = false } = {}) {
  const allowed = new Set(['state.json', ...(complete ? ['manifest.json'] : []), ...files.map(file => file.path)]);
  const actual = [];
  for (const item of await readdir(root, { withFileTypes: true })) {
    if (['tables', 'assets', 'migrations'].includes(item.name) && item.isDirectory() && !item.isSymbolicLink()) {
      for (const child of await readdir(resolve(root, item.name))) actual.push(`${item.name}/${child}`);
    } else actual.push(item.name);
  }
  if (actual.some(path => !allowed.has(path))) fail('TRANSFER_UNEXPECTED_FILE');
  for (const file of files) {
    const bytes = await readRegular(root, file.path);
    if (bytes.length !== file.byteLength || sha256(bytes) !== file.sha256) fail('TRANSFER_FILE_INTEGRITY');
  }
}
