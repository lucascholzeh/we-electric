import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { toyotaFixture } from './fixtures/toyota.mjs';
import { canonicalJson, candidateHash, uuidSchema } from '../src/catalogo/candidates/contract.js';
import { toyotaReferences } from '../src/catalogo/extraction/toyotaPdf.js';

const directory = new URL('../supabase/migrations/', import.meta.url);
const current = await readFile(new URL('20261120185411_catalogo_toyota_silver.sql', directory), 'utf8');
const paths = (refs) => [...new Set(refs.flatMap(({ pageNumber, itemIndexes }) =>
  itemIndexes.map((i) => `result.pages[${pageNumber - 1}].items[${i}]`)))];
const hash = (value) => candidateHash(canonicalJson(value));

describe('Toyota migration metadata', () => {
  it('uses the installed host UUID grammar and the complete ECMAScript trim whitespace set', () => {
    const uuidHelper = current.split('CREATE FUNCTION catalogo_ops.silver_toyota_uuid(')[1].split('$$;')[0];
    const pattern = new RegExp(uuidHelper.match(/\n '([^']+)'\n/u)[1]);
    const values = ['00000000-0000-0000-0000-000000000000','ffffffff-ffff-ffff-ffff-ffffffffffff',
      'FFFFFFFF-FFFF-FFFF-FFFF-FFFFFFFFFFFF','11111111-1111-4111-8111-111111111111\n',
      '11111111111141118111111111111111','{11111111-1111-4111-8111-111111111111}'];
    for (const version of '0123456789abcdef') for (const variant of '0789abcf') values.push(`11111111-1111-${version}111-${variant}111-111111111111`);
    for (const value of values) expect(value.length === 36 && pattern.test(value)).toBe(uuidSchema.safeParse(value).success);
    const escaped = current.match(/btrim\(value#>>'\{\}',U&'([^']+)'\)/u)[1];
    const sqlWhitespace = new Set([...escaped.replace(/\\([0-9A-F]{4})/gu, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))]);
    const jsWhitespace = new Set();
    for (let code = 0; code <= 0xffff; code++) if (String.fromCodePoint(code).trim() === '') jsWhitespace.add(String.fromCodePoint(code));
    expect(sqlWhitespace).toEqual(jsWhitespace);
  });
  it('pins four candidates, 32 mappings and every identity, field and context locator', async () => {
    const f = await toyotaFixture(), { candidates, ...report } = f.output;
    const entry = JSON.parse(current.split('$json$')[1]);
    expect(entry).toMatchObject({ descriptorSha256: hash(f.layout), canonicalResultSha256: hash(f.result),
      reportSha256: hash(report), outputSha256: hash(f.output), candidateSha256: candidates.map(hash) });
    expect(entry.blocks).toHaveLength(4);
    for (const [i, block] of entry.blocks.entries()) {
      const joint = f.layout.blocks[i].jointIdentity;
      expect(block.blockId).toBe(candidates[i].locator.blockId);
      expect(block.identityPaths).toEqual(Object.fromEntries(Object.entries(joint.evidence)
        .map(([key, refs]) => [key, paths(toyotaReferences(refs))])));
      const fields = Object.entries(candidates[i].fields).filter(([, field]) => field.promotion === 'numeric');
      expect(fields).toHaveLength(8);
      expect(block.numeric).toEqual(Object.fromEntries(fields.map(([key, field]) => [key, { domain: field.domain,
        valuePaths: paths(field.evidence), contextPaths: Object.fromEntries(Object.entries(field.contextEvidence)
          .map(([name, refs]) => [name, paths(refs)])) }])));
    }
  });
  it('preserves the two installed dispatchers except for their Toyota branches', async () => {
    const previous = await readFile(new URL('20261119181715_catalogo_byd_silver.sql', directory), 'utf8');
    const existing = (sql) => sql.slice(sql.indexOf('CREATE OR REPLACE FUNCTION catalogo_ops.persist_candidate_batch('))
      .replaceAll('\r\n', '\n').replace(/\n\s*\n/gu, '\n').trim();
    const priorDispatch = existing(current).replace(/ IF (?:EXISTS\(SELECT 1 FROM bronze\.sources s WHERE s\.id=original\.source_id AND s\.source_key='toyota'\)[^\n]+|req->>'policyVersion'='toyota-technical-pdf-v1') THEN\n +RETURN catalogo_ops\.(?:persist_toyota_candidate_batch|apply_toyota_silver_review)\([^;]+;\n END IF;\n/gu, '');
    expect(priorDispatch).toBe(existing(previous));
    expect(current).not.toMatch(/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}/u);
  });
});
