import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  spawn: vi.fn(), writeFile: vi.fn(), mkdir: vi.fn(), copyFile: vi.fn(),
  readdir: vi.fn(async () => []), access: vi.fn(async () => { throw Object.assign(new Error(), { code: 'ENOENT' }); }),
  close: vi.fn(),
}));
vi.mock('node:child_process', () => ({ spawn: mocks.spawn }));
vi.mock('node:fs/promises', () => mocks);
vi.mock('./localDockerProxy.js', () => ({ openLocalDockerProxy: vi.fn(async () => ({ dockerHost: 'npipe:////./pipe/fixture', close: mocks.close })) }));
import { localChildEnvironment, manageLocal } from './supabase-local.mjs';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.readdir.mockReset().mockResolvedValue([]);
  mocks.spawn.mockImplementation((command, args) => {
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    queueMicrotask(() => {
      if (args[0] === 'ps') child.stdout.write('fixture-container');
      if (args[0] === 'inspect') child.stdout.write(JSON.stringify([
        { NetworkSettings: { Ports: { '5432/tcp': [{ HostIp: '0.0.0.0', HostPort: '15422' }] } } },
      ]));
      child.emit('close', 0);
    });
    return child;
  });
});

describe('fronteira do runtime local', () => {
  it('remove credenciais e configurações Docker remotas e fixa daemon local', () => {
    const environment = localChildEnvironment({
      PATH: 'fixture', DATABASE_URL: 'test', SUPABASE_ACCESS_TOKEN: 'test',
      SUPABASE_CLI_BINARY_OVERRIDE: 'fixture-binary', FIRECRAWL_API_KEY: 'test',
      DOCKER_HOST: 'ssh://remote.invalid', DOCKER_CONTEXT: 'remote', DOCKER_TLS_VERIFY: '1',
      docker_context: 'remote', supabase_access_token: 'test', DoCkEr_TlS_VeRiFy: '1',
    });
    expect(Object.keys(environment).sort()).toEqual(['DOCKER_HOST', 'PATH']);
    expect(environment.DOCKER_HOST).toMatch(/^(npipe:|unix:)/);
    expect(environment.DOCKER_HOST).not.toContain('remote');
  });

  it('bind indevido para containers antes de status ou escrita de credenciais', async () => {
    await expect(manageLocal('check')).rejects.toThrow('fora de loopback');
    const args = mocks.spawn.mock.calls.map((call) => call[1]);
    expect(args.some((call) => call[0] === 'stop')).toBe(true);
    expect(args.some((call) => call[0] === 'status')).toBe(false);
    expect(mocks.writeFile).not.toHaveBeenCalledWith(expect.stringContaining('.env.catalogo.local'), expect.anything(), expect.anything());
    expect(mocks.close).toHaveBeenCalledOnce();
    for (const call of mocks.spawn.mock.calls) {
      expect(call[2].env.DOCKER_HOST).toMatch(/^(npipe:|unix:)/);
      expect(call[2].env.DOCKER_CONTEXT).toBeUndefined();
    }
  });
  it('recusa arquivo env no runtime antes de qualquer subprocesso', async () => {
    mocks.readdir.mockResolvedValueOnce(['.env']);
    await expect(manageLocal('check')).rejects.toThrow('Arquivo de ambiente proibido');
    expect(mocks.spawn).not.toHaveBeenCalled();
  });

  it('aplica apenas migrations versionadas no runtime isolado depois de conferir loopback', async () => {
    mocks.readdir.mockImplementation(async (path) => String(path).replace(/\\/g, '/').includes('/supabase/migrations')
      ? ['20261028025147_catalogo_foundation.sql'] : []);
    mocks.spawn.mockImplementation((command, args) => {
      const child = new EventEmitter();
      child.stdout = new PassThrough();
      child.stderr = new PassThrough();
      queueMicrotask(() => {
        if (args[0] === 'ps') child.stdout.write('fixture-container');
        if (args[0] === 'inspect') child.stdout.write(JSON.stringify([
          { NetworkSettings: { Ports: { '5432/tcp': [{ HostIp: '127.0.0.1', HostPort: '15422' }],
            '8000/tcp': [{ HostIp: '127.0.0.1', HostPort: '15421' }] } } },
        ]));
        if (args[0] === 'status') child.stdout.write(JSON.stringify({
          DB_URL: 'postgresql://example:placeholder@127.0.0.1:15422/postgres',
          API_URL: 'http://127.0.0.1:15421', SERVICE_ROLE_KEY: 'placeholder-local-storage-key',
        }));
        child.emit('close', 0);
      });
      return child;
    });
    await manageLocal('migrate');
    expect(mocks.writeFile).toHaveBeenCalledWith(expect.stringContaining('/supabase/.temp/storage-version'), 'v1.84.19');
    const args = mocks.spawn.mock.calls.map((call) => call[1]);
    const migration = args.findIndex((call) => call[0] === 'migration');
    expect(migration).toBeGreaterThan(args.findIndex((call) => call[0] === 'inspect'));
    expect(args[migration]).toEqual(['migration', 'up', '--local', '--workdir', expect.stringContaining('runtime')]);
    expect(mocks.copyFile).toHaveBeenCalledWith(expect.any(URL), expect.stringContaining('20261028025147_catalogo_foundation.sql'));
    expect(mocks.close).toHaveBeenCalledOnce();
  });

  it('recusa migrations estranhas na fonte antes de abrir Docker', async () => {
    mocks.readdir.mockImplementation(async (path) => String(path).includes('migrations') ? ['unsafe.sql'] : []);
    await expect(manageLocal('migrate')).rejects.toThrow('migrations local inválido');
    expect(mocks.spawn).not.toHaveBeenCalled();
  });

  it('recusa servidor Storage anterior ao esquema persistido antes de acessar credenciais', async () => {
    mocks.spawn.mockImplementation((command, args) => {
      const child = new EventEmitter();
      child.stdout = new PassThrough();
      child.stderr = new PassThrough();
      queueMicrotask(() => {
        if (args[0] === 'ps') child.stdout.write('fixture-storage');
        if (args[0] === 'inspect') child.stdout.write(JSON.stringify([{
          Name: '/supabase_storage_we-electric-catalogo-local',
          Config: { Image: 'public.ecr.aws/supabase/storage-api:v1.35.3' },
          NetworkSettings: { Ports: {} },
        }]));
        child.emit('close', 0);
      });
      return child;
    });
    await expect(manageLocal('check')).rejects.toThrow('Storage local incompatível');
    expect(mocks.spawn.mock.calls.some((call) => call[1][0] === 'stop')).toBe(true);
    expect(mocks.spawn.mock.calls.some((call) => call[1][0] === 'status')).toBe(false);
  });
});
