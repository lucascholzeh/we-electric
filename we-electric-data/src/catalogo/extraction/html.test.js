import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { decodeHtml, extractHtml } from './html.js';
import { HTML_LIMITS, validateHtmlResult } from './htmlSchema.js';

const extract = (html) => extractHtml(Buffer.from(html));
const slice = (html, record) => html.slice(record.locator.startOffset, record.locator.endOffset);
const fixture = '<!doctype html><base href="https://ignored.invalid/"><!--position--><p id="same" id="dropped" title="a &amp; b">  A &amp; \u{1f600}\n </p><p id="same">two</p><a href="../relative?x=1&amp;y=2">go</a><area href="javascript:alert(1)"><a href="data:text/html,hello">data</a><a href="#id">fragment</a><script>globalThis.__htmlExecuted=true;fetch("https://unreachable.invalid")</script><style>.a { color: red }</style><iframe src="https://unreachable.invalid" onload="throw 1"></iframe><template><b>template &amp; text</b></template><noscript><i>noscript</i></noscript>';

describe('offline HTML evidence', () => {
  it('preserves raw text/entities/attributes, repeated IDs, comments positions, inert resources and deterministic references', () => {
    const result = extract(fixture);
    expect(extract(fixture)).toEqual(result);
    expect(result.input).toEqual({ sha256: createHash('sha256').update(fixture).digest('hex'), byteLength: Buffer.byteLength(fixture) });
    const paragraphs = result.nodes.filter((node) => node.tag === 'p');
    expect(paragraphs).toHaveLength(2);
    expect(paragraphs.map((node) => node.attributes.find((a) => a.name === 'id').value)).toEqual(['same', 'same']);
    expect(paragraphs[0].attributes.map((attribute) => slice(fixture, attribute))).toEqual(['id="same"', 'title="a &amp; b"']);
    expect(slice(fixture, paragraphs[0])).toContain('id="dropped"');
    const text = result.nodes.find((node) => node.value?.includes('A &'));
    expect(text.value).toBe('  A & \u{1f600}\n ');
    expect(slice(fixture, text)).toBe('  A &amp; \u{1f600}\n ');
    expect(result.links.map((link) => link.href)).toEqual(['../relative?x=1&y=2', 'javascript:alert(1)', 'data:text/html,hello', '#id']);
    expect(globalThis.__htmlExecuted).toBeUndefined();
    const template = result.nodes.find((node) => node.tag === 'template');
    const bold = result.nodes.find((node) => node.tag === 'b');
    expect(bold.parent).toBe(template.index);
    expect(bold.path).toEqual([...template.path, 0, 0]);
    expect(result.nodes.find((node) => node.tag === 'i')).toBeDefined();
    for (const node of result.nodes) {
      if (node.locator) expect(slice(fixture, node).length).toBeGreaterThan(0);
      else expect(node.synthetic).toBe(true);
    }
  });
  it('retains BOM and UTF16 offsets with multibyte characters and emoji', () => {
    const html = '\ufeff<p>\u00e7\u{1f600}&amp;</p>';
    const result = extract(html);
    expect(result.document.textLength).toBe(html.length);
    expect(decodeHtml(Buffer.from(html))).toBe(html);
    const paragraph = result.nodes.find((node) => node.tag === 'p');
    expect(paragraph.locator.startOffset).toBe(1);
    expect(slice(html, paragraph)).toBe(html.slice(1));
    expect(result.nodes.filter((node) => node.type === 'text').map((node) => node.value)).toEqual(['\ufeff', '\u00e7\u{1f600}&']);
  });
  it.each([Buffer.from([0xc3, 0x28]), Buffer.from([0xff, 0xfe, 0x3c, 0]), Buffer.from([0xfe, 0xff, 0, 0x3c]),
    Buffer.from([0, 0, 0xfe, 0xff]), Buffer.from('<meta charset=windows-1252>'),
    Buffer.from('<meta http-equiv="Content-Type" content="text/html; charset=iso-8859-1">')])('rejects unsupported/invalid encoding', (bytes) => {
    expect(() => extractHtml(bytes)).toThrow('HTML_ENCODING');
  });
  it.each(['<meta charset=utf-8><p>ok', '<meta charset=UTF8><p>ok', '<p>without declaration'])('accepts explicit or implicit UTF8', (html) => {
    expect(extract(html).nodes.some((node) => node.value === 'ok' || node.value === 'without declaration')).toBe(true);
  });
  it('diagnoses empty input and whitespace', () => {
    expect(() => extractHtml(Buffer.alloc(0))).toThrow('DOCUMENT_SIZE');
    expect(() => extract(' \n\t')).toThrow('HTML_INVALID');
  });
  it('retains repaired DOM, implicit tbody, empty/nested tables and raw spans without grid expansion', () => {
    const html = '<table id=empty></table><table><thead><tr><th colspan=2>A<tr><th>B<th>C</thead><tbody><tr><td rowspan=2>one<table><tr><td>inner</table><td>two</table><p>open<div>repair';
    const result = extract(html);
    expect(result.tables).toHaveLength(3);
    expect(result.tables[0].rows).toEqual([]);
    expect(result.tables[1].rows.map((row) => row.cells.length)).toEqual([1, 2, 2]);
    expect(result.tables[2].rows.map((row) => row.cells.length)).toEqual([1]);
    const implicit = result.nodes.find((node) => node.tag === 'tbody' && node.synthetic);
    expect(implicit.locator).toBeNull();
    expect(result.nodes.filter((node) => node.tag === 'td').map((node) => node.attributes).flat().find((attribute) => attribute.name === 'rowspan').value).toBe('2');
  });
  it('preserves foreign namespaces and source attribute names', () => {
    const html = '<svg viewBox="0 0 1 1"><a href="plain" xlink:href="x">a</a><linearGradient gradientUnits=userSpaceOnUse></linearGradient></svg>';
    const result = extract(html);
    const anchor = result.nodes.find((node) => node.tag === 'a');
    expect(anchor.namespace).toBe('http://www.w3.org/2000/svg');
    expect(anchor.attributes.map(({ name, namespace, value }) => ({ name, namespace, value }))).toEqual([
      { name: 'href', namespace: null, value: 'plain' }, { name: 'href', namespace: 'http://www.w3.org/1999/xlink', value: 'x' },
    ]);
    expect(slice(html, anchor.attributes[1])).toBe('xlink:href="x"');
    expect(result.links).toEqual([{ node: anchor.index, href: 'plain' }]);
    expect(result.nodes.find((node) => node.tag === 'svg').attributes[0].name).toBe('viewBox');
    expect(result.nodes.find((node) => node.tag === 'linearGradient').attributes[0].name).toBe('gradientUnits');
    const reverse = extract('<svg><a xlink:href="x" href="plain">reverse</a></svg>');
    expect(reverse.links[0].href).toBe('plain');
    expect(reverse.nodes.find((node) => node.tag === 'a').attributes.map((attribute) => attribute.namespace))
      .toEqual(['http://www.w3.org/1999/xlink', null]);
  });
  it('preserves existing attributes when parse5 adopts duplicate html/body attributes', () => {
    const html = '<html lang=pt><head></head><body id=first><html lang=en><body id=second><p>x';
    const result = extract(html);
    expect(result.nodes.find((node) => node.tag === 'html').attributes[0].value).toBe('pt');
    expect(result.nodes.find((node) => node.tag === 'body').attributes[0].value).toBe('first');
  });
  it('retains foster-parented text and formatting reconstruction without inventing containment', () => {
    const html = '<p><b>one<i>two</b>three</i><table>outside<tr><td>inside</table>';
    const result = extract(html);
    expect(result.nodes.some((node) => node.value === 'outside')).toBe(true);
    expect(result.nodes.some((node) => node.value === 'three')).toBe(true);
    expect(result.tables[0].rows[0].cells).toHaveLength(1);
  });
  it('fails closed for merged attributes lacking parse5 source locations', () => {
    expect(() => extract('<html><head></head><body>x<html merged=yes><body other=yes>')).toThrow('HTML_INVALID');
  });
  it('enforces depth, visited comments, tables, attribute and incremental output budgets', () => {
    expect(() => extract('<div>'.repeat(HTML_LIMITS.depth + 1))).toThrow('HTML_LIMIT');
    expect(() => extract('<!--x-->'.repeat(HTML_LIMITS.visitedNodes))).toThrow('HTML_LIMIT');
    expect(() => extract('<table></table>'.repeat(HTML_LIMITS.tables + 1))).toThrow('HTML_LIMIT');
    const attributes = Array.from({ length: 100 }, (_, i) => `a${i}=x`).join(' ');
    expect(() => extract(`<span ${attributes}></span>`.repeat(2001))).toThrow('OUTPUT_LIMIT');
    expect(() => extract(`<p>${'\u0001'.repeat(6144)}</p>`.repeat(512))).toThrow('OUTPUT_LIMIT');
  }, 30_000);
});

describe('HTML host validation', () => {
  it('rejects false identities, offsets, paths, parents, references, extra keys and prototypes', () => {
    const source = extract('<p title=x>text</p><a href=x>x</a><table><tr><td>x</table>');
    const mutations = [
      (r) => { r.input.sha256 = 'a'.repeat(64); }, (r) => { r.input.byteLength++; },
      (r) => { r.parser.version = 'other'; }, (r) => { r.extra = true; },
      (r) => { r.nodes[0].extra = true; }, (r) => { r.nodes[1].index = 7; },
      (r) => { r.nodes[1].parent = 1; }, (r) => { r.nodes[1].parent = null; },
      (r) => { r.nodes[1].path = [0, 0, 0]; }, (r) => { r.nodes[1].path = [0]; },
      (r) => { r.nodes.find((node) => node.tag === 'p').locator.endOffset = Infinity; },
      (r) => { r.nodes.find((node) => node.tag === 'p').attributes[0].locator.startOffset = -1; },
      (r) => { r.nodes.find((node) => node.type === 'text').locator = null; },
      (r) => { r.links[0].node = 0; }, (r) => { r.links[0].href = 'forged'; },
      (r) => { r.tables[0].rows[0].cells[0].node = 0; }, (r) => { r.tables[0].rows[0].cells[0].type = 'th'; },
      (r) => { r.tables[0].rows = []; }, (r) => { r.links = []; },
      (r) => { r.document.textLength = 1; }, (r) => { r.document.offsetUnit = 'byte'; },
      (r) => { Object.setPrototypeOf(r.nodes[0], { inherited: true }); },
      (r) => { r.nodes[0][Symbol('extra')] = true; },
    ];
    for (const mutate of mutations) {
      const result = structuredClone(source); mutate(result);
      expect(() => validateHtmlResult(result, { ...source.input, textLength: source.document.textLength })).toThrow('PARSER_INVALID_RESULT');
    }
  });
});
