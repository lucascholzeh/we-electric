import { afterEach, describe, expect, it, vi } from 'vitest';
import { link, mkdtemp, open, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { provisionLocalRoles } from './provision-catalogo-local.mjs';
import { LOCAL_ROLES, LOCAL_PUBLISHER_ROLE, LOCAL_API_ROLE } from '../src/catalogo/localRoles.js';

const directories = [];
afterEach(async () => { await Promise.all(directories.splice(0).map((path) => rm(path, { recursive: true, force: true }))); });

function role(rolname) {
  return { rolname, rolcanlogin: true, rolsuper: false, rolinherit: false, rolcreaterole: false,
    rolcreatedb: false, rolreplication: false, rolbypassrls: false, rolconnlimit: -1, rolvaliduntil: null, rolconfig: null };
}

async function fixture() {
  const directory = await mkdtemp(join(tmpdir(), 'catalogo-login-test-')); directories.push(directory);
  const file = join(directory, 'roles.local');
  const state = { roles: [], memberships: [], statements: [], failLogin: false, dependencies: [], settings: [],
    versions: ['20261028025147', '20261028140817', '20261028185619', '20261030141958'] };
  class Client {
    constructor(options) { this.options = options; }
    async connect() { if (this.options.options && state.failLogin) throw Object.assign(new Error('password'), { code: '28P01' }); }
    async end() {}
    async query(sql, parameters) {
      state.statements.push(sql);
      if (sql === 'SELECT session_user,current_user,current_database() AS database') {
        const kind = this.options.options?.endsWith('api') ? 'api' : this.options.options?.endsWith('publisher') ? 'publisher' : this.options.options?.endsWith('reviewer') ? 'reviewer' : 'ingest';
        return { rows: [{ session_user: this.options.options ? kind === 'api' ? LOCAL_API_ROLE : kind === 'publisher' ? LOCAL_PUBLISHER_ROLE : LOCAL_ROLES[kind] : 'postgres',
          current_user: this.options.options ? `catalogo_${kind}` : 'postgres', database: 'postgres' }] };
      }
      if (sql.includes('SELECT version')) return { rows: state.versions.map((version) => ({ version })) };
      if (sql.includes('SELECT rolname,rolcanlogin')) return { rows: structuredClone(state.roles.filter((r) => parameters[0].includes(r.rolname))) };
      if (sql.startsWith('CREATE ROLE')) {
        // The durable credentials must already exist before database changes.
        expect(await readFile(file, 'utf8')).toContain('CATALOGO_INGEST_DATABASE_URL=');
        const name = sql.split(' ')[2];
        state.roles.push(role(name));
        state.memberships.push({ member: 'postgres', parent: name, admin_option: true, inherit_option: false, set_option: false });
      }
      if (sql.startsWith('GRANT catalogo_')) {
        expect(sql).toMatch(/WITH ADMIN FALSE, INHERIT FALSE, SET TRUE$/);
        const [, parent, , member] = sql.split(' ');
        state.memberships.push({ member, parent, admin_option: false, inherit_option: false, set_option: true });
      }
      if (sql.includes('SELECT member.rolname')) return { rows: state.memberships.filter((m) => parameters[0].includes(m.member) || parameters[0].includes(m.parent)) };
      if (sql.startsWith('WITH RECURSIVE')) return { rows: state.memberships.filter((m) => parameters[0].includes(m.member)).map((m) => ({ login: m.member, role: m.parent })) };
      if (sql.includes('FROM pg_shdepend')) return { rows: state.dependencies };
      if (sql.includes('FROM pg_db_role_setting')) return { rows: state.settings };
      return { rows: [] };
    }
  }
  const random = vi.fn((bytes) => Buffer.alloc(bytes, random.mock.calls.length));
  return { state, file, options: { Client, file, publisherFile: join(directory, 'publisher.local'), apiFile: join(directory, 'api.local'), environment: {}, random }, random };
}

async function enableGold(f) {
  f.state.versions = (await readdir(new URL('../supabase/migrations/', import.meta.url)))
    .filter((name) => /^\d{14}_.+\.sql$/.test(name)).sort().map((name) => name.slice(0, 14));
}

describe('explicit local role provisioning', () => {
  it('creates once after durable credentials; rerun neither rotates nor grants again', async () => {
    const f = await fixture();
    expect(await provisionLocalRoles(f.options)).toMatchObject({ created: true, target: 'local' });
    const saved = await readFile(f.file, 'utf8');
    const firstCount = f.state.statements.length;
    expect(await provisionLocalRoles(f.options)).toMatchObject({ created: false });
    expect(await readFile(f.file, 'utf8')).toBe(saved);
    expect(f.random).toHaveBeenCalledTimes(2);
    expect(f.state.statements.slice(firstCount).some((sql) => /^(CREATE|GRANT|ALTER|REVOKE)/.test(sql))).toBe(false);
    expect(f.state.statements.filter((sql) => sql.startsWith('CREATE ROLE'))).toHaveLength(2);
    await expect(readFile(f.options.apiFile)).rejects.toMatchObject({ code: 'ENOENT' });
  });
  it('reuses credentials left behind by a rolled-back provisioning attempt', async () => {
    const f = await fixture();
    await provisionLocalRoles(f.options);
    const saved = await readFile(f.file, 'utf8');
    f.state.roles = []; f.state.memberships = [];
    expect(await provisionLocalRoles(f.options)).toMatchObject({ created: true });
    expect(await readFile(f.file, 'utf8')).toBe(saved);
    expect(f.random).toHaveBeenCalledTimes(2);
  });
  it('requires all four installed migrations before creating a credential file', async () => {
    const f = await fixture(); f.state.versions.pop();
    await expect(provisionLocalRoles(f.options)).rejects.toMatchObject({ code: 'LOCAL_MIGRATIONS_REQUIRED' });
    await expect(readFile(f.file)).rejects.toMatchObject({ code: 'ENOENT' });
    expect(f.random).not.toHaveBeenCalled();
  });
  it.each(['postgresql://postgres:pw@remote.example:15422/postgres', 'postgresql://postgres:pw@127.0.0.1:5432/postgres',
    'postgresql://postgres:pw@127.0.0.1:15422/other', 'postgresql://other:pw@127.0.0.1:15422/postgres'])('fences target %s before connecting', async (connectionString) => {
    const f = await fixture();
    await expect(provisionLocalRoles({ ...f.options, connectionString })).rejects.toMatchObject({ code: 'INVALID_LOCAL_CONFIG' });
    expect(f.state.statements).toEqual([]);
  });
  it.each([1, 2])('aborts when %s existing roles lack a credential file', async (count) => {
    const f = await fixture(); f.state.roles = Object.values(LOCAL_ROLES).slice(0, count).map(role);
    await expect(provisionLocalRoles(f.options)).rejects.toMatchObject({ code: 'LOCAL_ROLES_INCONSISTENT' });
    expect(f.random).not.toHaveBeenCalled();
    expect(f.state.statements).toContain('ROLLBACK');
  });
  it.each(['attributes', 'membership', 'direct-acl', 'settings', 'password', 'credential-file'])(
    'aborts %s drift without repairs or password rotation', async (drift) => {
      const f = await fixture(); await provisionLocalRoles(f.options);
      const saved = await readFile(f.file, 'utf8');
      if (drift === 'attributes') f.state.roles[0].rolsuper = true;
      if (drift === 'membership') f.state.memberships.find((m) => m.member !== 'postgres').set_option = false;
      if (drift === 'direct-acl') f.state.dependencies.push({});
      if (drift === 'settings') f.state.settings.push({});
      if (drift === 'password') f.state.failLogin = true;
      if (drift === 'credential-file') await writeFile(f.file, 'DATABASE_URL=invalid\n');
      const firstCount = f.state.statements.length;
      await expect(provisionLocalRoles(f.options)).rejects.toThrow();
      expect(f.state.statements.slice(firstCount).some((sql) => /^(CREATE|GRANT|ALTER|REVOKE)/.test(sql))).toBe(false);
      expect(f.random).toHaveBeenCalledTimes(2);
      if (drift !== 'credential-file') expect(await readFile(f.file, 'utf8')).toBe(saved);
    });
  it('never creates roles when the credential file cannot be durably written', async () => {
    const f = await fixture(); f.options.file = join(f.file, 'missing', 'roles.local');
    await expect(provisionLocalRoles(f.options)).rejects.toThrow();
    expect(f.state.statements.some((sql) => sql.startsWith('CREATE ROLE'))).toBe(false);
  });
  it('upgrades two credentials with one publisher, preserves passwords and recovers durable publisher credentials', async () => {
    const f = await fixture(); await provisionLocalRoles(f.options);
    const original = await readFile(f.file, 'utf8');
    f.state.versions = (await readdir(new URL('../supabase/migrations/', import.meta.url))).filter((name) => /^\d{14}_.+\.sql$/.test(name)).sort().map((name) => name.slice(0, 14));
    const options = { ...f.options, includePublisher: true };
    expect(await provisionLocalRoles(options)).toMatchObject({ created: false, publisherCreated: true });
    const publisher = await readFile(f.options.publisherFile, 'utf8');
    expect(await readFile(f.file, 'utf8')).toBe(original);
    expect(await provisionLocalRoles(options)).toMatchObject({ publisherCreated: false });
    f.state.roles = f.state.roles.filter((r) => r.rolname !== LOCAL_PUBLISHER_ROLE);
    f.state.memberships = f.state.memberships.filter((m) => m.member !== LOCAL_PUBLISHER_ROLE && m.parent !== LOCAL_PUBLISHER_ROLE);
    expect(await provisionLocalRoles(options)).toMatchObject({ publisherCreated: true });
    expect(await readFile(f.options.publisherFile, 'utf8')).toBe(publisher);
    expect(f.random).toHaveBeenCalledTimes(3);
    expect(f.state.memberships.filter((m) => m.member === LOCAL_PUBLISHER_ROLE)).toEqual([
      { member: LOCAL_PUBLISHER_ROLE, parent: 'catalogo_publisher', admin_option: false, inherit_option: false, set_option: true },
    ]);
  });
  it('rejects unknown or incomplete migration histories before writing publisher credentials', async () => {
    const f = await fixture(); await provisionLocalRoles(f.options);
    f.state.versions.push('99999999999999');
    await expect(provisionLocalRoles({ ...f.options, includePublisher: true })).rejects.toMatchObject({ code: 'LOCAL_MIGRATIONS_REQUIRED' });
    await expect(readFile(f.options.publisherFile)).rejects.toMatchObject({ code: 'ENOENT' });
  });
  it.each(['write', 'sync', 'publish'])('recovers from publisher %s failure without a partial final file or changes to old credentials', async (failure) => {
    const f = await fixture(); await provisionLocalRoles(f.options); await enableGold(f);
    const original = await readFile(f.file, 'utf8');
    const orphan = `${f.options.publisherFile}.tmp-previous-attempt`;
    await writeFile(orphan, 'previous partial file');
    const injected = Object.assign(new Error('injected filesystem failure'), { code: 'EIO' });
    const publisherIO = {
      open: async (path, flags, mode) => {
        expect(path).not.toBe(f.options.publisherFile);
        expect(flags).toBe('wx'); expect(mode).toBe(0o600);
        const handle = await open(path, flags, mode);
        return {
          writeFile: async (contents, encoding) => {
            if (failure === 'write') { await handle.writeFile(contents.slice(0, 20), encoding); throw injected; }
            await handle.writeFile(contents, encoding);
          },
          sync: async () => { if (failure === 'sync') throw injected; await handle.sync(); },
          close: () => handle.close(),
        };
      },
      link: async (staging, target) => { if (failure === 'publish') throw injected; await link(staging, target); },
    };
    const before = f.state.statements.length;
    await expect(provisionLocalRoles({ ...f.options, includePublisher: true, publisherIO })).rejects.toBe(injected);
    await expect(readFile(f.options.publisherFile)).rejects.toMatchObject({ code: 'ENOENT' });
    expect(await readFile(f.file, 'utf8')).toBe(original);
    expect(await readFile(orphan, 'utf8')).toBe('previous partial file');
    expect((await readdir(join(f.file, '..'))).sort()).toEqual(['publisher.local.tmp-previous-attempt', 'roles.local']);
    expect(f.state.statements.slice(before).some((sql) => sql.startsWith('CREATE ROLE'))).toBe(false);
    expect(f.state.statements.at(-1)).toBe('ROLLBACK');
    expect(await provisionLocalRoles({ ...f.options, includePublisher: true })).toMatchObject({ publisherCreated: true });
    expect(await readFile(f.file, 'utf8')).toBe(original);
    expect(await readFile(f.options.publisherFile, 'utf8')).toContain('CATALOGO_PUBLISHER_DATABASE_URL=');
  });
  it.each([true, false])('never replaces a competing publisher file and validates its contents (valid=%s)', async (valid) => {
    const f = await fixture(); await provisionLocalRoles(f.options); await enableGold(f);
    const original = await readFile(f.file, 'utf8');
    const competing = valid
      ? `CATALOGO_PUBLISHER_DATABASE_URL=postgresql://${LOCAL_PUBLISHER_ROLE}:${'d'.repeat(64)}@127.0.0.1:15422/postgres\n`
      : 'partial existing publisher';
    const publisherIO = { link: async (staging, target) => {
      await writeFile(target, competing, { flag: 'wx', mode: 0o600 });
      await link(staging, target);
    } };
    const attempt = provisionLocalRoles({ ...f.options, includePublisher: true, publisherIO });
    if (valid) {
      expect(await attempt).toMatchObject({ publisherCreated: true });
      expect(f.state.statements.find((sql) => sql.startsWith(`CREATE ROLE ${LOCAL_PUBLISHER_ROLE}`))).toContain(`PASSWORD '${'d'.repeat(64)}'`);
    } else {
      await expect(attempt).rejects.toMatchObject({ code: 'INVALID_LOCAL_ROLES' });
      await expect(provisionLocalRoles({ ...f.options, includePublisher: true })).rejects.toMatchObject({ code: 'INVALID_LOCAL_ROLES' });
      expect(f.state.roles.some((r) => r.rolname === LOCAL_PUBLISHER_ROLE)).toBe(false);
    }
    expect(await readFile(f.options.publisherFile, 'utf8')).toBe(competing);
    expect(await readFile(f.file, 'utf8')).toBe(original);
    expect((await readdir(join(f.file, '..'))).sort()).toEqual(['publisher.local', 'roles.local']);
  });
  it('adds API only when requested after migration 19, preserves all old credentials, and recovers the same API password', async () => {
    const f = await fixture(); await enableGold(f);
    await provisionLocalRoles({ ...f.options, includePublisher: true });
    const original = await readFile(f.file, 'utf8'), publisher = await readFile(f.options.publisherFile, 'utf8');
    const options = { ...f.options, includeApi: true };
    expect(await provisionLocalRoles(options)).toMatchObject({ created: false, apiCreated: true, logins: [...Object.values(LOCAL_ROLES), LOCAL_API_ROLE] });
    const api = await readFile(f.options.apiFile, 'utf8');
    expect(await provisionLocalRoles(options)).toMatchObject({ apiCreated: false });
    const before = f.state.statements.length;
    await provisionLocalRoles(options);
    expect(f.state.statements.slice(before).some((sql) => /^(CREATE|GRANT|ALTER|REVOKE)/.test(sql))).toBe(false);
    f.state.roles = f.state.roles.filter((r) => r.rolname !== LOCAL_API_ROLE);
    f.state.memberships = f.state.memberships.filter((m) => m.member !== LOCAL_API_ROLE && m.parent !== LOCAL_API_ROLE);
    expect(await provisionLocalRoles(options)).toMatchObject({ apiCreated: true });
    expect(await readFile(f.options.apiFile, 'utf8')).toBe(api);
    expect(await readFile(f.file, 'utf8')).toBe(original);
    expect(await readFile(f.options.publisherFile, 'utf8')).toBe(publisher);
    expect(f.random).toHaveBeenCalledTimes(4);
    expect(f.state.memberships.filter((m) => m.member === LOCAL_API_ROLE)).toEqual([
      { member: LOCAL_API_ROLE, parent: 'catalogo_api', admin_option: false, inherit_option: false, set_option: true },
    ]);
  });
  it('requires migration 19 before any API credential write', async () => {
    const f = await fixture(); await enableGold(f); f.state.versions.pop();
    await expect(provisionLocalRoles({ ...f.options, includeApi: true })).rejects.toMatchObject({ code: 'LOCAL_MIGRATIONS_REQUIRED' });
    expect(f.random).not.toHaveBeenCalled();
    await expect(readFile(f.options.apiFile)).rejects.toMatchObject({ code: 'ENOENT' });
  });
  it.each(['attributes', 'extra-membership', 'missing-file'])('refuses API %s drift without repairs or rotation', async (drift) => {
    const f = await fixture(); await enableGold(f); await provisionLocalRoles({ ...f.options, includeApi: true });
    if (drift === 'attributes') f.state.roles.find((r) => r.rolname === LOCAL_API_ROLE).rolinherit = true;
    if (drift === 'extra-membership') f.state.memberships.push({ member: LOCAL_API_ROLE, parent: 'catalogo_reviewer', admin_option: false, inherit_option: false, set_option: true });
    if (drift === 'missing-file') await rm(f.options.apiFile);
    const before = f.state.statements.length;
    await expect(provisionLocalRoles({ ...f.options, includeApi: true })).rejects.toMatchObject({ code: 'LOCAL_ROLES_INCONSISTENT' });
    expect(f.state.statements.slice(before).some((sql) => /^(CREATE|GRANT|ALTER|REVOKE)/.test(sql))).toBe(false);
    expect(f.random).toHaveBeenCalledTimes(3);
  });
  it.each(['write', 'sync', 'publish'])('recovers API atomic %s failures without a partial final file or role', async (failure) => {
    const f = await fixture(); await enableGold(f); await provisionLocalRoles(f.options);
    const original = await readFile(f.file, 'utf8');
    const injected = Object.assign(new Error('injected failure'), { code: 'EIO' });
    const apiIO = {
      open: async (path, flags, mode) => {
        const handle = await open(path, flags, mode);
        return {
          writeFile: async (contents, encoding) => {
            if (failure === 'write') { await handle.writeFile(contents.slice(0, 20), encoding); throw injected; }
            await handle.writeFile(contents, encoding);
          },
          sync: async () => { if (failure === 'sync') throw injected; await handle.sync(); }, close: () => handle.close(),
        };
      },
      link: async (staging, target) => { if (failure === 'publish') throw injected; await link(staging, target); },
    };
    await expect(provisionLocalRoles({ ...f.options, includeApi: true, apiIO })).rejects.toBe(injected);
    await expect(readFile(f.options.apiFile)).rejects.toMatchObject({ code: 'ENOENT' });
    expect(f.state.roles.some((r) => r.rolname === LOCAL_API_ROLE)).toBe(false);
    expect(await readdir(join(f.file, '..'))).toEqual(['roles.local']);
    expect(await readFile(f.file, 'utf8')).toBe(original);
    expect(await provisionLocalRoles({ ...f.options, includeApi: true })).toMatchObject({ apiCreated: true });
  });
  it('rejects a competing API file if it reuses a previously provisioned publisher password', async () => {
    const f = await fixture(); await enableGold(f); await provisionLocalRoles({ ...f.options, includePublisher: true });
    const publisher = await readFile(f.options.publisherFile, 'utf8');
    const competing = publisher.replace('CATALOGO_PUBLISHER_DATABASE_URL', 'CATALOGO_API_DATABASE_URL').replace(LOCAL_PUBLISHER_ROLE, LOCAL_API_ROLE);
    const apiIO = { link: async (staging, target) => {
      await writeFile(target, competing, { flag: 'wx', mode: 0o600 }); await link(staging, target);
    } };
    await expect(provisionLocalRoles({ ...f.options, includeApi: true, apiIO })).rejects.toMatchObject({ code: 'INVALID_LOCAL_ROLES' });
    expect(await readFile(f.options.apiFile, 'utf8')).toBe(competing);
    expect(f.state.roles.some((r) => r.rolname === LOCAL_API_ROLE)).toBe(false);
    expect((await readdir(join(f.file, '..'))).sort()).toEqual(['api.local', 'publisher.local', 'roles.local']);
  });
});
