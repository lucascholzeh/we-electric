import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('pdfjs-dist/legacy/build/pdf.mjs', () => ({ getDocument: vi.fn(), version: '6.5.438' }));
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { extractPdf } from './pdf.js';
import { PDF_LIMITS, PDF_OPTIONS, PDF_TEXT_OPTIONS, validatePdfResult } from './pdfSchema.js';
import { syntheticPdf } from '../../../scripts/fixtures/pdf.mjs';

const bytes = syntheticPdf();
const item = { str: '  zero 0 / km/le\u00a0', dir: 'rtl', transform: [12, 0, 0, 12, 40, 250], width: 93.5, height: 12, fontName: 'g_d0_f1', hasEOL: true };
function setup({ pages = 1, permissions = null, error } = {}) {
  const page = { view: [10, 20, 290, 380], rotate: 90, userUnit: 2,
    getViewport: vi.fn(() => ({ width: 720, height: 560, transform: [0, 2, 2, 0, -40, -20], scale: 1, rotation: 90 })),
    getTextContent: vi.fn(async () => ({ items: [structuredClone(item)] })), cleanup: vi.fn() };
  const document = { numPages: pages, getPage: vi.fn(async () => page), getPermissions: vi.fn(async () => permissions) };
  const loading = { promise: error ? Promise.reject(error) : Promise.resolve(document), destroy: vi.fn(async () => {}) };
  getDocument.mockReturnValue(loading);
  return { page, document, loading };
}
beforeEach(() => { vi.clearAllMocks(); });

describe('raw PDF extraction', () => {
  it('preserves every text item exactly, its order and page geometry without inferring units', async () => {
    const { page, document, loading } = setup({ pages: 2 });
    const result = await extractPdf(bytes);
    expect(result.pages).toHaveLength(2);
    expect(result.pages[0]).toEqual({ pageNumber: 1, view: [10, 20, 290, 380], rotate: 90, userUnit: 2,
      viewport: { width: 720, height: 560, transform: [0, 2, 2, 0, -40, -20], scale: 1, rotation: 90 }, items: [{ itemIndex: 0, ...item }] });
    expect(document.getPage.mock.calls).toEqual([[1], [2]]);
    expect(getDocument.mock.calls[0][0]).toMatchObject(PDF_OPTIONS);
    expect(getDocument.mock.calls[0][0].data).toBeInstanceOf(Uint8Array);
    expect(getDocument.mock.calls[0][0]).not.toHaveProperty('url');
    expect(page.getTextContent).toHaveBeenCalledWith(PDF_TEXT_OPTIONS);
    expect(loading.destroy).toHaveBeenCalled();
    expect(validatePdfResult(result, result.input)).toBe(result);
  });
  it('rejects bad header/size before invoking PDF.js', async () => {
    for (const input of [undefined, Buffer.alloc(0), Buffer.alloc(PDF_LIMITS.inputBytes + 1)]) await expect(extractPdf(input)).rejects.toMatchObject({ code: 'DOCUMENT_SIZE' });
    await expect(extractPdf(Buffer.from('other'))).rejects.toMatchObject({ code: 'PDF_FORMAT' });
    expect(getDocument).not.toHaveBeenCalled();
  });
  it('rejects encrypted, corrupt and over-limit documents with explicit bounded codes', async () => {
    for (const [config, code] of [[{ permissions: [4] }, 'PDF_ENCRYPTED'], [{ error: { name: 'PasswordException' } }, 'PDF_ENCRYPTED'],
      [{ error: new Error('arbitrary content') }, 'PDF_INVALID'], [{ pages: 501 }, 'PDF_PAGE_LIMIT']]) {
      const { loading, document } = setup(config);
      await expect(extractPdf(bytes)).rejects.toMatchObject({ code });
      expect(document.getPage).not.toHaveBeenCalled(); expect(loading.destroy).toHaveBeenCalled();
    }
  });
  it('rejects unknown keys, invalid order/coordinates, missing EOL, changed input/version and excess output', async () => {
    setup(); const result = await extractPdf(bytes);
    for (const mutate of [(r) => { r.extra = true; }, (r) => { r.pages[0].pageNumber = 2; },
      (r) => { r.pages[0].items[0].transform[0] = Infinity; }, (r) => { delete r.pages[0].items[0].hasEOL; },
      (r) => { r.pages[0].items[0].itemIndex = 1; }, (r) => { r.input.sha256 = 'wrong'; },
      (r) => { r.parser.version = 'old'; }]) {
      const changed = structuredClone(result); mutate(changed);
      expect(() => validatePdfResult(changed, result.input)).toThrow('PARSER_INVALID_RESULT');
    }
    result.pages[0].items[0].str = 'x'.repeat(PDF_LIMITS.outputBytes);
    expect(() => validatePdfResult(result, result.input)).toThrow('OUTPUT_LIMIT');
  });
});
