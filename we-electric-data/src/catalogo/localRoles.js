import { readFile } from 'node:fs/promises';
import { parse } from 'dotenv';
import { assertLocalUrl } from '../localSafety.js';

export const LOCAL_ROLES_FILE = new URL('../../.env.catalogo.roles.local', import.meta.url);
export const LOCAL_PUBLISHER_FILE = new URL('../../.env.catalogo.publisher.local', import.meta.url);
export const LOCAL_PUBLISHER_ROLE = 'catalogo_publisher_local';
export const LOCAL_API_FILE = new URL('../../.env.catalogo.api.local', import.meta.url);
export const LOCAL_API_ROLE = 'catalogo_api_local';
export const LOCAL_ROLES = Object.freeze({ ingest: 'catalogo_ingest_local', reviewer: 'catalogo_reviewer_local' });
const KEYS = { ingest: 'CATALOGO_INGEST_DATABASE_URL', reviewer: 'CATALOGO_REVIEWER_DATABASE_URL' };

export function localRoleError(code = 'INVALID_LOCAL_ROLES') {
  return Object.assign(new Error(code), { code });
}

export function parseLocalRoles(contents) {
  const configuration = parse(contents);
  if (Object.keys(configuration).length !== 2 || !Object.values(KEYS).every((key) => Object.hasOwn(configuration, key))) {
    throw localRoleError();
  }
  const result = {};
  for (const kind of Object.keys(KEYS)) {
    const connectionString = configuration[KEYS[kind]];
    let url;
    try { assertLocalUrl(connectionString, 'DATABASE_URL'); url = new URL(connectionString); }
    catch { throw localRoleError(); }
    if (url.port !== '15422' || url.pathname !== '/postgres' || url.search || url.hash || url.username !== LOCAL_ROLES[kind]
      || !/^[a-f0-9]{64}$/.test(url.password)) throw localRoleError();
    result[kind] = { connectionString, options: `-c role=catalogo_${kind}` };
  }
  if (new URL(result.ingest.connectionString).password === new URL(result.reviewer.connectionString).password) throw localRoleError();
  return result;
}

export function parseLocalPublisher(contents) {
  const configuration = parse(contents);
  if (Object.keys(configuration).length !== 1 || !Object.hasOwn(configuration, 'CATALOGO_PUBLISHER_DATABASE_URL')) throw localRoleError();
  const connectionString = configuration.CATALOGO_PUBLISHER_DATABASE_URL;
  let url;
  try { assertLocalUrl(connectionString, 'DATABASE_URL'); url = new URL(connectionString); }
  catch { throw localRoleError(); }
  if (url.port !== '15422' || url.pathname !== '/postgres' || url.search || url.hash || url.username !== LOCAL_PUBLISHER_ROLE
    || !/^[a-f0-9]{64}$/.test(url.password)) throw localRoleError();
  return { connectionString, options: '-c role=catalogo_publisher' };
}

export function parseLocalApi(contents) {
  const configuration = parse(contents);
  const lines = String(contents).split(/\r?\n/u).filter((line) => line.trim());
  if (lines.length !== 1 || !/^CATALOGO_API_DATABASE_URL=/u.test(lines[0])
    || Object.keys(configuration).length !== 1 || !Object.hasOwn(configuration, 'CATALOGO_API_DATABASE_URL')) throw localRoleError();
  const connectionString = configuration.CATALOGO_API_DATABASE_URL;
  let url;
  try { assertLocalUrl(connectionString, 'DATABASE_URL'); url = new URL(connectionString); }
  catch { throw localRoleError(); }
  if (url.port !== '15422' || url.pathname !== '/postgres' || url.search || url.hash || url.username !== LOCAL_API_ROLE
    || !/^[a-f0-9]{64}$/.test(url.password)) throw localRoleError();
  return { connectionString, options: '-c role=catalogo_api' };
}

export async function loadLocalRoleOptions(kind, { file = kind === 'api' ? LOCAL_API_FILE : kind === 'publisher' ? LOCAL_PUBLISHER_FILE : LOCAL_ROLES_FILE, read = readFile } = {}) {
  if (!Object.hasOwn(LOCAL_ROLES, kind) && kind !== 'publisher' && kind !== 'api') throw localRoleError();
  let contents;
  try { contents = await read(file, 'utf8'); }
  catch (error) { throw localRoleError(error.code === 'ENOENT' ? 'LOCAL_ROLES_NOT_PROVISIONED' : 'INVALID_LOCAL_ROLES'); }
  return kind === 'api' ? parseLocalApi(contents) : kind === 'publisher' ? parseLocalPublisher(contents) : parseLocalRoles(contents)[kind];
}
