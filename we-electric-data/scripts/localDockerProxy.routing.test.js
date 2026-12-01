import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ handler: undefined, server: undefined, request: vi.fn(), get: vi.fn(), connect: vi.fn() }));
vi.mock('node:net', () => ({ default: { connect: mocks.connect } }));
vi.mock('node:http', () => ({ default: {
  createServer: (handler) => {
    mocks.handler = handler;
    const server = new EventEmitter();
    mocks.server = server;
    server.listen = (options, callback) => callback();
    server.close = (callback) => callback();
    return server;
  },
  request: mocks.request,
  get: mocks.get,
} }));
vi.mock('node:fs/promises', () => ({ chmod: vi.fn() }));
import { openLocalDockerProxy } from './localDockerProxy.js';

const project = 'fixture-local';
const labels = { 'com.supabase.cli.project': project };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.request.mockImplementation(() => {
    const upstream = new EventEmitter();
    upstream.end = vi.fn();
    return upstream;
  });
});

async function send(path, body, headers = {}) {
  const request = new PassThrough();
  Object.assign(request, { method: 'POST', url: path, headers });
  request.end(typeof body === 'string' ? body : JSON.stringify(body));
  const response = { writeHead: vi.fn(), end: vi.fn(), destroy: vi.fn() };
  await mocks.handler(request, response);
  return response;
}

describe('recusa de pedidos sem atingir Docker', () => {
  it.each([
    '/v1.51/containers/create', '/v1.51/containers/existing/start',
    '/v1.51/containers/existing/exec', '/v1.51/exec/%61/start',
  ])('recusa upgrade %s antes de qualquer conexão', async (url) => {
    const proxy = await openLocalDockerProxy({ project, directory: '/fixture' });
    const socket = { destroy: vi.fn() };
    const handler = mocks.server.listeners('upgrade')[0];
    await handler({ method: 'POST', url }, socket, Buffer.alloc(0));
    expect(socket.destroy).toHaveBeenCalledOnce();
    expect(mocks.connect).not.toHaveBeenCalled();
    expect(mocks.get).not.toHaveBeenCalled();
    expect(mocks.request).not.toHaveBeenCalled();
    await proxy.close();
  });
  it.each([
    ['/v1.51/containers/create', '{invalido'],
    ['/v1.51/containers/create', { Labels: labels, HostConfig: { PublishAllPorts: true } }],
    ['/v1.51/containers/create', { Labels: { 'com.supabase.cli.project': 'other' } }],
    ['/v1.51/containers/create', { Labels: labels, HostConfig: { NetworkMode: 'host' } }],
    ['/v1.51/containers/%63reate', { Labels: labels }],
    ['//v1.51/containers/create', { Labels: labels }],
    ['/v1.51/../containers/create', { Labels: labels }],
  ])('recusa %s e não encaminha criação', async (path, body) => {
    const proxy = await openLocalDockerProxy({ project, directory: '/fixture' });
    const response = await send(path, body);
    expect(response.writeHead.mock.calls[0][0]).toBeGreaterThanOrEqual(400);
    expect(mocks.request).not.toHaveBeenCalled();
    await proxy.close();
  });

  it('reescreve bind e tamanho antes do único encaminhamento', async () => {
    const proxy = await openLocalDockerProxy({ project, directory: '/fixture' });
    await send('/v1.51/containers/create?name=fixture', { Labels: labels, HostConfig: {
      PortBindings: { '5432/tcp': [{ HostIp: '0.0.0.0', HostPort: '15422' }] },
    } });
    expect(mocks.request).toHaveBeenCalledOnce();
    const body = mocks.request.mock.results[0].value.end.mock.calls[0][0];
    expect(JSON.parse(body).HostConfig.PortBindings['5432/tcp'][0].HostIp).toBe('127.0.0.1');
    expect(mocks.request.mock.calls[0][0].headers['content-length']).toBe(String(body.length));
    expect(mocks.request.mock.calls[0][0]).toHaveProperty('socketPath');
    expect(mocks.request.mock.calls[0][0]).not.toHaveProperty('hostname');
    await proxy.close();
  });

  it('inspeciona e recusa start de container existente global sem encaminhar start', async () => {
    mocks.get.mockImplementation((options, callback) => {
      const result = new PassThrough();
      result.statusCode = 200;
      callback(result);
      queueMicrotask(() => result.end(JSON.stringify({ Config: { Labels: labels }, HostConfig: {
        PortBindings: { '5432/tcp': [{ HostIp: '0.0.0.0', HostPort: '15422' }] },
      } })));
      return new EventEmitter();
    });
    const proxy = await openLocalDockerProxy({ project, directory: '/fixture' });
    const response = await send('/v1.51/containers/existing/start', {});
    expect(mocks.get).toHaveBeenCalledOnce();
    expect(response.writeHead).toHaveBeenCalledWith(403, expect.anything());
    expect(mocks.request).not.toHaveBeenCalled();
    await proxy.close();
  });
  it.each(['normal', 'upgrade'])('recusa exec %s pertencente a container inseguro', async (mode) => {
    mocks.get.mockImplementation((options, callback) => {
      const result = new PassThrough();
      result.statusCode = 200;
      callback(result);
      const body = options.path.startsWith('/exec/') ? { ContainerID: 'abcd' } : {
        Config: { Labels: labels }, HostConfig: { PortBindings: { '5432/tcp': [{ HostIp: '0.0.0.0' }] } },
      };
      queueMicrotask(() => result.end(JSON.stringify(body)));
      return new EventEmitter();
    });
    const proxy = await openLocalDockerProxy({ project, directory: '/fixture' });
    if (mode === 'normal') {
      const response = await send('/v1.51/exec/1234/start', {});
      expect(response.writeHead).toHaveBeenCalledWith(403, expect.anything());
    } else {
      const socket = { destroy: vi.fn() };
      await mocks.server.listeners('upgrade')[0]({ method: 'POST', url: '/v1.51/exec/1234/start' }, socket, Buffer.alloc(0));
      expect(socket.destroy).toHaveBeenCalledOnce();
    }
    expect(mocks.get).toHaveBeenCalledTimes(2);
    expect(mocks.request).not.toHaveBeenCalled();
    expect(mocks.connect).not.toHaveBeenCalled();
    await proxy.close();
  });
});
