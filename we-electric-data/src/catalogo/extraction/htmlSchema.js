export const HTML_VERSION = '1.2.0';
export const HTML_CONTRACT_VERSION = 1;
export const HTML_VALIDATOR_VERSION = 1;
export const HTML_ADAPTER_VERSION = '7.1.0';
export const HTML_OPTIONS = Object.freeze({ scriptingEnabled: false, sourceCodeLocationInfo: true,
  treeAdapter: 'parse5-htmlparser2-preserve-attributes-v1', treeAdapterVersion: HTML_ADAPTER_VERSION });
export const HTML_LIMITS = Object.freeze({ inputBytes: 50 * 1024 * 1024, outputBytes: 16 * 1024 * 1024,
  visitedNodes: 100_000, depth: 256, attributes: 200_000, tables: 500, cells: 100_000 });
export const htmlError = (code) => Object.assign(new Error(code), { code });
const integer = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
const string = (value) => typeof value === 'string';
function object(value, keys) {
  return value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype
    && Reflect.ownKeys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key)
      && Object.getOwnPropertyDescriptor(value, key)?.get === undefined);
}
const array = (value, max) => Array.isArray(value) && Object.getPrototypeOf(value) === Array.prototype && value.length <= max
  && Object.keys(value).length === value.length && Object.getOwnPropertySymbols(value).length === 0;
const prefix = (a, b) => a.length < b.length && a.every((part, i) => part === b[i]);
function range(value, length) {
  return object(value, ['startOffset', 'endOffset']) && integer(value.startOffset, 0, length - 1)
    && integer(value.endOffset, value.startOffset + 1, length);
}

// This boundary imports no DOM parser. Only strict JSON and structural references cross it.
export function validateHtmlResult(result, { sha256, byteLength, textLength }) {
  const invalid = () => { throw htmlError('PARSER_INVALID_RESULT'); };
  if (!object(result, ['schemaVersion', 'parser', 'input', 'document', 'nodes', 'links', 'tables'])
    || result.schemaVersion !== HTML_CONTRACT_VERSION || !object(result.parser, ['name', 'version'])
    || result.parser.name !== 'cheerio' || result.parser.version !== HTML_VERSION
    || !object(result.input, ['sha256', 'byteLength']) || !/^[a-f0-9]{64}$/.test(sha256)
    || result.input.sha256 !== sha256 || result.input.byteLength !== byteLength
    || !integer(byteLength, 1, HTML_LIMITS.inputBytes)
    || !object(result.document, ['encoding', 'offsetUnit', 'textLength'])
    || result.document.encoding !== 'utf-8' || result.document.offsetUnit !== 'utf16-code-unit'
    || !integer(result.document.textLength, 1, byteLength)
    || (textLength !== undefined && result.document.textLength !== textLength)
    || !array(result.nodes, HTML_LIMITS.visitedNodes - 1) || result.nodes.length === 0
    || !array(result.links, HTML_LIMITS.visitedNodes) || !array(result.tables, HTML_LIMITS.tables)) invalid();
  const { nodes } = result;
  const length = result.document.textLength;
  const paths = new Set();
  let attributes = 0;
  let lastPath;
  const ancestors = [];
  let fragments = 0;
  for (const [index, node] of nodes.entries()) {
    const element = node?.type === 'element';
    if (!object(node, element ? ['index', 'parent', 'type', 'path', 'locator', 'synthetic', 'tag', 'namespace', 'attributes']
      : ['index', 'parent', 'type', 'path', 'locator', 'value']) || node.index !== index
      || !['element', 'text'].includes(node.type) || !array(node.path, HTML_LIMITS.depth)
      || node.path.length === 0 || !node.path.every((part) => integer(part, 0, HTML_LIMITS.visitedNodes))
      || (node.parent !== null && !integer(node.parent, 0, index - 1))) invalid();
    const key = node.path.join('/');
    if (paths.has(key)) invalid();
    paths.add(key);
    if (lastPath) {
      let i = 0;
      while (i < Math.min(lastPath.length, node.path.length) && lastPath[i] === node.path[i]) i++;
      if (i === node.path.length || (i < lastPath.length && lastPath[i] >= node.path[i])) invalid();
    }
    lastPath = node.path;
    while (ancestors.length && !prefix(ancestors.at(-1).path, node.path)) ancestors.pop();
    if (node.parent !== (ancestors.at(-1)?.index ?? null)) invalid();
    if (node.parent === null) { if (node.path.length !== 1) invalid(); }
    else {
      const parent = nodes[node.parent];
      if (parent.type !== 'element' || !prefix(parent.path, node.path)) invalid();
      const tail = node.path.slice(parent.path.length);
      if (tail.length !== 1 && !(parent.tag === 'template' && parent.namespace === 'http://www.w3.org/1999/xhtml'
        && tail.length === 2 && tail[0] === 0)) invalid();
    }
    if (element) {
      if (!string(node.tag) || !node.tag || !string(node.namespace) || !node.namespace
        || typeof node.synthetic !== 'boolean' || (node.synthetic ? node.locator !== null : !range(node.locator, length))
        || !array(node.attributes, HTML_LIMITS.attributes)) invalid();
      const names = new Set();
      for (const attribute of node.attributes) {
        if (++attributes > HTML_LIMITS.attributes || !object(attribute, ['name', 'namespace', 'value', 'locator'])
          || !string(attribute.name) || !attribute.name || !(attribute.namespace === null || string(attribute.namespace))
          || !string(attribute.value) || !range(attribute.locator, length) || node.locator === null
          || attribute.locator.startOffset < node.locator.startOffset || attribute.locator.endOffset > node.locator.endOffset) invalid();
        const name = JSON.stringify([attribute.namespace, attribute.name]);
        if (names.has(name)) invalid();
        names.add(name);
      }
      if (node.tag === 'template' && node.namespace === 'http://www.w3.org/1999/xhtml') fragments++;
      ancestors.push(node);
    } else if (!string(node.value) || !node.value || !range(node.locator, length)) invalid();
  }
  // Gaps count comments/doctype and the document root even though they are not emitted.
  const positions = new Map();
  for (const node of nodes) {
    let parent = '';
    for (const part of node.path) {
      positions.set(parent, Math.max(positions.get(parent) ?? 0, part + 1));
      parent += `${parent ? '/' : ''}${part}`;
    }
  }
  const minimumVisited = 1 + [...positions.values()].reduce((sum, count) => sum + count, 0);
  if (minimumVisited > HTML_LIMITS.visitedNodes || nodes.length + fragments + 1 > HTML_LIMITS.visitedNodes) invalid();
  const expectedLinks = nodes.filter((node) => node.type === 'element' && ['a', 'area'].includes(node.tag)
    && node.attributes.some((attribute) => attribute.name === 'href' && attribute.namespace === null));
  if (result.links.length !== expectedLinks.length) invalid();
  for (const [i, link] of result.links.entries()) {
    const node = expectedLinks[i];
    if (!object(link, ['node', 'href']) || link.node !== node.index
      || link.href !== node.attributes.find((attribute) => attribute.name === 'href' && attribute.namespace === null).value) invalid();
  }
  const expectedTables = nodes.filter((node) => node.type === 'element' && node.tag === 'table');
  if (result.tables.length !== expectedTables.length) invalid();
  const nearest = (node, tags) => {
    let parent = node.parent;
    while (parent !== null) { if (tags.includes(nodes[parent].tag)) return parent; parent = nodes[parent].parent; }
    return null;
  };
  let cells = 0;
  const rowsByTable = new Map();
  const cellsByRow = new Map();
  for (const node of nodes) {
    if (node.type !== 'element') continue;
    if (node.tag === 'tr') {
      const table = nearest(node, ['table']);
      if (table !== null) { if (!rowsByTable.has(table)) rowsByTable.set(table, []); rowsByTable.get(table).push(node); }
    } else if (['th', 'td'].includes(node.tag)) {
      const row = nearest(node, ['tr']);
      if (row !== null && nearest(node, ['table']) === nearest(nodes[row], ['table'])) {
        if (!cellsByRow.has(row)) cellsByRow.set(row, []); cellsByRow.get(row).push(node);
      }
    }
  }
  for (const [i, table] of result.tables.entries()) {
    const tableNode = expectedTables[i];
    if (!object(table, ['node', 'rows']) || table.node !== tableNode.index || !array(table.rows, HTML_LIMITS.visitedNodes)) invalid();
    const expectedRows = rowsByTable.get(table.node) ?? [];
    if (table.rows.length !== expectedRows.length) invalid();
    for (const [rowIndex, row] of table.rows.entries()) {
      if (!object(row, ['index', 'node', 'cells']) || row.index !== rowIndex || row.node !== expectedRows[rowIndex].index
        || !array(row.cells, HTML_LIMITS.cells)) invalid();
      const expectedCells = cellsByRow.get(row.node) ?? [];
      if (row.cells.length !== expectedCells.length) invalid();
      for (const [cellIndex, cell] of row.cells.entries()) {
        if (++cells > HTML_LIMITS.cells || !object(cell, ['index', 'node', 'type']) || cell.index !== cellIndex
          || cell.node !== expectedCells[cellIndex].index || cell.type !== expectedCells[cellIndex].tag) invalid();
      }
    }
  }
  if (Buffer.byteLength(JSON.stringify(result)) > HTML_LIMITS.outputBytes) throw htmlError('OUTPUT_LIMIT');
  return result;
}
