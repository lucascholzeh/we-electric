import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, readFile, rmdir, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { writeNumericMigration } from './catalogo-numeric-migration-file.mjs';

const fixtures = [];
afterEach(async () => {
  for (const { directory, file } of fixtures.splice(0)) {
    await rm(file, { force: true });
    await rmdir(directory);
  }
});

async function fixture(content) {
  const directory = await mkdtemp(join(tmpdir(), 'catalogo-numeric-migration-'));
  const file = join(directory, 'migration.sql');
  fixtures.push({ directory, file });
  await writeFile(file, content);
  return file;
}

describe('numeric migration authoring file guard', () => {
  it('fills an existing empty CLI-created migration with exact UTF-8 bytes', async () => {
    const file = await fixture('');
    const sql = '-- emissão\nSELECT 1;\n';
    expect(await writeNumericMigration(file, sql)).toBe(true);
    expect(await readFile(file)).toEqual(Buffer.from(sql, 'utf8'));
  });

  it('preserves identical content without writing the file', async () => {
    const sql = '-- immutable migration\nSELECT 1;\n';
    const file = await fixture(sql);
    await utimes(file, new Date('2020-01-01T00:00:00Z'), new Date('2020-01-01T00:00:00Z'));
    const before = await stat(file);
    expect(await writeNumericMigration(file, sql)).toBe(false);
    expect(await readFile(file, 'utf8')).toBe(sql);
    expect((await stat(file)).mtimeMs).toBe(before.mtimeMs);
  });

  it('refuses divergent nonempty content and preserves its bytes and modification time', async () => {
    const original = '-- installed migration\r\nSELECT 1;\r\n';
    const file = await fixture(original);
    await utimes(file, new Date('2020-01-01T00:00:00Z'), new Date('2020-01-01T00:00:00Z'));
    const before = await stat(file);
    await expect(writeNumericMigration(file, '-- regenerated migration\nSELECT 2;\n'))
      .rejects.toThrow('NUMERIC_MIGRATION_IMMUTABLE');
    expect(await readFile(file)).toEqual(Buffer.from(original));
    expect((await stat(file)).mtimeMs).toBe(before.mtimeMs);
  });
});
