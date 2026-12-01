import { readFile, stat } from 'node:fs/promises';
import { extractWorkbook, MAX_INPUT_BYTES } from './workbook.js';

const codes = new Set(['PARSER_VERSION', 'DOCUMENT_SIZE', 'WORKBOOK_FORMAT',
  'WORKBOOK_INVALID', 'WORKBOOK_LIMIT', 'OUTPUT_LIMIT']);
try {
  const path = '/input/document.xlsx';
  const info = await stat(path);
  if (!info.isFile() || info.size > MAX_INPUT_BYTES) throw Object.assign(new Error(), { code: 'DOCUMENT_SIZE' });
  const result = extractWorkbook(await readFile(path));
  process.stdout.write(JSON.stringify(result));
} catch (error) {
  process.stderr.write(JSON.stringify({ code: codes.has(error?.code) ? error.code : 'PARSER_FAILED' }));
  process.exitCode = 1;
}
