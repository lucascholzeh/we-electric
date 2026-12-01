import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { load } from 'cheerio';
import { adapter } from 'parse5-htmlparser2-tree-adapter';
import { HTML_VERSION, HTML_ADAPTER_VERSION, HTML_OPTIONS, HTML_LIMITS, htmlError, validateHtmlResult } from './htmlSchema.js';

const require = createRequire(import.meta.url);
const version = require('cheerio/package.json').version;
const adapterVersion = createRequire(import.meta.resolve('parse5-htmlparser2-tree-adapter'))('../package.json').version;
// The upstream domhandler adapter indexes attributes by local name and loses
// href when xlink:href is also present. Keep parse5's original attribute vector.
function evidenceAdapter() {
  const lists = new WeakMap();
  return { ...adapter,
    createElement(tag, namespace, attributes) {
      const element = adapter.createElement(tag, namespace, attributes);
      lists.set(element, attributes.map((attribute) => ({ ...attribute })));
      return element;
    },
    getAttrList(element) { return lists.get(element) ?? []; },
    adoptAttributes(element, attributes) {
      const existing = lists.get(element);
      for (const attribute of attributes) {
        if (!existing.some((candidate) => candidate.name === attribute.name && candidate.namespace === attribute.namespace)) existing.push({ ...attribute });
      }
      adapter.adoptAttributes(element, attributes);
    },
  };
}

export function decodeHtml(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length === 0 || bytes.length > HTML_LIMITS.inputBytes) throw htmlError('DOCUMENT_SIZE');
  let text;
  // ignoreBOM keeps U+FEFF in the reference string, so all offsets retain its position.
  try { text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); }
  catch { throw htmlError('HTML_ENCODING'); }
  if (/^\uFFFE|^\uFEFF\0|^\0\0\uFEFF/.test(text) || bytes.subarray(0, 2).equals(Buffer.from([0xff, 0xfe]))
    || bytes.subarray(0, 2).equals(Buffer.from([0xfe, 0xff])) || bytes.subarray(0, 4).equals(Buffer.from([0, 0, 0xfe, 0xff]))) throw htmlError('HTML_ENCODING');
  if (!text.trim()) throw htmlError('HTML_INVALID');
  return text;
}
const locator = (location) => location && Number.isSafeInteger(location.startOffset) && location.endOffset > location.startOffset
  ? { startOffset: location.startOffset, endOffset: location.endOffset } : null;

export function extractHtml(bytes) {
  if (version !== HTML_VERSION) throw htmlError('PARSER_VERSION');
  if (adapterVersion !== HTML_ADAPTER_VERSION) throw htmlError('PARSER_VERSION');
  const text = decodeHtml(bytes);
  let document;
  const treeAdapter = evidenceAdapter();
  try { document = load(text, { ...HTML_OPTIONS, treeAdapter }, true).root()[0]; }
  catch { throw htmlError('HTML_INVALID'); }
  const result = { schemaVersion: 1, parser: { name: 'cheerio', version: HTML_VERSION },
    input: { sha256: createHash('sha256').update(bytes).digest('hex'), byteLength: bytes.length },
    document: { encoding: 'utf-8', offsetUnit: 'utf16-code-unit', textLength: text.length }, nodes: [], links: [], tables: [] };
  let visited = 0;
  let attributes = 0;
  let cells = 0;
  let outputBytes = Buffer.byteLength(JSON.stringify(result));
  const add = (array, value) => {
    outputBytes += Buffer.byteLength(JSON.stringify(value)) + 1;
    if (outputBytes > HTML_LIMITS.outputBytes) throw htmlError('OUTPUT_LIMIT');
    array.push(value);
  };
  const stack = [{ dom: document, parent: null, path: [], table: null, row: null }];
  while (stack.length) {
    const entry = stack.pop();
    const { dom, path } = entry;
    if (++visited > HTML_LIMITS.visitedNodes || path.length > HTML_LIMITS.depth) throw htmlError('HTML_LIMIT');
    let { parent, table, row } = entry;
    if (['tag', 'script', 'style'].includes(dom.type)) {
      const location = locator(dom.sourceCodeLocation);
      const record = { index: result.nodes.length, parent, type: 'element', path, locator: location, synthetic: location === null,
        tag: dom.name, namespace: dom.namespace, attributes: [] };
      let attributeBytes = 0;
      for (const { name, value, prefix, namespace } of treeAdapter.getAttrList(dom)) {
        if (++attributes > HTML_LIMITS.attributes) throw htmlError('HTML_LIMIT');
        const lexicalName = (prefix ? `${prefix}:${name}` : name).toLowerCase();
        const attributeLocation = locator(dom.sourceCodeLocation?.attrs?.[lexicalName]);
        if (!attributeLocation) throw htmlError('HTML_INVALID');
        const attribute = { name, namespace: namespace ?? null, value, locator: attributeLocation };
        attributeBytes += Buffer.byteLength(JSON.stringify(attribute)) + 1;
        if (outputBytes + attributeBytes > HTML_LIMITS.outputBytes) throw htmlError('OUTPUT_LIMIT');
        record.attributes.push(attribute);
      }
      if (dom.name === 'meta') {
        const values = new Map(record.attributes.filter((attribute) => attribute.namespace === null).map((attribute) => [attribute.name, attribute.value]));
        const declared = values.get('charset');
        const content = values.get('http-equiv')?.toLowerCase() === 'content-type' ? values.get('content') : undefined;
        const contentCharset = content?.match(/charset\s*=\s*["']?\s*([^\s;"']+)/i)?.[1];
        if ([declared, contentCharset].some((encoding) => encoding !== undefined && !/^utf-?8$/i.test(encoding.trim()))) throw htmlError('HTML_ENCODING');
      }
      add(result.nodes, record);
      parent = record.index;
      if (['a', 'area'].includes(record.tag)) {
        const href = record.attributes.find((attribute) => attribute.name === 'href' && attribute.namespace === null);
        if (href) add(result.links, { node: record.index, href: href.value });
      }
      if (record.tag === 'table') {
        if (result.tables.length >= HTML_LIMITS.tables) throw htmlError('HTML_LIMIT');
        table = { node: record.index, rows: [] }; row = null; add(result.tables, table);
      } else if (record.tag === 'tr' && table) {
        row = { index: table.rows.length, node: record.index, cells: [] }; add(table.rows, row);
      } else if (['td', 'th'].includes(record.tag) && table && row) {
        if (++cells > HTML_LIMITS.cells) throw htmlError('HTML_LIMIT');
        add(row.cells, { index: row.cells.length, node: record.index, type: record.tag });
      }
    } else if (dom.type === 'text') {
      const location = locator(dom.sourceCodeLocation);
      if (!location) throw htmlError('HTML_INVALID');
      add(result.nodes, { index: result.nodes.length, parent, type: 'text', path, locator: location, value: dom.data });
    }
    // The parse5 adapter represents template content as a root child. Visit it,
    // retaining its path component and nearest emitted template ancestor.
    const children = dom.children ?? [];
    for (let i = children.length - 1; i >= 0; i--) stack.push({ dom: children[i], parent, path: [...path, i], table, row });
  }
  return validateHtmlResult(result, result.input);
}
