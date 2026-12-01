import { open } from 'node:fs/promises';

// The CLI must create the migration; this authoring helper only fills it once.
export async function writeNumericMigration(file, sql) {
  const handle = await open(file, 'r+');
  try {
    const existing = await handle.readFile();
    const generated = Buffer.from(sql, 'utf8');
    if (existing.equals(generated)) return false;
    if (existing.length !== 0) throw new Error('NUMERIC_MIGRATION_IMMUTABLE');
    await handle.writeFile(generated);
    return true;
  } finally {
    await handle.close();
  }
}
