import { readFile } from 'node:fs/promises';
import { describe, it, expect } from 'vitest';
import { bydFixture } from './fixtures/byd.mjs';
import { canonicalJson, candidateHash } from '../src/catalogo/candidates/contract.js';

const migration = new URL('../supabase/migrations/20261119181715_catalogo_byd_silver.sql', import.meta.url);
describe('closed BYD SQL metadata agrees with the preserved host evidence', () => {
  it.each(['dolphin', 'king'])('pins all %s outcomes, field counts, block ordering and canonical hashes', async (name) => {
    const sql = await readFile(migration, 'utf8'), fixture = await bydFixture(name);
    const entries = JSON.parse(sql.match(/AS \$map\$ SELECT '(.*?)'::jsonb \$map\$/su)[1]);
    const entry = entries[fixture.layout.layoutId];
    const { candidates, ...report } = fixture.output;
    expect(entry).toEqual({ descriptorSha256: candidateHash(canonicalJson(fixture.layout)),
      canonicalResultSha256: candidateHash(canonicalJson(fixture.result)), originalSha256: candidateHash(fixture.objects.get(fixture.original.storage_path)),
      originalByteLength: Number(fixture.original.byte_length), extractionSha256: candidateHash(fixture.objects.get(fixture.extraction.storage_path)),
      extractionByteLength: Number(fixture.extraction.byte_length), outputSha256: candidateHash(canonicalJson(fixture.output)),
      reportSha256: candidateHash(canonicalJson(report)), candidateSha256: candidates.map((candidate) => candidateHash(canonicalJson(candidate))),
      blockIds: candidates.map((candidate) => candidate.locator.blockId), fieldCounts: candidates.map((candidate) => Object.keys(candidate.fields).length) });
  });
  it('preserves installed dispatcher implementations after removing only the new closed branch', async () => {
    const baseline = await readFile(new URL('../supabase/migrations/20261117184719_catalogo_manufacturer_pdf.sql', import.meta.url), 'utf8');
    const sql = await readFile(migration, 'utf8'), marker = 'CREATE OR REPLACE FUNCTION catalogo_ops.persist_candidate_batch(';
    const prior = baseline.slice(baseline.indexOf(marker), baseline.indexOf('REVOKE ALL ON FUNCTION catalogo_ops.silver_manufacturer_blocks()')).trim();
    let current = sql.slice(sql.indexOf(marker)).trim();
    current = current.replace(/ IF EXISTS\(SELECT 1 FROM bronze\.sources s WHERE s\.id=original\.source_id AND s\.source_key='byd'\)[\s\S]*?RETURN catalogo_ops\.persist_byd_candidate_batch\([^;]+;\n END IF;\n /u, ' ');
    current = current.replace(/ IF batch\.adapter_descriptor->>'name'='byd-manufacturer-pdf-candidates'[\s\S]*?RETURN catalogo_ops\.apply_byd_silver_review\([^;]+;\n END IF;\n /u, ' ');
    expect(current.replaceAll('\r\n', '\n')).toBe(prior.replaceAll('\r\n', '\n'));
    expect(sql).not.toMatch(/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}/u);
    expect(sql).not.toMatch(/ALTER FUNCTION[\s\S]*RENAME/u);
  });
});
