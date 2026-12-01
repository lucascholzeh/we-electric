#!/usr/bin/env node
// Set local mode before config imports: legacy .env must never be loaded.
process.env.WE_ENV = 'local';
try {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 2 || args[0] !== '--resume')) throw new Error('TRANSFER_INVALID_ARGUMENTS');
  const { config, databaseOptions, storageOptions } = await import('../src/config.js');
  const { PrivateLocalStorage } = await import('../src/catalogo/privateStorage.js');
  const { assertTransferSource, collectKnownSecrets } = await import('../src/catalogo/transfer/security.js');
  const { exportCatalog } = await import('../src/catalogo/transfer/export.js');
  const database = databaseOptions(config); const storageConfig = storageOptions(config);
  assertTransferSource({ ...database, ...storageConfig });
  const { default: pg } = await import('pg');
  const client = new pg.Client({ ...database, connectionTimeoutMillis: 5000 });
  await client.connect();
  try {
    const result = await exportCatalog({ client, storage: new PrivateLocalStorage(storageConfig), ...database,
      url: storageConfig.url, knownSecrets: collectKnownSecrets(process.env, database.connectionString),
      ...(args.length ? { id: args[1] } : {}) });
    console.log(JSON.stringify(result));
  } finally { await client.end(); }
} catch (error) {
  // Driver/HTTP/parser exceptions may carry credentials or source payloads.
  const code = /^TRANSFER_[A-Z_]+$/u.test(error?.code ?? error?.message ?? '') ? (error.code ?? error.message) : 'TRANSFER_FAILED';
  const diagnostic = error?.diagnostic;
  const safeDiagnostic = diagnostic && /^[a-f0-9-]{36}$/u.test(diagnostic.artifactId)
    && /^[a-z]+\/[a-z0-9.+-]+$/u.test(diagnostic.mediaType) && /^[a-z_]+$/u.test(diagnostic.patternClass)
    ? { artifactId: diagnostic.artifactId, mediaType: diagnostic.mediaType, patternClass: diagnostic.patternClass } : undefined;
  console.error(JSON.stringify({ status: 'failed', code, ...(safeDiagnostic ? { diagnostic: safeDiagnostic } : {}) })); process.exitCode = 1;
}
