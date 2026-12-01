// Principal is read-only; migration 19 and fixtures run only in disposable DBs.
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import pg from 'pg';
import { LOCAL_DATABASE_URL, assertLocalUrl } from '../src/localSafety.js';
import { LOCAL_ROLES_FILE, LOCAL_PUBLISHER_FILE, LOCAL_API_FILE } from '../src/catalogo/localRoles.js';

process.env.WE_ENV = 'local';

const target = new URL(assertLocalUrl(LOCAL_DATABASE_URL, 'DATABASE_URL'));
assert.equal(target.port, '15422'); assert.equal(target.pathname, '/postgres');
const admin = new pg.Client({ connectionString: target.href, options: '-c default_transaction_read_only=on', connectionTimeoutMillis: 5000 });
const management = new pg.Client({ connectionString: new URL('/template1', target).href, connectionTimeoutMillis: 5000 });
const directory = new URL('../supabase/migrations/', import.meta.url);
const names = (await readdir(directory)).filter(n => /^\d{14}_[a-z0-9_]+\.sql$/u.test(n)).sort();
assert.equal(names.length, 19); assert.match(names.at(-1), /_catalogo_api_identifiers\.sql$/u);
const hash = value => createHash('sha256').update(value).digest('hex');
const hashes = await Promise.all(names.map(async n => hash(await readFile(new URL(n, directory)))));
const scalar = async (client, sql, args = []) => Object.values((await client.query(sql, args)).rows[0])[0];
const quote = name => { assert.match(name, /^[a-z_][a-z_0-9]*$/u); return `"${name}"`; };
const databases = [], connections = [], checks = [], publicationRoles = [];
const login = `catalogo_api_verify_${randomBytes(8).toString('hex')}`;
const password = randomBytes(32).toString('hex');
const evidence = new URL(`../../.catalogo-local/api-access/verification-${new Date().toISOString().replaceAll(/[:.]/gu, '-')}-${randomBytes(4).toString('hex')}.json`, import.meta.url);
const check = async (name, callback) => { await callback(); checks.push(name); console.log(`PASS ${name}`); };
const originalFetch = globalThis.fetch;
let forbiddenCalls = 0, loginCreated = false, before, failure, tables, httpResult;
globalThis.fetch = async () => { forbiddenCalls++; throw Error('External calls forbidden'); };

async function principalState() {
  const credentials = {};
  for (const [kind, file] of [['roles', LOCAL_ROLES_FILE], ['publisher', LOCAL_PUBLISHER_FILE], ['api', LOCAL_API_FILE]]) {
    try { credentials[kind] = hash(await readFile(file)); }
    catch (error) { if (error.code !== 'ENOENT') throw error; credentials[kind] = null; }
  }
  return {
    migrations: (await admin.query('SELECT version FROM supabase_migrations.schema_migrations ORDER BY version')).rows,
    publication: (await admin.query('SELECT revision_id,publication_id FROM gold.active_revision WHERE singleton')).rows,
    counts: (await admin.query('SELECT (SELECT count(*)::int FROM gold.vehicles) AS vehicles,(SELECT count(*)::int FROM gold.values) AS facts')).rows,
    roles: (await admin.query(`SELECT r.rolname,r.rolsuper,r.rolinherit,r.rolcanlogin,r.rolbypassrls,r.rolconfig,
      encode(sha256(convert_to(coalesce(a.rolpassword,''),'UTF8')),'hex') AS credential_sha256
      FROM pg_roles r JOIN pg_authid a ON a.oid=r.oid ORDER BY r.rolname`)).rows,
    memberships: (await admin.query('SELECT roleid,member,grantor,admin_option,inherit_option,set_option FROM pg_auth_members ORDER BY roleid,member,grantor')).rows,
    credentials,
  };
}
async function migrate(db, name) {
  let sql = await readFile(new URL(name, directory), 'utf8');
  if (name.endsWith('_catalogo_foundation.sql')) sql = sql.replace(/DO \$\$[\s\S]*?END \$\$;/u, '-- Existing unchanged cluster roles.');
  await db.query('BEGIN');
  try { await db.query(sql); await db.query('COMMIT'); }
  catch (error) { await db.query('ROLLBACK'); throw error; }
}
async function disposable(mode, count) {
  const name = `catalogo_api_${mode}_${randomBytes(6).toString('hex')}`;
  assert.match(name, /^catalogo_api_(clean|upgrade)_[a-f0-9]{12}$/u);
  await management.query(`CREATE DATABASE ${quote(name)}`); databases.push(name);
  const url = new URL(target); url.pathname = `/${name}`;
  const db = new pg.Client({ connectionString: url.href }); await db.connect(); connections.push(db);
  await db.query(`CREATE SCHEMA storage; CREATE TABLE storage.buckets(id text PRIMARY KEY,name text NOT NULL,public boolean,file_size_limit bigint);
    CREATE TABLE storage.objects(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),bucket_id text REFERENCES storage.buckets,name text);
    ALTER TABLE storage.buckets ENABLE ROW LEVEL SECURITY; ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY`);
  for (const migration of names.slice(0, count)) await migrate(db, migration);
  return { db, name };
}
async function restore(db) {
  await admin.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY'); await db.query('BEGIN');
  try {
    await db.query("SET LOCAL session_replication_role='replica'");
    for (const table of tables) {
      assert.match(table, /^(bronze|silver|gold|catalogo_ops)\.[a-z_0-9]+$/u);
      const columns = (await db.query("SELECT attname FROM pg_attribute WHERE attrelid=$1::regclass AND attnum>0 AND NOT attisdropped AND attgenerated='' ORDER BY attnum", [table])).rows.map(r => quote(r.attname)).join(',');
      const rows = (await admin.query(`SELECT to_jsonb(t)::text AS value FROM ${table} t`)).rows;
      await db.query(`DELETE FROM ${table}`);
      for (let i = 0; i < rows.length; i += 100) {
        await db.query(`INSERT INTO ${table}(${columns}) OVERRIDING SYSTEM VALUE SELECT ${columns} FROM jsonb_populate_recordset(NULL::${table},$1::jsonb)`,
          ['[' + rows.slice(i, i + 100).map(r => r.value).join(',') + ']']);
      }
    }
    await admin.query('COMMIT'); await db.query('COMMIT');
  } catch (error) { await admin.query('ROLLBACK'); await db.query('ROLLBACK'); throw error; }
}
async function api(database) {
  const url = new URL(target); url.pathname = `/${database}`; url.username = login; url.password = password;
  const client = new pg.Client({ connectionString: url.href, options: '-c role=catalogo_api' });
  await client.connect(); connections.push(client);
  assert.equal(await scalar(client, 'SELECT session_user'), login);
  assert.equal(await scalar(client, 'SELECT current_user'), 'catalogo_api');
  return client;
}
async function destinationState(db) {
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  try {
    const state = {};
    for (const table of tables) {
      assert.match(table, /^(bronze|silver|gold|catalogo_ops)\.[a-z_0-9]+$/u);
      state[table] = (await db.query(`SELECT count(*)::int AS count,
        encode(sha256(convert_to(coalesce(string_agg(digest,'' ORDER BY digest),''),'UTF8')),'hex') AS sha256
        FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS digest FROM ${table} t) hashes`)).rows[0];
    }
    await db.query('COMMIT'); return state;
  } catch (error) { await db.query('ROLLBACK'); throw error; }
}
async function publicationRole(kind) {
  const name = `catalogo_api_verify_${kind}_${randomBytes(8).toString('hex')}`;
  const secret = randomBytes(32).toString('hex');
  await management.query(`CREATE ROLE ${quote(name)} LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '${secret}'`);
  publicationRoles.push(name);
  await management.query(`GRANT catalogo_${kind} TO ${quote(name)} WITH ADMIN FALSE, INHERIT FALSE, SET TRUE`);
  return { name, secret };
}
async function publicationTransaction(db, role, kind, callback) {
  const url = new URL(target); url.pathname = `/${db.connectionParameters.database}`;
  url.username = role.name; url.password = role.secret;
  const client = new pg.Client({ connectionString: url.href, options: `-c role=catalogo_${kind}`, connectionTimeoutMillis: 5000 });
  try {
    await client.connect();
    await client.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
    try {
      const result = await callback(client); await client.query('COMMIT'); return result;
    } catch (error) { await client.query('ROLLBACK'); throw error; }
  } finally { await client.end(); }
}

try {
  await admin.connect(); await management.connect(); before = await principalState();
  assert.equal(before.migrations.length, 18);
  assert.equal(before.publication[0]?.revision_id, '73c4e4d6-0228-4d99-a506-ff03c39b8871');
  tables = (await admin.query("SELECT schemaname||'.'||tablename AS name FROM pg_tables WHERE schemaname IN ('bronze','silver','gold','catalogo_ops') ORDER BY schemaname,tablename")).rows.map(r => r.name);
  await management.query(`CREATE ROLE ${quote(login)} LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '${password}'`); loginCreated = true;
  await management.query(`GRANT catalogo_api TO ${quote(login)} WITH ADMIN FALSE, INHERIT FALSE, SET TRUE`);
  const clean = await disposable('clean', 19), cleanApi = await api(clean.name);
  await check('clean19-refuses-unpublished-and-unknown-revisions', async () => {
    await assert.rejects(cleanApi.query('SELECT * FROM gold.read_identifiers()'), /GOLD_NO_ACTIVE_REVISION/u);
    await assert.rejects(cleanApi.query('SELECT * FROM gold.read_identifiers($1)', [randomUUID()]), /GOLD_REVISION_UNAVAILABLE/u);
  });
  const upgrade = await disposable('upgrade', 18); await restore(upgrade.db);
  const baseline = (await upgrade.db.query('SELECT * FROM gold.read_vehicles()')).rows;
  const comparableValues = rows => rows.map(({ evaluated_at: _evaluated, expires_at: _expires, ...value }) => value)
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  const baselineValues = comparableValues((await upgrade.db.query('SELECT * FROM gold.read_values()')).rows);
  assert.equal(baseline.length, 4);
  await migrate(upgrade.db, names.at(-1));
  const reader = await api(upgrade.name), db = upgrade.db;
  await check('upgrade18-preserves-published-gold-and-closes-all-other-access', async () => {
    assert.deepEqual((await reader.query('SELECT * FROM gold.read_vehicles()')).rows.map(r => r.vehicle_id), baseline.map(r => r.vehicle_id));
    assert.deepEqual(comparableValues((await reader.query('SELECT * FROM gold.read_values()')).rows), baselineValues);
    assert.equal(await scalar(reader, 'SELECT count(*)::int FROM gold.read_values()'), 32);
    for (const sql of ['SELECT * FROM silver.legacy_map', 'SELECT * FROM silver.external_identifiers', 'SELECT * FROM gold.vehicles',
      'SELECT * FROM gold.manifests', "INSERT INTO gold.revisions(description) VALUES('forbidden')", 'SET ROLE catalogo_reviewer', 'SET ROLE catalogo_publisher',
      "SELECT catalogo_ops.build_gold_revision('forbidden','forbidden')", "SELECT catalogo_ops.activate_revision('forbidden',NULL,NULL,'forbidden')"]) {
      await assert.rejects(reader.query(sql), { code: '42501' });
    }
    const privileged = await scalar(db, `SELECT count(*)::int FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname IN ('bronze','silver','gold','catalogo_ops') AND c.relkind IN ('r','p','v','m')
      AND (has_table_privilege('catalogo_api',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'))`);
    assert.equal(privileged, 0);
    for (const role of ['anon','authenticated','service_role','catalogo_ingest','catalogo_reviewer','catalogo_publisher']) {
      assert.equal(await scalar(db, "SELECT has_function_privilege($1,'gold.read_identifiers(uuid)','EXECUTE')", [role]), false);
    }
  });
  await check('real-http-v2-v1-readonly-pagination-and-publication-pinning', async () => {
    // Import only after selecting local mode, so the backend never reads .env.
    const { verifyCatalogoHttp } = await import('../../BackEnd-WEElectric/scripts/verify-catalogo-api.mjs');
    const url = new URL(target); url.pathname = `/${upgrade.name}`; url.username = login; url.password = password;
    const pool = new pg.Pool({ connectionString: url.href, max: 2, connectionTimeoutMillis: 5000 }); connections.push(pool);
    const reviewer = await publicationRole('reviewer'), publisher = await publicationRole('publisher');
    httpResult = await verifyCatalogoHttp({ pool, state: () => destinationState(db), publish: async (oldRevision) => {
      const active = (await db.query('SELECT revision_id,publication_id FROM gold.active_revision WHERE singleton')).rows[0];
      assert.equal(active.revision_id, oldRevision);
      const built = await publicationTransaction(db, reviewer, 'reviewer', async (writer) => {
        const result = await scalar(writer, 'SELECT catalogo_ops.build_gold_revision($1,$2)', [randomUUID(), 'Disposable HTTP publication B']);
        assert.equal(result.vehicles, 4); assert.equal(result.values, 32);
        await writer.query('SELECT catalogo_ops.validate_revision($1,$2)', [result.revisionId, 'Disposable HTTP publication B validation']);
        return result;
      });
      const published = await publicationTransaction(db, publisher, 'publisher', (writer) =>
        scalar(writer, 'SELECT catalogo_ops.activate_revision($1,$2,$3,$4)', [randomUUID(), built.revisionId, active.publication_id, 'Disposable HTTP publication B activation']));
      assert.equal(published.revisionId, built.revisionId);
      return built.revisionId;
    } });
  });
  const [a, b, c] = baseline, id = `same-exact-id-${randomUUID()}`;
  await check('legacy-origins-and-external-collisions-remain-exact-and-explicit', async () => {
    const run = await scalar(db, "INSERT INTO catalogo_ops.runs(operation,idempotency_key) VALUES('legacy_baseline',$1) RETURNING id", [randomUUID()]);
    const capture = await scalar(db, 'INSERT INTO bronze.legacy_captures(capture_key,run_id) VALUES($1,$2) RETURNING id', [randomUUID(), run]);
    for (const [origin, vehicle] of [['cars', a.vehicle_id], ['combustion_vehicles', b.vehicle_id]]) {
      const snapshot = await scalar(db, "INSERT INTO bronze.legacy_snapshots(capture_id,origin,legacy_id,raw,sha256) VALUES($1,$2,$3,'{}',$4) RETURNING id", [capture, origin, id, 'a'.repeat(64)]);
      await db.query('INSERT INTO silver.legacy_map(origin,legacy_id,vehicle_id,first_snapshot_id) VALUES($1,$2,$3,$4)', [origin, id, vehicle, snapshot]);
    }
    for (const vehicle of [a, b]) await db.query(`INSERT INTO silver.external_identifiers(subject_id,namespace,external_id,scope,evidence_id,resolution_state)
      VALUES($1,'fipe',$2,'{"modelYear":2026}',$3,'resolved')`, [vehicle.vehicle_id, id, vehicle.provenance_id]);
    await db.query(`INSERT INTO silver.external_identifiers(subject_id,namespace,external_id,scope)
      VALUES($1,'pending',$2,'{"modelYear":2026}')`, [c.vehicle_id, id]);
    await db.query(`INSERT INTO silver.external_identifiers(subject_id,namespace,external_id,scope,evidence_id,resolution_state)
      VALUES($1,'cars',$2,'{"modelYear":2026}',$3,'resolved')`, [c.vehicle_id, id, c.provenance_id]);
    const rows = (await reader.query('SELECT * FROM gold.read_identifiers() WHERE identifier=$1 ORDER BY namespace,vehicle_id', [id])).rows;
    const expected = [{ vehicle_id: a.vehicle_id, namespace: 'cars', identifier: id },
      { vehicle_id: b.vehicle_id, namespace: 'combustion_vehicles', identifier: id },
      ...[a, b].map(v => ({ vehicle_id: v.vehicle_id, namespace: 'fipe', identifier: id }))]
      .sort((x, y) => x.namespace.localeCompare(y.namespace) || x.vehicle_id.localeCompare(y.vehicle_id));
    assert.deepEqual(rows, expected);
    assert.deepEqual((await reader.query('SELECT * FROM gold.read_identifiers($1) WHERE identifier=$2 ORDER BY namespace,vehicle_id', [a.revision_id, id])).rows, expected);
    assert.deepEqual((await reader.query('SELECT * FROM gold.read_identifiers() WHERE identifier=$1', [randomUUID()])).rows, []);
    await assert.rejects(reader.query('SELECT * FROM gold.read_identifiers($1)', [randomUUID()]), /GOLD_REVISION_UNAVAILABLE/u);
  });
  await check('current-authority-withdrawal-hides-every-alias-for-hidden-vehicles', async () => {
    await db.query(`UPDATE bronze.sources SET retention_allowed=false WHERE id=(SELECT ar.source_id FROM bronze.evidence e
      JOIN bronze.artifacts ar ON ar.id=e.artifact_id WHERE e.id=$1)`, [a.provenance_id]);
    assert.equal(await scalar(reader, 'SELECT count(*)::int FROM gold.read_vehicles() WHERE vehicle_id=$1', [a.vehicle_id]), 0);
    assert.equal(await scalar(reader, 'SELECT count(*)::int FROM gold.read_identifiers() WHERE vehicle_id=$1', [a.vehicle_id]), 0);
    assert.equal(await scalar(reader, 'SELECT count(*)::int FROM gold.read_identifiers($1) WHERE vehicle_id=$2', [a.revision_id, a.vehicle_id]), 0);
  });
} catch (error) { failure = error; }
finally {
  try {
    for (const connection of connections.reverse()) await connection.end();
    for (const database of databases.reverse()) {
      assert.match(database, /^catalogo_api_(clean|upgrade)_[a-f0-9]{12}$/u);
      await management.query(`DROP DATABASE ${quote(database)} WITH (FORCE)`);
    }
    if (loginCreated) { assert.match(login, /^catalogo_api_verify_[a-f0-9]{16}$/u); await management.query(`DROP ROLE ${quote(login)}`); }
    for (const name of publicationRoles.reverse()) {
      assert.match(name, /^catalogo_api_verify_(reviewer|publisher)_[a-f0-9]{16}$/u);
      await management.query(`DROP ROLE ${quote(name)}`);
    }
    if (before) assert.deepEqual(await principalState(), before);
    assert.deepEqual(await Promise.all(names.map(async n => hash(await readFile(new URL(n, directory))))), hashes);
    assert.equal(forbiddenCalls, 0);
  } catch (error) { failure = new AggregateError([failure, error].filter(Boolean), 'API access cleanup or preservation failed'); }
  finally { await admin.end(); await management.end(); globalThis.fetch = originalFetch; }
}
await mkdir(new URL('.', evidence), { recursive: true });
await writeFile(evidence, JSON.stringify({ passed: !failure, checkedAt: new Date().toISOString(), checks, migrationHashes: hashes,
  principalBefore: before, forbiddenCalls, http: httpResult,
  ...(failure ? { message: failure.message, errors: failure.errors?.map(e => e.message) } : {}) }, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
if (failure) throw failure;
console.log(JSON.stringify({ passed: true, checks: checks.length, evidence: evidence.pathname }));
