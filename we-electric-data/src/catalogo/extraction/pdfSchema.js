export const PDF_VERSION = '6.5.438';
export const PDF_LIMITS = Object.freeze({ inputBytes: 50 * 1024 * 1024, outputBytes: 16 * 1024 * 1024, pages: 500, items: 1_000_000 });
export const PDF_OPTIONS = Object.freeze({ isEvalSupported: false, useWasm: false, useWorkerFetch: false,
  disableFontFace: true, useSystemFonts: false, enableXfa: false, stopAtErrors: true,
  disableRange: true, disableStream: true, disableAutoFetch: true,
  isOffscreenCanvasSupported: false, isImageDecoderSupported: false });
export const PDF_TEXT_OPTIONS = Object.freeze({ disableNormalization: true, includeMarkedContent: false });

export function pdfError(code) { return Object.assign(new Error(code), { code }); }
function object(value, keys) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}
const finite = (value) => typeof value === 'number' && Number.isFinite(value);
const vector = (value, length) => Array.isArray(value) && value.length === length && value.every(finite);

// This validator deliberately has no PDF.js import: the host only handles JSON.
export function validatePdfResult(result, { sha256, byteLength }) {
  let count = 0;
  const valid = object(result, ['schemaVersion', 'parser', 'input', 'pages']) && result.schemaVersion === 1
    && object(result.parser, ['name', 'version']) && result.parser.name === 'pdfjs' && result.parser.version === PDF_VERSION
    && object(result.input, ['sha256', 'byteLength']) && result.input.sha256 === sha256 && result.input.byteLength === byteLength
    && Array.isArray(result.pages) && result.pages.length >= 1 && result.pages.length <= PDF_LIMITS.pages
    && result.pages.every((page, index) => object(page, ['pageNumber', 'view', 'rotate', 'userUnit', 'viewport', 'items'])
      && page.pageNumber === index + 1 && vector(page.view, 4) && page.view[2] > page.view[0] && page.view[3] > page.view[1]
      && [0, 90, 180, 270].includes(page.rotate) && finite(page.userUnit) && page.userUnit > 0
      && object(page.viewport, ['width', 'height', 'transform', 'scale', 'rotation'])
      && finite(page.viewport.width) && page.viewport.width > 0 && finite(page.viewport.height) && page.viewport.height > 0
      && vector(page.viewport.transform, 6) && page.viewport.scale === 1 && page.viewport.rotation === page.rotate
      && Array.isArray(page.items) && page.items.every((item, itemIndex) => ++count <= PDF_LIMITS.items
        && object(item, ['itemIndex', 'str', 'dir', 'transform', 'width', 'height', 'fontName', 'hasEOL'])
        && item.itemIndex === itemIndex && typeof item.str === 'string' && ['ltr', 'rtl', 'ttb'].includes(item.dir)
        && vector(item.transform, 6) && finite(item.width) && item.width >= 0 && finite(item.height) && item.height >= 0
        && typeof item.fontName === 'string' && typeof item.hasEOL === 'boolean'));
  if (!valid) throw pdfError('PARSER_INVALID_RESULT');
  if (Buffer.byteLength(JSON.stringify(result)) > PDF_LIMITS.outputBytes) throw pdfError('OUTPUT_LIMIT');
  return result;
}
