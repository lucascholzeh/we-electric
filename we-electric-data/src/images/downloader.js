import fs from 'fs';
import os from 'os';
import path from 'path';

const MAX_REDIRECTS = 3;
const TIMEOUT_MS = 30_000;

export function getTempPath(slug) {
  return path.join(os.tmpdir(), `we-electric-${slug}-${Date.now()}.jpg`);
}

export async function downloadImage(url, destPath, redirectCount = 0) {
  if (redirectCount > MAX_REDIRECTS) throw new Error('Muitos redirecionamentos ao baixar imagem');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  let response;
  try {
    response = await fetch(url, { signal: controller.signal, redirect: 'manual' });
  } finally {
    clearTimeout(timer);
  }

  if (response.status >= 300 && response.status < 400) {
    const location = response.headers.get('location');
    if (!location) throw new Error('Redirecionamento sem Location header');
    return downloadImage(location, destPath, redirectCount + 1);
  }

  if (!response.ok) throw new Error(`Download falhou: ${response.status} ${url}`);

  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.startsWith('image/')) throw new Error(`Content-Type inesperado: ${contentType}`);

  const buffer = Buffer.from(await response.arrayBuffer());
  await fs.promises.writeFile(destPath, buffer);
}

export async function cleanup(filePath) {
  try {
    await fs.promises.unlink(filePath);
  } catch {
    // arquivo pode não existir se o download falhou antes de criar
  }
}
