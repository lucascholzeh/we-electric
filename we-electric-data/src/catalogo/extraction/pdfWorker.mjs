import { readFile, stat } from 'node:fs/promises';
import { PDF_LIMITS } from './pdfSchema.js';

const codes = new Set(['PARSER_VERSION', 'DOCUMENT_SIZE', 'PDF_FORMAT', 'PDF_INVALID', 'PDF_ENCRYPTED',
  'PDF_PAGE_LIMIT', 'PDF_ITEM_LIMIT', 'OUTPUT_LIMIT']);
try {
  // PDF.js import-time rendering notices must not contaminate the JSON protocol.
  // Exceptions still become the explicit allowlisted diagnostic below.
  console.log = () => {};
  console.warn = () => {};
  const { extractPdf } = await import('./pdf.js');
  const path = '/input/document.pdf';
  const info = await stat(path);
  if (!info.isFile() || info.size === 0 || info.size > PDF_LIMITS.inputBytes) throw Object.assign(new Error(), { code: 'DOCUMENT_SIZE' });
  process.stdout.write(JSON.stringify(await extractPdf(await readFile(path))));
} catch (error) {
  process.stderr.write(JSON.stringify({ code: codes.has(error?.code) ? error.code : 'PARSER_FAILED' }));
  process.exitCode = 1;
}
