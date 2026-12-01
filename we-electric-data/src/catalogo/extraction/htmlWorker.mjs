import { readFile, stat } from 'node:fs/promises';
import { HTML_LIMITS, htmlError } from './htmlSchema.js';

const codes = new Set(['PARSER_VERSION', 'DOCUMENT_SIZE', 'HTML_ENCODING', 'HTML_LIMIT', 'HTML_INVALID', 'OUTPUT_LIMIT']);
try {
  const { extractHtml } = await import('./html.js');
  const path = '/input/document.html';
  const info = await stat(path);
  if (!info.isFile() || info.size === 0 || info.size > HTML_LIMITS.inputBytes) throw htmlError('DOCUMENT_SIZE');
  process.stdout.write(JSON.stringify(extractHtml(await readFile(path))));
} catch (error) {
  process.stderr.write(JSON.stringify({ code: codes.has(error?.code) ? error.code : 'PARSER_FAILED' }));
  process.exitCode = 1;
}
