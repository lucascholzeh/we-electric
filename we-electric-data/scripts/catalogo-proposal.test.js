import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { readReviewProposalFile, readDocumentaryRegistrationFile } from './catalogo-local.mjs';
const directories = [];
afterEach(async () => { for (const dir of directories.splice(0)) await rm(dir, { recursive: true }); });
async function file(bytes) { const dir = await mkdtemp(join(tmpdir(), 'silver-proposal-')); directories.push(dir);
  const name = join(dir, 'proposal.json'); await writeFile(name, bytes); return name; }
describe('bounded proposal file reader', () => {
  it('accepts exactly 1 MiB and rejects 1 MiB plus one byte', async () => {
    expect((await readReviewProposalFile(await file(Buffer.alloc(1024 * 1024, 32)))).length).toBe(1024 * 1024);
    await expect(readReviewProposalFile(await file(Buffer.alloc(1024 * 1024 + 1, 32)))).rejects.toMatchObject({ code: 'INVALID_REVIEW_PROPOSAL' });
  });
  it('rejects malformed UTF-8 and accepts valid multibyte input', async () => {
    await expect(readReviewProposalFile(await file(Buffer.from([0xe2, 0x82])))).rejects.toThrow();
    expect(await readReviewProposalFile(await file(Buffer.from('{"reason":"revisão"}')))).toBe('{"reason":"revisão"}');
  });
  it('bounds documentary registration before parsing and rejects malformed UTF-8', async () => {
    await expect(readDocumentaryRegistrationFile(await file(Buffer.alloc(1024 * 1024 + 1, 32)))).rejects.toMatchObject({ code: 'DOCUMENTARY_MANIFEST_INVALID' });
    await expect(readDocumentaryRegistrationFile(await file(Buffer.from([0xff])))).rejects.toMatchObject({ code: 'DOCUMENTARY_MANIFEST_INVALID' });
    expect(await readDocumentaryRegistrationFile(await file(Buffer.from('{"manifest":{}}')))).toBe('{"manifest":{}}');
  });
});
