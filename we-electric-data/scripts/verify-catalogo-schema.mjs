// Integração exclusiva no Supabase local. Toda fixture é sintética e revertida.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
process.env.WE_ENV = 'local';
const { databaseOptions } = await import('../src/config.js');
const { default: pg } = await import('pg');
const pool = new pg.Pool({ ...databaseOptions(), max: 1 });
const client = await pool.connect();
const checks = [];

async function rejects(sql, values = [], expected = /./) {
  await client.query('SAVEPOINT expected_failure');
  let failure;
  try { await client.query(sql, values); } catch (error) { failure = error; }
  await client.query('ROLLBACK TO SAVEPOINT expected_failure');
  assert.ok(failure, 'SQL deveria rejeitar operação inválida');
  assert.match(failure.message, expected);
}

async function scalar(sql, values = []) {
  const { rows } = await client.query(sql, values);
  return Object.values(rows[0])[0];
}

async function transaction(name, body) {
  await client.query('BEGIN');
  try {
    await body();
    checks.push(name);
  } finally { await client.query('ROLLBACK'); }
}

async function asRole(role, body) {
  assert.ok(['anon', 'authenticated', 'catalogo_api', 'catalogo_ingest', 'catalogo_reviewer', 'catalogo_publisher'].includes(role));
  await client.query(`SET LOCAL ROLE ${role}`);
  try { await body(); } finally { await client.query('RESET ROLE'); }
}

async function verifyIntegrity() {
  // PostgreSQL 17 does not give SET membership to a CREATEROLE creator.
  // Grant only inside this rolled-back fixture transaction.
  await client.query('GRANT catalogo_api, catalogo_ingest, catalogo_reviewer, catalogo_publisher TO CURRENT_USER WITH SET TRUE');
  const source = await scalar("INSERT INTO bronze.sources(source_key,kind,name) VALUES ('schema-fixture','manufacturer','Fabricante fixture') RETURNING id");
  const artifact = await scalar(`INSERT INTO bronze.artifacts(source_id,kind,sha256,storage_path,media_type,byte_length,usage_terms)
    VALUES ($1,'original',$2,'fixture/original.html','text/html',1,'Fixture sintética') RETURNING id`, [source, 'a'.repeat(64)]);
  await client.query(`INSERT INTO bronze.artifacts(source_id,kind,sha256,storage_path,media_type,byte_length,usage_terms)
    VALUES ($1,'original',$2,'fixture/other-acquisition.html','text/html',1,'Fixture sintética')`, [source, 'a'.repeat(64)]);
  assert.equal(await scalar('SELECT count(*)::int FROM bronze.artifacts WHERE sha256=$1', ['a'.repeat(64)]), 2);
  const evidence = await scalar("INSERT INTO bronze.evidence(artifact_id,locator_kind,locator) VALUES ($1,'excerpt','Ficha, linha 1') RETURNING id", [artifact]);
  for (const locator of ['', '   ', 'https://fixture.invalid/spec']) {
    await rejects("INSERT INTO bronze.evidence(artifact_id,locator_kind,locator) VALUES ($1,'excerpt',$2)", [artifact, locator]);
  }
  await rejects(`INSERT INTO bronze.artifacts(source_id,kind,parent_id,sha256,storage_path,media_type,byte_length,usage_terms)
    VALUES ($1,'derived',$2,$3,'fixture/orphan','text/plain',1,'Fixture')`, [source, randomUUID(), 'b'.repeat(64)]);
  const cycleA = randomUUID(); const cycleB = randomUUID();
  await rejects(`INSERT INTO bronze.artifacts(id,source_id,kind,parent_id,sha256,storage_path,media_type,byte_length,usage_terms)
    VALUES ($1,$3,'derived',$2,$4,'fixture/cycle-a','text/plain',1,'Fixture'),
      ($2,$3,'derived',$1,$4,'fixture/cycle-b','text/plain',1,'Fixture')`, [cycleA, cycleB, source, 'b'.repeat(64)]);
  await rejects("UPDATE bronze.artifacts SET source_url='https://fixture.invalid' WHERE id=$1", [artifact]);
  const vehicleIds = [];
  for (let index = 0; index < 2; index++) {
    const id = await scalar("INSERT INTO silver.subjects(kind) VALUES ('vehicle') RETURNING id");
    vehicleIds.push(id);
    await client.query("INSERT INTO silver.vehicles(id,version_name) VALUES ($1,'Mesmo nome desconhecido')", [id]);
  }
  assert.equal(await scalar("SELECT count(*)::int FROM silver.vehicles WHERE version_name='Mesmo nome desconhecido' AND model_year IS NULL AND transmission IS NULL"), 2);
  await client.query("UPDATE silver.vehicles SET model_year=2010,manufacture_year=2009,resolution_state='resolved',identity_evidence_id=$2 WHERE id=$1", [vehicleIds[0], evidence]);
  await client.query("UPDATE silver.vehicles SET model_year=2011,resolution_state='resolved',identity_evidence_id=$2 WHERE id=$1", [vehicleIds[1], evidence]);
  for (let index = 0; index < 2; index++) await client.query(`INSERT INTO silver.external_identifiers(subject_id,namespace,external_id,scope)
    VALUES ($1,'fixture-fipe','same-code',$2)`, [vehicleIds[index], { model_year: 2010 + index }]);
  assert.equal(await scalar("SELECT count(*)::int FROM silver.external_identifiers WHERE namespace='fixture-fipe'"), 2);
  await rejects("INSERT INTO silver.vehicles(id) VALUES ($1)", [randomUUID()]);
  const context = await scalar("INSERT INTO silver.contexts(unit,fuel,cycle,mode,scenario) VALUES ('km/L','gasoline','PBE','fuel','city') RETURNING id");
  const otherContext = await scalar("INSERT INTO silver.contexts(unit,fuel,cycle,mode,scenario) VALUES ('km/L','ethanol','PBE','fuel','city') RETURNING id");
  const observation = await scalar(`INSERT INTO silver.observations(subject_id,field,context_id,state,original_value,normalized_value,evidence_id)
    VALUES ($1,'consumption',$2,'confirmed','12','12',$3) RETURNING id`, [vehicleIds[0], context, evidence]);
  await rejects(`INSERT INTO silver.observations(subject_id,field,context_id,state,original_value,normalized_value,evidence_id,supersedes_id,correction_reason)
    VALUES ($1,'consumption',$2,'confirmed','13','13',$3,$4,'Correção fixture')`, [vehicleIds[0], otherContext, evidence, observation]);
  await rejects(`INSERT INTO silver.observations(subject_id,field,context_id,state,original_value,normalized_value,evidence_id,supersedes_id,correction_reason)
    VALUES ($1,'consumption',$2,'confirmed','13','13',$3,$4,'Correção fixture')`, [vehicleIds[1], context, evidence, observation]);
  const correction = await scalar(`INSERT INTO silver.observations(subject_id,field,context_id,state,original_value,normalized_value,evidence_id,supersedes_id,correction_reason)
    VALUES ($1,'consumption',$2,'confirmed','13','13',$3,$4,'Correção fixture') RETURNING id`, [vehicleIds[0], context, evidence, observation]);
  await rejects('DELETE FROM silver.observations WHERE id=$1', [observation]);
  await rejects("UPDATE silver.observations SET normalized_value='999' WHERE id=$1", [correction]);
  const obsA = randomUUID(); const obsB = randomUUID();
  await rejects(`INSERT INTO silver.observations(id,subject_id,field,context_id,state,original_value,normalized_value,evidence_id,supersedes_id,correction_reason)
    VALUES ($1,$3,'cycle-test',$4,'confirmed','1','1',$5,$2,'Fixture'),($2,$3,'cycle-test',$4,'confirmed','1','1',$5,$1,'Fixture')`, [obsA, obsB, vehicleIds[0], context, evidence]);
  const legacyArtifact = await scalar(`INSERT INTO bronze.artifacts(source_id,kind,sha256,storage_path,media_type,byte_length,usage_terms)
    VALUES ($1,'legacy_snapshot',$2,'fixture/legacy.json','application/json',1,'Fixture') RETURNING id`, [source, 'c'.repeat(64)]);
  const legacyEvidence = await scalar("INSERT INTO bronze.evidence(artifact_id,locator_kind,locator) VALUES ($1,'legacy_row','cars:1') RETURNING id", [legacyArtifact]);
  await rejects("UPDATE silver.vehicles SET identity_evidence_id=$2 WHERE id=$1", [vehicleIds[0], legacyEvidence]);
  await rejects(`INSERT INTO silver.external_identifiers(subject_id,namespace,external_id,scope,evidence_id,resolution_state)
    VALUES ($1,'legacy-test','1','{"model_year":2010}',$2,'resolved')`, [vehicleIds[0], legacyEvidence]);
  const external = await scalar(`INSERT INTO silver.external_identifiers(subject_id,namespace,external_id,scope,evidence_id)
    VALUES ($1,'legacy-test','1','{"model_year":2010}',$2) RETURNING id`, [vehicleIds[0], legacyEvidence]);
  await rejects("UPDATE silver.external_identifiers SET resolution_state='resolved' WHERE id=$1", [external]);
  const derivedLegacy = await scalar(`INSERT INTO bronze.artifacts(source_id,kind,parent_id,sha256,storage_path,media_type,byte_length,usage_terms)
    VALUES ($1,'derived',$2,$3,'fixture/derived-legacy.txt','text/plain',1,'Fixture') RETURNING id`, [source, legacyArtifact, 'd'.repeat(64)]);
  const derivedEvidence = await scalar("INSERT INTO bronze.evidence(artifact_id,locator_kind,locator) VALUES ($1,'excerpt','linha 1') RETURNING id", [derivedLegacy]);
  await rejects(`INSERT INTO silver.observations(subject_id,field,context_id,state,original_value,normalized_value,evidence_id)
    VALUES ($1,'seats',$2,'confirmed','5','5',$3)`, [vehicleIds[0], context, derivedEvidence]);
  await rejects(`INSERT INTO silver.observations(subject_id,field,context_id,state,original_value,normalized_value,evidence_id)
    VALUES ($1,'seats',$2,'confirmed','5','5',$3)`, [vehicleIds[0], context, legacyEvidence]);
  const revision = await scalar("INSERT INTO gold.revisions(description) VALUES ('Revisão fixture') RETURNING id");
  const emptyRevision = await scalar("INSERT INTO gold.revisions(description) VALUES ('Parcial fixture') RETURNING id");
  await rejects('SELECT catalogo_ops.activate_revision($1,$2)', [emptyRevision, 'Ainda parcial']);
  await client.query('INSERT INTO gold.vehicles(revision_id,vehicle_id) VALUES ($1,$2)', [revision, vehicleIds[0]]);
  const valueSql = `INSERT INTO gold.values(revision_id,vehicle_id,subject_id,field,context_id,observation_id,state)
    VALUES ($1,$2,$3,$4,$5,$6,$7)`;
  await rejects(valueSql, [revision, vehicleIds[0], vehicleIds[1], 'consumption', context, observation, 'confirmed']);
  await rejects(valueSql, [revision, vehicleIds[0], vehicleIds[0], 'wrong-field', context, observation, 'confirmed']);
  await rejects(valueSql, [revision, vehicleIds[0], vehicleIds[0], 'consumption', otherContext, observation, 'confirmed']);
  await rejects(valueSql, [revision, vehicleIds[0], vehicleIds[0], 'consumption', context, observation, 'missing']);
  await client.query(valueSql, [revision, vehicleIds[0], vehicleIds[0], 'consumption', context, observation, 'confirmed']);
  assert.equal(await scalar('SELECT normalized_value FROM gold.values WHERE revision_id=$1', [revision]), 12);
  await asRole('catalogo_api', async () => { assert.equal(await scalar('SELECT count(*)::int FROM gold.vehicles'), 0); });
  await asRole('catalogo_reviewer', async () => { await client.query('SELECT catalogo_ops.validate_revision($1,$2)', [revision, 'Fixture validada']); });
  await asRole('catalogo_publisher', async () => { await client.query('SELECT catalogo_ops.activate_revision($1,$2)', [revision, 'Fixture publicada']); });
  await rejects("UPDATE gold.values SET normalized_value='999' WHERE revision_id=$1", [revision]);
  await rejects("UPDATE gold.revisions SET description='alterada' WHERE id=$1", [revision]);
  await rejects('DELETE FROM gold.vehicles WHERE revision_id=$1', [revision]);
  assert.equal(await scalar('SELECT revision_id FROM gold.active_revision'), revision);
  for (const role of ['anon', 'authenticated', 'catalogo_api']) await asRole(role, async () => {
    for (const schema of ['bronze', 'silver', 'catalogo_ops']) await rejects(`SELECT * FROM ${schema}.${schema === 'bronze' ? 'artifacts' : schema === 'silver' ? 'observations' : 'runs'}`);
    await rejects('SELECT catalogo_ops.activate_revision($1,$2)', [emptyRevision, 'Sem autorização']);
  });
  await asRole('catalogo_api', async () => {
    assert.equal(await scalar('SELECT count(*)::int FROM gold.vehicles'), 1);
    assert.equal(await scalar('SELECT count(*)::int FROM gold.revisions'), 1);
    await rejects("INSERT INTO gold.revisions(description) VALUES ('indevida')");
    await rejects('UPDATE gold.active_revision SET revision_id=$1', [emptyRevision]);
    await rejects('CREATE TABLE gold.intrusion(id integer)');
  });
  await asRole('catalogo_ingest', async () => { await rejects('SELECT * FROM gold.vehicles'); });
  assert.equal(await scalar("SELECT public FROM storage.buckets WHERE id='catalogo-artifacts'"), false);
  // Fences must remain effective even with broad policies from another app.
  await client.query('CREATE POLICY fixture_broad_buckets ON storage.buckets FOR ALL TO authenticated USING (true) WITH CHECK (true)');
  await client.query('CREATE POLICY fixture_broad_objects ON storage.objects FOR ALL TO authenticated USING (true) WITH CHECK (true)');
  await client.query("INSERT INTO storage.objects(bucket_id,name) VALUES ('catalogo-artifacts','fixture-private.txt')");
  for (const role of ['anon', 'authenticated']) await asRole(role, async () => {
    // Supabase may revoke table grants too; either denial or zero visible rows is safe.
    if (await scalar("SELECT has_table_privilege(current_user,'storage.objects','SELECT')")) assert.equal(await scalar("SELECT count(*)::int FROM storage.objects WHERE bucket_id='catalogo-artifacts'"), 0);
    else await rejects('SELECT * FROM storage.objects');
    if (await scalar("SELECT has_table_privilege(current_user,'storage.buckets','SELECT')")) assert.equal(await scalar("SELECT count(*)::int FROM storage.buckets WHERE id='catalogo-artifacts'"), 0);
    else await rejects('SELECT * FROM storage.buckets');
    await rejects("INSERT INTO storage.objects(bucket_id,name) VALUES ('catalogo-artifacts','unauthorized.txt')");
  });
  checks.push('fk-context-cycles-identities-immutability-roles-storage');
}

try {
  const migrationDir = new URL('../supabase/migrations/', import.meta.url);
  const names = (await readdir(migrationDir)).filter((name) => /^\d{14}_[a-z0-9_]+\.sql$/.test(name)).sort();
  assert.ok(names.length, 'Migration versionada ausente');
  const sql = (await Promise.all(names.map((name) => readFile(new URL(name, migrationDir), 'utf8')))).join('\n');
  assert.ok(sql.trim(), 'Migration vazia');
  const installed = await scalar("SELECT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'bronze')");
  const applied = installed ? new Set((await client.query('SELECT version FROM supabase_migrations.schema_migrations')).rows.map((row) => row.version)) : new Set();
  await transaction(installed ? 'installed-schema-integrity' : 'migration-on-empty-database', async () => {
    if (!installed) await client.query(sql);
    else for (const name of names) {
      if (!applied.has(name.slice(0,14))) await client.query(await readFile(new URL(name,migrationDir),'utf8'));
    }
    await verifyIntegrity();
  });
  process.stdout.write(JSON.stringify({ target: 'local', installed, checks }) + '\n');
} finally {
  client.release();
  await pool.end();
}
