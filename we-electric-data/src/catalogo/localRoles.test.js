import { describe, it, expect, vi } from 'vitest';
import { loadLocalRoleOptions, parseLocalRoles, parseLocalPublisher, parseLocalApi } from './localRoles.js';

const contents = `CATALOGO_INGEST_DATABASE_URL=postgresql://catalogo_ingest_local:${'a'.repeat(64)}@127.0.0.1:15422/postgres\n`
  + `CATALOGO_REVIEWER_DATABASE_URL=postgresql://catalogo_reviewer_local:${'b'.repeat(64)}@127.0.0.1:15422/postgres\n`;

describe('dedicated local login credentials', () => {
  it('loads only the requested fixed role from its separate local file', async () => {
    const read = vi.fn(async () => contents);
    expect(await loadLocalRoleOptions('reviewer', { read })).toEqual({
      connectionString: `postgresql://catalogo_reviewer_local:${'b'.repeat(64)}@127.0.0.1:15422/postgres`,
      options: '-c role=catalogo_reviewer',
    });
    expect(read.mock.calls[0][0].pathname).toMatch(/\.env\.catalogo\.roles\.local$/);
  });
  it.each([
    contents.replace('127.0.0.1', 'remote.example'),
    contents.replace(':15422/', ':5432/'),
    contents.replace('/postgres', '/other'),
    contents.replace('catalogo_ingest_local:', 'postgres:'),
    contents.replace('a'.repeat(64), 'short'),
    contents.replace('b'.repeat(64), 'a'.repeat(64)),
    contents + 'DATABASE_URL=postgresql://ignored\n',
    '',
  ])('rejects malformed or overprivileged settings without exposing contents', (invalid) => {
    expect(() => parseLocalRoles(invalid)).toThrow('INVALID_LOCAL_ROLES');
  });
  it('fails closed when no dedicated file exists', async () => {
    const read = vi.fn(async () => { throw Object.assign(new Error('secret'), { code: 'ENOENT' }); });
    await expect(loadLocalRoleOptions('ingest', { read })).rejects.toMatchObject({ code: 'LOCAL_ROLES_NOT_PROVISIONED' });
    expect(read).toHaveBeenCalledOnce();
    await expect(loadLocalRoleOptions('admin', { read })).rejects.toMatchObject({ code: 'INVALID_LOCAL_ROLES' });
    expect(read).toHaveBeenCalledOnce();
  });
  it('loads publisher from its own private file without changing the two-role format', async () => {
    const publisher = `CATALOGO_PUBLISHER_DATABASE_URL=postgresql://catalogo_publisher_local:${'c'.repeat(64)}@127.0.0.1:15422/postgres\n`;
    const read = vi.fn(async () => publisher);
    expect(await loadLocalRoleOptions('publisher', { read })).toEqual(parseLocalPublisher(publisher));
    expect(read.mock.calls[0][0].pathname).toMatch(/\.env\.catalogo\.publisher\.local$/);
    expect(() => parseLocalRoles(contents + publisher)).toThrow('INVALID_LOCAL_ROLES');
    expect(() => parseLocalPublisher(publisher.replace('catalogo_publisher_local', 'catalogo_reviewer_local'))).toThrow('INVALID_LOCAL_ROLES');
    expect(() => parseLocalPublisher(publisher + contents)).toThrow('INVALID_LOCAL_ROLES');
  });
  it('loads only API credentials from the separate API file and forbids privileged or extra configuration', async () => {
    const api = `CATALOGO_API_DATABASE_URL=postgresql://catalogo_api_local:${'d'.repeat(64)}@127.0.0.1:15422/postgres\n`;
    const read = vi.fn(async () => api);
    expect(await loadLocalRoleOptions('api', { read })).toEqual({
      connectionString: `postgresql://catalogo_api_local:${'d'.repeat(64)}@127.0.0.1:15422/postgres`, options: '-c role=catalogo_api',
    });
    expect(read.mock.calls[0][0].pathname).toMatch(/\.env\.catalogo\.api\.local$/);
    for (const invalid of [api + contents, api + api, api + 'ignored text\n', '',
      api.replace('catalogo_api_local', 'postgres'), api.replace('catalogo_api_local', 'catalogo_reviewer_local'),
      api.replace('127.0.0.1', 'remote.example'), api.replace(':15422/', ':5432/'), api.replace('/postgres', '/other'),
      api.replace('d'.repeat(64), 'short'), api.trimEnd() + '?options=-c%20role=postgres\n']) {
      expect(() => parseLocalApi(invalid)).toThrow('INVALID_LOCAL_ROLES');
    }
    expect(() => parseLocalRoles(contents + api)).toThrow('INVALID_LOCAL_ROLES');
  });
});
