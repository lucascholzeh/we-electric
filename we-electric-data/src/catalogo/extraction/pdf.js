import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { getDocument, version } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { PDF_VERSION, PDF_LIMITS, PDF_OPTIONS, PDF_TEXT_OPTIONS, pdfError, validatePdfResult } from './pdfSchema.js';

// Import and call this module only inside the restricted parser container.
// No viewer, rendering, annotation actions, scripting API or OCR is invoked.
export async function extractPdf(bytes) {
  if (version !== PDF_VERSION) throw pdfError('PARSER_VERSION');
  if (!Buffer.isBuffer(bytes) || bytes.length === 0 || bytes.length > PDF_LIMITS.inputBytes) throw pdfError('DOCUMENT_SIZE');
  if (bytes.subarray(0, 5).toString('ascii') !== '%PDF-') throw pdfError('PDF_FORMAT');
  const input = { sha256: createHash('sha256').update(bytes).digest('hex'), byteLength: bytes.length };
  const asset = (directory) => fileURLToPath(new URL(`./node_modules/pdfjs-dist/${directory}/`, import.meta.url));
  const loading = getDocument({ data: new Uint8Array(bytes), ...PDF_OPTIONS, verbosity: 0,
    cMapUrl: asset('cmaps'), cMapPacked: true, standardFontDataUrl: asset('standard_fonts') });
  let encrypted = false;
  loading.onPassword = () => { encrypted = true; void loading.destroy().catch(() => {}); };
  try {
    const document = await loading.promise;
    // Even an encrypted document with an empty user password is refused.
    if (await document.getPermissions() !== null) throw pdfError('PDF_ENCRYPTED');
    if (!Number.isSafeInteger(document.numPages) || document.numPages < 1 || document.numPages > PDF_LIMITS.pages) throw pdfError('PDF_PAGE_LIMIT');
    const result = { schemaVersion: 1, parser: { name: 'pdfjs', version }, input, pages: [] };
    let itemCount = 0;
    let outputBytes = Buffer.byteLength(JSON.stringify(result));
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent(PDF_TEXT_OPTIONS);
      itemCount += content.items.length;
      if (itemCount > PDF_LIMITS.items) throw pdfError('PDF_ITEM_LIMIT');
      const raw = { pageNumber, view: [...page.view], rotate: page.rotate, userUnit: page.userUnit,
        viewport: { width: viewport.width, height: viewport.height, transform: [...viewport.transform], scale: viewport.scale, rotation: viewport.rotation },
        items: content.items.map((item, itemIndex) => ({ itemIndex, str: item.str, dir: item.dir,
          transform: item.transform, width: item.width, height: item.height, fontName: item.fontName, hasEOL: item.hasEOL })) };
      outputBytes += Buffer.byteLength(JSON.stringify(raw)) + 1;
      if (outputBytes > PDF_LIMITS.outputBytes) throw pdfError('OUTPUT_LIMIT');
      result.pages.push(raw);
      page.cleanup();
    }
    return validatePdfResult(result, input);
  } catch (error) {
    if (encrypted || error?.name === 'PasswordException') throw pdfError('PDF_ENCRYPTED');
    if (['PDF_ENCRYPTED', 'PDF_PAGE_LIMIT', 'PDF_ITEM_LIMIT', 'OUTPUT_LIMIT'].includes(error?.code)) throw error;
    throw pdfError('PDF_INVALID');
  } finally { await loading.destroy(); }
}
