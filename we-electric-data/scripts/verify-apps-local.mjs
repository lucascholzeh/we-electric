import { once } from 'node:events';
import { fileURLToPath } from 'node:url';

process.env.WE_ENV = 'local';
const { startServer } = await import('../../BackEnd-WEElectric/src/server.js');
const { createServer } = await import('../../FrontEnd-WEElectric/node_modules/vite/dist/node/index.js');
const api = startServer();
let frontend;
try {
  await once(api, 'listening');
  frontend = await createServer({
    root: fileURLToPath(new URL('../../FrontEnd-WEElectric/', import.meta.url)),
    configFile: fileURLToPath(new URL('../../FrontEnd-WEElectric/vite.config.js', import.meta.url)),
    mode: 'catalogo-local',
  });
  await frontend.listen();
  const missing = await fetch('http://127.0.0.1:3000/api/catalogo-smoke-ausente');
  const news = await fetch('http://127.0.0.1:3000/api/v1/noticias');
  const home = await fetch('http://127.0.0.1:5173/');
  if (api.address().address !== '127.0.0.1' || frontend.httpServer.address().address !== '127.0.0.1') {
    throw new Error('Servidor fora de loopback');
  }
  if (missing.status !== 404 || news.status !== 503 || home.status !== 200) {
    throw new Error('Smoke HTTP local não atingiu respostas esperadas');
  }
  process.stdout.write(JSON.stringify({ apiHost: api.address().address, apiPort: api.address().port,
    missingRoute: missing.status, externalNewsBlocked: news.status,
    frontendHost: frontend.httpServer.address().address, frontendPort: frontend.httpServer.address().port,
    frontendHTTP: home.status }) + '\n');
} finally {
  await frontend?.close();
  api.closeAllConnections();
  await new Promise((resolve) => api.close(resolve));
}
