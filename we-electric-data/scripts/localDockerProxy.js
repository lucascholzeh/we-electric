import http from 'node:http';
import net from 'node:net';
import { randomUUID } from 'node:crypto';
import { chmod } from 'node:fs/promises';
import { join } from 'node:path';

// Docker Desktop pode ignorar o default de bind da bridge. A publicação deve
// declarar o IP no pedido de criação, antes de o daemon iniciar o container.
export function restrictContainerCreate(configuration, project) {
  if (!configuration || typeof configuration !== 'object' || Array.isArray(configuration)) throw new Error('Configuração inválida');
  if (configuration.Labels?.['com.supabase.cli.project'] !== project) {
    throw new Error('Container não pertence ao projeto local autorizado');
  }
  const host = configuration.HostConfig ??= {};
  if (host.PublishAllPorts || /^(host|container:)/.test(host.NetworkMode || '')) throw new Error('Publicação ou rede proibida no catálogo local');
  for (const bindings of Object.values(host.PortBindings || {})) {
    if (!Array.isArray(bindings)) throw new Error('PortBindings inválido');
    for (const binding of bindings) binding.HostIp = '127.0.0.1';
  }
  return configuration;
}

export function assertExistingContainer(configuration, project) {
  if (configuration.Config?.Labels?.['com.supabase.cli.project'] !== project) throw new Error('Container fora do projeto local');
  const host = configuration.HostConfig || {};
  if (host.PublishAllPorts || /^(host|container:)/.test(host.NetworkMode || '')) throw new Error('Rede/publicação indevida');
  for (const bindings of Object.values(host.PortBindings || {})) {
    if (!Array.isArray(bindings) || bindings.some((binding) => binding.HostIp !== '127.0.0.1')) {
      throw new Error('Container existente publica fora de loopback');
    }
  }
}

export async function openLocalDockerProxy({ project, directory }) {
  const identifier = `we-catalogo-${randomUUID()}`;
  const socketPath = process.platform === 'win32'
    ? `\\\\.\\pipe\\${identifier}` : join(directory, `${identifier}.sock`);
  const upstreamPath = process.platform === 'win32'
    ? '\\\\.\\pipe\\dockerDesktopLinuxEngine' : '/var/run/docker.sock';
  const sockets = new Set();
  const track = (socket) => {
    if (sockets.has(socket)) return socket;
    sockets.add(socket);
    socket.once('close', () => sockets.delete(socket));
    return socket;
  };
  const reject = (response, status, message) => {
    response.writeHead(status, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ message }));
  };
  const inspectJson = (path) => new Promise((resolve, reject) => {
    const inspection = http.get({ socketPath: upstreamPath, path }, (result) => {
      const chunks = [];
      let bytes = 0;
      result.on('data', (chunk) => {
        bytes += chunk.length;
        if (bytes > 8 * 1024 * 1024) { result.destroy(); reject(new Error('Inspeção excedeu limite')); }
        else chunks.push(chunk);
      });
      result.on('end', () => {
        try {
          if (result.statusCode !== 200) throw new Error('Recurso não inspecionado');
          resolve(JSON.parse(Buffer.concat(chunks).toString()));
        } catch (error) { reject(error); }
      });
      result.on('error', reject);
    });
    inspection.on('socket', track);
    inspection.on('error', reject);
  });
  const authorizeExec = async (id) => {
    const execution = await inspectJson(`/exec/${id}/json`);
    if (!/^[a-f\d]+$/.test(execution.ContainerID || '')) throw new Error('Exec sem origem válida');
    assertExistingContainer(await inspectJson(`/containers/${execution.ContainerID}/json`), project);
  };
  const server = http.createServer(async (request, response) => {
    // Só caminhos relativos chegam ao socket local fixo; não há destino HTTP externo.
    const path = request.url?.split('?')[0];
    if (!path?.startsWith('/') || /%|\/\/|\/(?:\.|\.\.)(?:\/|$)/.test(path) || request.method === 'CONNECT') {
      reject(response, 400, 'Pedido Docker local inválido');
      return;
    }
    let body;
    const creating = request.method === 'POST' && /^\/(?:v[\d.]+\/)?containers\/create(?:\?|$)/.test(request.url);
    const starting = request.method === 'POST' && path.match(/^\/(?:v[\d.]+\/)?containers\/([^/]+)\/(?:start|restart|unpause|exec)$/);
    const executing = request.method === 'POST' && path.match(/^\/(?:v[\d.]+\/)?exec\/([a-f\d]+)\/start$/);
    if (executing) {
      try { await authorizeExec(executing[1]); }
      catch {
        reject(response, 403, 'Execução recusada pela fronteira local');
        return;
      }
    }
    if (starting) {
      try {
        const configuration = await inspectJson(`/containers/${starting[1]}/json`);
        assertExistingContainer(configuration, project);
      } catch {
        reject(response, 403, 'Inicialização de container recusada pela fronteira local');
        return;
      }
    }
    if (creating) {
      try {
        if (request.headers['content-encoding']) throw new Error('Corpo comprimido não permitido');
        const chunks = [];
        let bytes = 0;
        for await (const chunk of request) {
          bytes += chunk.length;
          if (bytes > 8 * 1024 * 1024) throw new Error('Pedido de criação excede limite');
          chunks.push(chunk);
        }
        body = Buffer.from(JSON.stringify(restrictContainerCreate(JSON.parse(Buffer.concat(chunks).toString()), project)));
      } catch {
        reject(response, 403, 'Criação de container recusada pela fronteira local');
        return;
      }
    }
    const headers = { ...request.headers };
    if (body) {
      delete headers['transfer-encoding'];
      headers['content-length'] = String(body.length);
    }
    const upstream = http.request({ socketPath: upstreamPath, method: request.method, path: request.url, headers }, (result) => {
      response.writeHead(result.statusCode, result.headers);
      result.pipe(response);
    });
    upstream.on('socket', track);
    upstream.on('error', () => {
      if (!response.headersSent) reject(response, 502, 'Docker Desktop local indisponível');
      else response.destroy();
    });
    request.once('aborted', () => upstream.destroy());
    if (body) upstream.end(body);
    else request.pipe(upstream);
  });
  // Docker exec usa upgrade/hijack para executar os healthchecks e SQL internos.
  server.on('upgrade', async (request, socket, head) => {
    const execution = request.method === 'POST' && request.url?.match(/^\/(?:v[\d.]+\/)?exec\/([a-f\d]+)\/start$/);
    if (!execution || head.length > 8 * 1024 * 1024) {
      socket.destroy();
      return;
    }
    try { await authorizeExec(execution[1]); }
    catch { socket.destroy(); return; }
    const upstream = track(net.connect(upstreamPath, () => {
      const headers = [];
      for (let index = 0; index < request.rawHeaders.length; index += 2) {
        headers.push(`${request.rawHeaders[index]}: ${request.rawHeaders[index + 1]}`);
      }
      upstream.write(`${request.method} ${request.url} HTTP/${request.httpVersion}\r\n${headers.join('\r\n')}\r\n\r\n`);
      if (head.length) upstream.write(head);
      socket.pipe(upstream).pipe(socket);
    }));
    upstream.on('error', () => socket.destroy());
    socket.on('error', () => upstream.destroy());
  });
  server.on('connection', track);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen({ path: socketPath, readableAll: false, writableAll: false }, resolve);
  });
  if (process.platform !== 'win32') await chmod(socketPath, 0o600);
  return {
    dockerHost: process.platform === 'win32' ? `npipe:////./pipe/${identifier}` : `unix://${socketPath}`,
    close: async () => {
      for (const socket of sockets) socket.destroy();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}
