// Principal input is read-only. Every test mutation targets disposable databases.
import assert from 'node:assert/strict';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import pg from 'pg';
import { LOCAL_DATABASE_URL, assertLocalUrl } from '../src/localSafety.js';
import { loadLocalRoleOptions, LOCAL_ROLES_FILE, LOCAL_PUBLISHER_FILE } from '../src/catalogo/localRoles.js';
import { canonicalJson } from '../src/catalogo/candidates/contract.js';
import { reconcileToyotaGold, exerciseGoldLifecycle } from './fixtures/gold.mjs';

process.env.WE_ENV = 'local';
const principalUrl = new URL(assertLocalUrl(LOCAL_DATABASE_URL, 'DATABASE_URL'));
assert.equal(principalUrl.port, '15422');
assert.equal(principalUrl.pathname, '/postgres');
const admin = new pg.Client({ connectionString: principalUrl.href, options: '-c default_transaction_read_only=on', connectionTimeoutMillis: 5000 });
const management = new pg.Client({ connectionString: new URL('/template1', principalUrl).href, connectionTimeoutMillis: 5000 });
const directory = new URL('../supabase/migrations/', import.meta.url);
const names = (await readdir(directory)).filter(n => /^\d{14}_[a-z0-9_]+\.sql$/u.test(n)).sort();
assert.equal(names.length, 18);
assert.match(names.at(-1), /_catalogo_gold_publication\.sql$/u);
const hash = value => createHash('sha256').update(value).digest('hex');
const migrationHashes = await Promise.all(names.map(async n => hash(await readFile(new URL(n, directory)))));
const databases = [], connections = [], temporaryRoles = [], checks = [], results = {};
const evidence = new URL(`../../.catalogo-local/gold/verification-${new Date().toISOString().replaceAll(/[:.]/gu, '-')}-${randomBytes(4).toString('hex')}.json`, import.meta.url);
await mkdir(new URL('.', evidence), { recursive: true });
const scalar = async (client, sql, parameters = []) => Object.values((await client.query(sql, parameters)).rows[0])[0];
const check = async (name, callback) => { await callback(); checks.push(name); process.stdout.write(`PASS ${name}\n`); };
const identifier = name => { assert.match(name, /^[a-z_][a-z_0-9]*$/u); return `"${name}"`; };
const nativeFetch = globalThis.fetch;
let forbiddenCalls = 0, before, tableList, failure;
globalThis.fetch = async () => { forbiddenCalls++; throw Error('External transport forbidden in Gold verification'); };

async function fingerprint(client, table) {
  assert.match(table, /^(bronze|silver|gold|catalogo_ops|storage|auth|supabase_migrations)\.[a-z_0-9]+$/u);
  return (await client.query(`SELECT count(*)::int AS count, encode(sha256(convert_to(coalesce(string_agg(digest,'' ORDER BY digest),''),'UTF8')),'hex') AS sha256
    FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS digest FROM ${table} t) hashes`)).rows[0];
}
async function snapshot() {
  await admin.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  try {
    const tables = {};
    for (const table of tableList) tables[table] = await fingerprint(admin, table);
    const migrations = (await admin.query('SELECT version FROM supabase_migrations.schema_migrations ORDER BY version')).rows;
    // Hash password verifiers rather than placing credentials in the private proof.
    const roles = (await admin.query(`SELECT r.rolname,r.rolsuper,r.rolinherit,r.rolcreaterole,r.rolcreatedb,r.rolcanlogin,r.rolbypassrls,r.rolconnlimit,r.rolvaliduntil,r.rolconfig,
      encode(sha256(convert_to(coalesce(a.rolpassword,''),'UTF8')),'hex') AS credential_sha256
      FROM pg_roles r JOIN pg_authid a ON a.oid=r.oid ORDER BY r.rolname`)).rows;
    const memberships = (await admin.query('SELECT roleid::regrole::text AS role,member::regrole::text AS member,grantor::regrole::text AS grantor,admin_option,inherit_option,set_option FROM pg_auth_members ORDER BY roleid,member,grantor')).rows;
    await admin.query('COMMIT');
    const credentialFiles = {};
    for (const [name, file] of [['roles', LOCAL_ROLES_FILE], ['publisher', LOCAL_PUBLISHER_FILE]]) {
      try { credentialFiles[name] = hash(await readFile(file)); }
      catch (error) { if (error.code !== 'ENOENT') throw error; credentialFiles[name] = null; }
    }
    return { tables, migrations, roles, memberships, credentialFiles };
  } catch (error) { await admin.query('ROLLBACK'); throw error; }
}
async function migrate(client, name) {
  let sql = await readFile(new URL(name, directory), 'utf8');
  if (name.endsWith('_catalogo_foundation.sql')) sql = sql.replace(/DO \$\$[\s\S]*?END \$\$;/u, '-- Reuse unchanged existing cluster roles.');
  await client.query('BEGIN');
  try { await client.query(sql); await client.query('COMMIT'); }
  catch (error) { await client.query('ROLLBACK'); throw error; }
}
async function disposable(mode, count) {
  const name = `catalogo_gold_${mode}_${randomBytes(6).toString('hex')}`;
  assert.match(name, /^catalogo_gold_(empty|upgrade)_[a-f0-9]{12}$/u);
  await management.query(`CREATE DATABASE ${identifier(name)}`); databases.push(name);
  const url = new URL(principalUrl); url.pathname = `/${name}`;
  const client = new pg.Client({ connectionString: url.href }); await client.connect(); connections.push(client);
  await client.query(`CREATE SCHEMA storage; CREATE TABLE storage.buckets(id text PRIMARY KEY,name text NOT NULL,public boolean,file_size_limit bigint);
    CREATE TABLE storage.objects(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),bucket_id text REFERENCES storage.buckets,name text);
    ALTER TABLE storage.buckets ENABLE ROW LEVEL SECURITY; ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY`);
  for (const migration of names.slice(0, count)) await migrate(client, migration);
  return { client, name };
}
async function restorePrincipal(db) {
  await db.query('BEGIN');
  await admin.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  try {
    await db.query("SET LOCAL session_replication_role='replica'");
    for (const table of tableList.filter(t => /^(bronze|silver|gold|catalogo_ops)\./u.test(t))) {
      const columns = (await db.query("SELECT attname FROM pg_attribute WHERE attrelid=$1::regclass AND attnum>0 AND NOT attisdropped AND attgenerated='' ORDER BY attnum", [table])).rows.map(r => identifier(r.attname)).join(',');
      const rows = (await admin.query(`SELECT to_jsonb(t)::text AS value FROM ${table} t`)).rows;
      await db.query(`DELETE FROM ${table}`);
      for (let i = 0; i < rows.length; i += 100) {
        const data = '[' + rows.slice(i, i + 100).map(r => r.value).join(',') + ']';
        await db.query(`INSERT INTO ${table}(${columns}) OVERRIDING SYSTEM VALUE SELECT ${columns} FROM jsonb_populate_recordset(NULL::${table},$1::jsonb)`, [data]);
      }
    }
    await admin.query('COMMIT'); await db.query('COMMIT');
  } catch (error) { await admin.query('ROLLBACK'); await db.query('ROLLBACK'); throw error; }
}
async function rolePool(kind, database) {
  const options = await loadLocalRoleOptions(kind), url = new URL(options.connectionString); url.pathname = `/${database}`;
  const pool = new pg.Pool({ ...options, connectionString: url.href, max: 6, connectionTimeoutMillis: 5000 }); connections.push(pool);
  assert.equal(await scalar(pool, 'SELECT current_user'), `catalogo_${kind}`);
  assert.equal(await scalar(pool, 'SELECT session_user'), `catalogo_${kind}_local`);
  assert.equal(await scalar(pool, 'SELECT rolsuper OR rolbypassrls FROM pg_roles WHERE rolname=current_user'), false);
  return pool;
}
async function temporaryPool(role, database) {
  const name = `catalogo_gold_verify_${randomBytes(8).toString('hex')}`, password = randomBytes(32).toString('hex');
  assert.match(password, /^[a-f0-9]{64}$/u);
  await management.query(`CREATE ROLE ${identifier(name)} LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '${password}'`);
  temporaryRoles.push(name);
  await management.query(`GRANT ${identifier(role)} TO ${identifier(name)} WITH INHERIT FALSE, SET TRUE`);
  const url = new URL(principalUrl); url.pathname = `/${database}`; url.username = name; url.password = password;
  const pool = new pg.Pool({ connectionString: url.href, options: `-c role=${role}`, max: 6, connectionTimeoutMillis: 5000 }); connections.push(pool);
  assert.equal(await scalar(pool, 'SELECT session_user'), name);
  assert.equal(await scalar(pool, 'SELECT current_user'), role);
  assert.equal(await scalar(pool, 'SELECT rolsuper OR rolbypassrls FROM pg_roles WHERE rolname=session_user'), false);
  const memberships = (await management.query('SELECT roleid::regrole::text AS role,inherit_option,set_option,admin_option FROM pg_auth_members WHERE member=$1::regrole', [name])).rows;
  assert.deepEqual(memberships, [{ role, inherit_option: false, set_option: true, admin_option: false }]);
  return pool;
}
async function transaction(pool, callback, { readOnly = false, attempts = 4 } = {}) {
  for (let attempt = 1; ; attempt++) {
    const client = await pool.connect();
    try {
      await client.query(readOnly ? 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY' : 'BEGIN ISOLATION LEVEL SERIALIZABLE');
      await client.query("SET LOCAL statement_timeout='30s'");
      const result = await callback(client); await client.query('COMMIT'); return result;
    } catch (error) {
      await client.query('ROLLBACK');
      if (attempt >= attempts || !['40001', '40P01'].includes(error.code)) throw error;
    } finally { client.release(); }
  }
}
const rpc = (pool, sql, args = []) => transaction(pool, client => scalar(client, sql, args));
const read = (pool, sql, args = []) => transaction(pool, client => client.query(sql, args).then(r => r.rows), { readOnly: true });

try {
  await admin.connect(); await management.connect();
  tableList = (await admin.query(`SELECT schemaname||'.'||tablename AS name FROM pg_tables WHERE schemaname IN
    ('bronze','silver','gold','catalogo_ops','storage','auth','supabase_migrations') ORDER BY schemaname,tablename`)).rows.map(r => r.name);
  before = await snapshot();
  assert.deepEqual(before.migrations, names.slice(0, 17).map(n => ({ version: n.slice(0, 14) })));
  assert.equal(before.tables['bronze.artifacts'].count, 37);
  assert.equal(before.tables['silver.candidates'].count, 5229);
  assert.equal(before.tables['silver.vehicles'].count, 4);
  assert.equal(before.tables['silver.observations'].count, 32);
  assert.equal(before.tables['gold.revisions'].count, 0);
  const clean = await disposable('empty', 18);
  await check('clean18-applies-without-data-or-release', async () => {
    assert.equal(await scalar(clean.client, 'SELECT count(*)::int FROM gold.revisions'), 0);
    assert.equal(await scalar(clean.client, 'SELECT count(*)::int FROM gold.active_revision'), 0);
  });
  const { client: db, name } = await disposable('upgrade', 17);
  await check('upgrade17-restores-actual-principal-and-preserves-every-existing-row', async () => {
    await restorePrincipal(db);
    const tables = tableList.filter(t => /^(bronze|silver|gold|catalogo_ops)\./u.test(t));
    for (const table of tables) assert.deepEqual(await fingerprint(db, table), before.tables[table], table);
    await migrate(db, names.at(-1));
    for (const table of tables) assert.deepEqual(await fingerprint(db, table), before.tables[table], table);
    results.restoredTables = tables.length;
  });
  const reviewer = await rolePool('reviewer', name), ingest = await rolePool('ingest', name);
  const publisher = await temporaryPool('catalogo_publisher', name), api = await temporaryPool('catalogo_api', name);
  // Pure evaluator fixtures are deliberately private and cannot create trusted
  // evidence, source authority, observations, or a consumable release.
  await check('private-group-evaluator-equivalence-precedence-corrections-conflicts-and-resolution', async () => {
    const [a, b, c, d] = [1, 2, 3, 4].map(n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`);
    const item = (observationId, value, extra = {}) => ({ observationId, value, state: 'confirmed', rank: 1, decision: 'approve', supersedes: null, resolved: [], ...extra });
    const decide = history => scalar(db, 'SELECT gold.decide_group($1::jsonb)', [JSON.stringify(history)]);
    let group = await decide([item(a, '100'), item(b, '100.0')]);
    assert.equal(group.state, 'confirmed'); assert.equal(group.observationId, a); assert.deepEqual(group.participants, [a, b]);
    group = await decide([item(a, '100'), item(b, '101')]);
    assert.equal(group.state, 'conflicting'); assert.deepEqual(group.participants, [a, b]);
    group = await decide([item(a, '100'), item(b, '101', { rank: 2 })]);
    assert.equal(group.state, 'confirmed'); assert.equal(group.observationId, a); assert.equal(group.reason, 'source_precedence'); assert.deepEqual(group.participants, [a, b]);
    group = await decide([item(a, '100'), item(b, '101', { decision: 'correct', supersedes: a })]);
    assert.equal(group.state, 'confirmed'); assert.equal(group.observationId, b);
    group = await decide([item(a, '100'), item(b, '101', { decision: 'correct', supersedes: a }), item(c, '102', { decision: 'correct', supersedes: a })]);
    assert.equal(group.state, 'conflicting');
    const pair = [item(a, '100'), item(b, '101')];
    const resolution = item(c, '100', { decision: 'resolve_conflict', resolved: [a, b] });
    group = await decide([...pair, resolution]);
    assert.equal(group.state, 'confirmed'); assert.equal(group.observationId, c);
    group = await decide([...pair, { ...resolution, resolved: [a] }]); assert.equal(group.state, 'conflicting');
    group = await decide([...pair, resolution, item(d, '102')]); assert.equal(group.state, 'conflicting');
    // Dependency order must survive timestamp ties and reversed UUID order.
    for (const history of [[item(d, '100'), item(a, '100', { decision: 'correct', supersedes: d })],
      [item(a, '100', { decision: 'correct', supersedes: d }), item(d, '100')]]) {
      group = await decide(history); assert.equal(group.state, 'confirmed'); assert.equal(group.observationId, a);
    }
    group = await decide([item(a, '102', { decision: 'correct', supersedes: b }),
      item(b, '101', { decision: 'correct', supersedes: d }), item(d, '100')]);
    assert.equal(group.state, 'confirmed'); assert.equal(group.observationId, a);
    group = await decide([item(a, '100', { decision: 'resolve_conflict', resolved: [c, d] }), item(d, '101'), item(c, '100')]);
    assert.equal(group.state, 'confirmed'); assert.equal(group.observationId, a);
    for (const history of [[item(a, '100', { decision: 'correct', supersedes: d })],
      [item(a, '100', { decision: 'correct', supersedes: b }), item(b, '100', { decision: 'correct', supersedes: a })]]) {
      group = await decide(history); assert.equal(group.state, 'conflicting'); assert.equal(group.reason, 'incompatible_history');
    }
    group = await decide([item(a, '0')]); assert.equal(group.state, 'confirmed');
    for (const state of ['missing', 'invalid', 'not_applicable', 'pending', 'conflicting']) {
      group = await decide([item(a, null, { state })]); assert.equal(group.state, state);
    }
    // A later partial review contributes no item for an omitted field.
    group = await decide([item(a, '100')]); assert.equal(group.observationId, a);
  });
  await check('private-temporal-evaluator-half-open-commercial-and-fipe-boundaries', async () => {
    const evaluate = (rule, context, value, at) => scalar(db, 'SELECT gold.evaluate_time($1,$2::jsonb,$3::jsonb,$4::timestamptz)', [rule, JSON.stringify(context), JSON.stringify(value), at]);
    const line = { explicit_commercial: true, verified_at: '2026-11-01T03:00:00Z', valid_until: '2026-12-15T03:00:00Z' };
    const suggested = { ...line, purchase_condition: 'new', price_kind: 'suggested', currency: 'BRL', valid_from: '2026-11-02T03:00:00Z', valid_until: '2026-11-20T03:00:00Z' };
    const fipe = { identity_match: true, fipe_code: '001234-5', fuel: 'gasoline', model_year: 2026, currency: 'BRL', purchase_condition: 'used', price_kind: 'fipe', reference_month: '2026-11-01' };
    const assertState = async (rule, context, value, at, state, reason) => {
      const result = await evaluate(rule, context, value, at);
      assert.equal(result.state, state); if (reason) assert.equal(result.reason, reason);
      assert.deepEqual(result.currentValue, state === 'confirmed' ? value : null);
      assert(new Date(result.expiresAt) > new Date(at));
      assert(new Date(result.expiresAt) <= new Date(new Date(at).valueOf() + 900000));
      return result;
    };
    await assertState('technical', {}, 0, '2026-11-24T12:00:00Z', 'confirmed', 'technical');
    await assertState('current_line', line, false, '2026-11-30T02:59:59.999Z', 'confirmed');
    let result = await assertState('current_line', line, true, '2026-12-01T02:59:59.999Z', 'confirmed');
    assert.equal(new Date(result.expiresAt).toISOString(), '2026-12-01T03:00:00.000Z');
    for (const at of ['2026-12-01T03:00:00Z', '2026-12-01T03:00:00.001Z']) await assertState('current_line', line, true, at, 'missing', 'expired');
    await assertState('current_line', { ...line, explicit_commercial: false }, true, '2026-11-10T12:00:00Z', 'missing', 'insufficient_evidence');
    await assertState('current_line', line, true, '2026-10-31T12:00:00Z', 'missing', 'not_yet_current');
    for (const at of ['2026-11-20T03:00:00Z', '2026-11-20T03:00:00.001Z']) await assertState('suggested', suggested, 123456.78, at, 'missing', 'expired');
    result = await assertState('suggested', suggested, 123456.78, '2026-11-20T02:59:59.999Z', 'confirmed');
    assert.equal(new Date(result.expiresAt).toISOString(), '2026-11-20T03:00:00.000Z');
    result = await assertState('suggested', suggested, 123456.78, '2026-11-02T02:59:59.999Z', 'missing', 'not_yet_current');
    assert.equal(new Date(result.expiresAt).toISOString(), '2026-11-02T03:00:00.000Z');
    await assertState('suggested', suggested, 123456.78, '2026-11-02T03:00:00Z', 'confirmed');
    for (const invalid of [{ currency: null }, { explicit_commercial: false }, { valid_until: null }, { purchase_condition: 'used' }]) await assertState('suggested', { ...suggested, ...invalid }, 100, '2026-11-10T12:00:00Z', 'missing', 'insufficient_evidence');
    for (const price of [0, -1, null, 'unknown']) await assertState('suggested', suggested, price, '2026-11-10T12:00:00Z', 'missing', 'insufficient_evidence');
    result = await assertState('fipe', fipe, 100000, '2026-12-01T02:59:59.999Z', 'confirmed');
    assert.equal(new Date(result.expiresAt).toISOString(), '2026-12-01T03:00:00.000Z');
    for (const at of ['2026-12-01T03:00:00Z', '2026-12-01T03:00:00.001Z']) await assertState('fipe', fipe, 100000, at, 'missing', 'expired');
    result = await assertState('fipe', fipe, 100000, '2026-11-01T02:59:59.999Z', 'missing', 'not_yet_current');
    assert.equal(new Date(result.expiresAt).toISOString(), '2026-11-01T03:00:00.000Z');
    await assertState('fipe', fipe, 100000, '2026-11-01T03:00:00Z', 'confirmed');
    for (const invalid of [{ identity_match: false }, { fuel: null }, { model_year: null }, { fipe_code: null }, { currency: 'USD' }]) await assertState('fipe', { ...fipe, ...invalid }, 100000, '2026-11-10T12:00:00Z', 'missing', 'insufficient_evidence');
  });
  await check('canonical-context-separates-fuel-cycle-component-and-retains-semantic-qualifiers', async () => {
    const canonical = context => scalar(db, "SELECT gold.semantic_context(jsonb_populate_record(NULL::silver.contexts,$1::jsonb),'toyota-technical-pdf-v1')", [JSON.stringify(context)]);
    const context = { id: randomUUID(), unit: 'cv', fuel: 'gasoline', cycle: 'NEDC', qualifiers: { component: 'thermal', engineSpeedRpm: 6000, fuelCondition: 'gasoline', _candidateId: randomUUID(), documentEdition: 'layout-v1' } };
    const baseline = await canonical(context);
    assert.deepEqual(await canonical({ ...context, id: randomUUID(), verified_at: '2026-11-01T00:00:00Z', qualifiers: { ...context.qualifiers, _candidateId: randomUUID(), documentEdition: 'layout-v2' } }), baseline);
    for (const change of [{ fuel: 'ethanol' }, { cycle: 'WLTP' }, { qualifiers: { ...context.qualifiers, component: 'electric' } }, { qualifiers: { ...context.qualifiers, engineSpeedRpm: 5000 } }]) assert.notDeepEqual(await canonical({ ...context, ...change }), baseline);
    assert.equal(baseline.component, 'thermal'); assert.equal(baseline.engineSpeedRpm, 6000);
  });
  const buildSql = 'SELECT catalogo_ops.build_gold_revision($1,$2)';
  const validateSql = 'SELECT catalogo_ops.validate_revision($1,$2)';
  const activateSql = 'SELECT catalogo_ops.activate_revision($1,$2,$3,$4)';
  const rollbackSql = 'SELECT catalogo_ops.rollback_revision($1,$2,$3,$4)';
  const keyA = randomUUID(), descriptionA = 'Gold verifier actual Toyota revision A';
  let a, b, publicationA, publicationB, rollbackA;
  await check('sql-derived-build-reconciles-four-identities-and-32-individual-evidence-links', async () => {
    a = await rpc(reviewer, buildSql, [keyA, descriptionA]);
    assert.match(a.revisionId, /^[a-f0-9-]{36}$/u); assert.match(a.digest, /^[a-f0-9]{64}$/u);
    assert.equal(a.vehicles, 4); assert.equal(a.values, 32);
    assert.equal(await scalar(db, 'SELECT count(*)::int FROM gold.vehicles WHERE revision_id=$1', [a.revisionId]), 4);
    assert.equal(await scalar(db, `SELECT count(*)::int FROM gold.values g JOIN silver.observations o ON o.id=g.observation_id
      AND (g.subject_id,g.field,g.context_id,g.state,g.evidence_id,g.normalized_value)=(o.subject_id,o.field,o.context_id,o.state,o.evidence_id,o.normalized_value)
      WHERE g.revision_id=$1`, [a.revisionId]), 32);
    assert.deepEqual((await db.query('SELECT vehicle_id,count(*)::int AS count FROM gold.values WHERE revision_id=$1 GROUP BY vehicle_id ORDER BY vehicle_id', [a.revisionId])).rows.map(r => r.count), [8, 8, 8, 8]);
    assert.equal(await scalar(db, `SELECT count(*)::int FROM gold.vehicles g JOIN silver.vehicles v ON v.id=g.vehicle_id WHERE g.revision_id=$1
      AND (g.subject_id,g.family_id,g.version_name,g.model_year,g.manufacture_year,g.powertrain,g.engine_name,g.transmission,g.market,g.identity_evidence_id)
      IS NOT DISTINCT FROM (v.id,v.family_id,v.version_name,v.model_year,v.manufacture_year,v.powertrain,v.engine_name,v.transmission,v.market,v.identity_evidence_id)`, [a.revisionId]), 4);
    assert.equal(await scalar(db, "SELECT count(*)::int FROM gold.values WHERE revision_id=$1 AND (field LIKE '%price%' OR field='current_line')", [a.revisionId]), 0);
    results.toyotaEvidenceMatrix = await reconcileToyotaGold(db, a.revisionId);
    assert.deepEqual(await rpc(reviewer, buildSql, [keyA, descriptionA]), a);
    await assert.rejects(rpc(reviewer, buildSql, [keyA, 'Different request under same operation key']));
    results.revisionA = a;
  });
  await check('late-build-failure-reverts-every-projection-and-operation-row', async () => {
    const counts = async () => (await db.query(`SELECT (SELECT count(*) FROM gold.revisions)::int AS revisions,
      (SELECT count(*) FROM gold.vehicles)::int AS vehicles,(SELECT count(*) FROM gold.values)::int AS values,
      (SELECT count(*) FROM gold.manifests)::int AS manifests,(SELECT count(*) FROM catalogo_ops.reviews)::int AS reviews`)).rows[0];
    const initial = await counts();
    await db.query(`CREATE FUNCTION gold.fixture_late_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'GOLD_FIXTURE_LATE_FAILURE'; END $$;
      CREATE TRIGGER fixture_late_failure AFTER INSERT ON gold.manifests FOR EACH ROW EXECUTE FUNCTION gold.fixture_late_failure()`);
    try { await assert.rejects(rpc(reviewer, buildSql, [randomUUID(), 'Late failure fixture']), /GOLD_FIXTURE_LATE_FAILURE/u); }
    finally { await db.query('DROP TRIGGER fixture_late_failure ON gold.manifests; DROP FUNCTION gold.fixture_late_failure()'); }
    assert.deepEqual(await counts(), initial);
  });
  await check('validate-is-idempotent-and-drafts-are-unavailable-to-filtered-readers', async () => {
    await assert.rejects(read(api, 'SELECT * FROM gold.read_vehicles($1)', [a.revisionId]), /GOLD_REVISION_UNAVAILABLE/u);
    await assert.rejects(read(api, 'SELECT * FROM gold.read_values($1)', [randomUUID()]), /GOLD_REVISION_UNAVAILABLE/u);
    await rpc(reviewer, validateSql, [a.revisionId, 'Verified complete local Toyota evidence']);
    await rpc(reviewer, validateSql, [a.revisionId, 'Verified complete local Toyota evidence']);
    assert.equal(await scalar(db, 'SELECT count(*)::int FROM catalogo_ops.reviews WHERE revision_id=$1', [a.revisionId]), 1);
    await assert.rejects(read(api, 'SELECT * FROM gold.read_values($1)', [a.revisionId]), /GOLD_REVISION_UNAVAILABLE/u);
    const args = [randomUUID(), 'Gold verifier actual Toyota revision B'];
    const builds = await Promise.all([rpc(reviewer, buildSql, args), rpc(reviewer, buildSql, args)]);
    assert.deepEqual(builds[0], builds[1]); b = builds[0];
    assert.equal(b.digest, a.digest);
    await rpc(reviewer, validateSql, [b.revisionId, 'Verified second reproducible snapshot']);
    results.revisionB = b;
  });
  await check('concurrent-first-activation-cas-and-exact-key-retry', async () => {
    const requests = [0, 1].map(() => [randomUUID(), a.revisionId, null, 'Competing first local publication']);
    const attempts = await Promise.allSettled(requests.map(args => rpc(publisher, activateSql, args)));
    assert.equal(attempts.filter(result => result.status === 'fulfilled').length, 1);
    assert.equal(attempts.filter(result => result.status === 'rejected').length, 1);
    assert.match(attempts.find(result => result.status === 'rejected').reason.message, /GOLD_CAS_CONFLICT/u);
    const winner = attempts.findIndex(result => result.status === 'fulfilled');
    publicationA = attempts[winner].value;
    const args = requests[winner], key = args[0];
    const retries = await Promise.all([rpc(publisher, activateSql, args), rpc(publisher, activateSql, args)]);
    assert.deepEqual(retries, [publicationA, publicationA]);
    assert.equal(await scalar(db, 'SELECT count(*)::int FROM catalogo_ops.publications'), 1);
    await assert.rejects(rpc(publisher, activateSql, [randomUUID(), b.revisionId, null, 'Stale first publication CAS']));
    publicationB = await rpc(publisher, activateSql, [randomUUID(), b.revisionId, publicationA.publicationId, 'Second local publication']);
    assert.equal(await scalar(db, 'SELECT revision_id FROM gold.active_revision'), b.revisionId);
    assert.deepEqual(await rpc(publisher, activateSql, args), publicationA);
    assert.equal(await scalar(db, 'SELECT revision_id FROM gold.active_revision'), b.revisionId);
    const mismatch = await rpc(publisher, activateSql, [key, b.revisionId, publicationA.publicationId, 'Mismatched operation key']).then(() => null, e => e);
    const stale = await rpc(publisher, activateSql, [randomUUID(), a.revisionId, publicationA.publicationId, 'Stale event CAS']).then(() => null, e => e);
    assert(mismatch); assert(stale); assert.notEqual(mismatch.message, stale.message);
  });
  const historicalTables = (await db.query(`SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='gold' AND c.relkind='r' AND c.relname<>'active_revision' AND EXISTS
      (SELECT FROM pg_attribute a WHERE a.attrelid=c.oid AND a.attname='revision_id' AND NOT a.attisdropped) ORDER BY c.relname`)).rows.map(r => r.relname);
  const historyHash = async revision => {
    const output = {};
    for (const table of historicalTables) output[table] = hash(JSON.stringify((await db.query(`SELECT to_jsonb(t) AS value FROM gold.${identifier(table)} t WHERE revision_id=$1 ORDER BY to_jsonb(t)::text`, [revision])).rows));
    return output;
  };
  const originalHistory = await historyHash(a.revisionId);
  await check('rollback-keeps-first-publication-and-detects-event-aba', async () => {
    const publishedAt = await scalar(db, 'SELECT published_at FROM gold.revisions WHERE id=$1', [a.revisionId]);
    const args = [randomUUID(), a.revisionId, publicationB.publicationId, 'Historical rollback fixture'];
    rollbackA = await rpc(publisher, rollbackSql, args);
    assert.equal(rollbackA.kind, 'rollback'); assert.equal(rollbackA.revisionId, a.revisionId);
    assert.equal(rollbackA.previousRevisionId, b.revisionId);
    assert.deepEqual(await scalar(db, 'SELECT published_at FROM gold.revisions WHERE id=$1', [a.revisionId]), publishedAt);
    assert.deepEqual(await rpc(publisher, rollbackSql, args), rollbackA);
    await assert.rejects(rpc(publisher, activateSql, [randomUUID(), b.revisionId, publicationA.publicationId, 'ABA stale first A event']));
    assert.equal(await scalar(db, 'SELECT publication_id FROM gold.active_revision'), rollbackA.publicationId);
    assert.deepEqual(await historyHash(a.revisionId), originalHistory);
    assert.deepEqual(await rpc(reviewer, buildSql, [keyA, descriptionA]), a);
    results.publications = [publicationA, publicationB, rollbackA];
  });
  await check('published-readers-pin-both-revisions-and-share-evaluation-clock', async () => {
    await transaction(api, async client => {
      const vehicles = (await client.query('SELECT * FROM gold.read_vehicles(NULL)')).rows;
      const values = (await client.query('SELECT * FROM gold.read_values(NULL)')).rows;
      assert.equal(vehicles.length, 4); assert.equal(values.length, 32);
      assert.deepEqual([...new Set([...vehicles, ...values].map(r => r.revision_id))], [a.revisionId]);
      assert.equal(new Set([...vehicles, ...values].map(r => r.evaluated_at.toISOString())).size, 1);
      assert(values.every(r => r.effective_state === 'confirmed' && r.normalized_value !== null));
      assert([...vehicles, ...values].every(r => new Date(r.expires_at) > new Date(r.evaluated_at)));
      assert.equal((await client.query('SELECT * FROM gold.read_values($1)', [b.revisionId])).rows.length, 32);
      assert(!JSON.stringify([...vehicles, ...values]).match(/storage_path|private_path|raw_content/u));
    }, { readOnly: true });
    assert.deepEqual(await historyHash(a.revisionId), originalHistory);
  });
  await check('real-role-connections-enforce-split-duties-and-filtered-api-only', async () => {
    await assert.rejects(rpc(reviewer, activateSql, [randomUUID(), b.revisionId, rollbackA.publicationId, 'Reviewer forbidden']));
    await assert.rejects(rpc(reviewer, rollbackSql, [randomUUID(), b.revisionId, rollbackA.publicationId, 'Reviewer forbidden']));
    await assert.rejects(rpc(publisher, buildSql, [randomUUID(), 'Publisher forbidden']));
    await assert.rejects(rpc(publisher, validateSql, [b.revisionId, 'Publisher forbidden']));
    const forbidden = [ingest, api];
    for (const role of ['anon', 'authenticated', 'service_role']) forbidden.push(await temporaryPool(role, name));
    for (const pool of forbidden) {
      await assert.rejects(rpc(pool, buildSql, [randomUUID(), 'Role forbidden']));
      await assert.rejects(rpc(pool, validateSql, [b.revisionId, 'Role forbidden']));
      await assert.rejects(rpc(pool, activateSql, [randomUUID(), b.revisionId, rollbackA.publicationId, 'Role forbidden']));
    }
    for (const pool of [reviewer, publisher, ingest, api]) {
      await assert.rejects(rpc(pool, 'INSERT INTO gold.revisions(description) VALUES($1)', ['Bypass forbidden']));
      await assert.rejects(rpc(pool, 'DELETE FROM gold.values WHERE revision_id=$1', [a.revisionId]));
    }
    for (const table of ['gold.vehicles', 'gold.values', 'gold.manifests', 'gold.active_revision']) await assert.rejects(read(api, `SELECT * FROM ${table}`));
    for (const old of ['catalogo_ops.activate_revision(uuid,text)']) assert.equal(await scalar(db, 'SELECT to_regprocedure($1)', [old]), null);
  });
  await check('revocation-blocks-validation-publication-rollback-and-suppresses-all-published-identities', async () => {
    const c = await rpc(reviewer, buildSql, [randomUUID(), 'Revocation race target']);
    await rpc(reviewer, validateSql, [c.revisionId, 'Authorized before revocation']);
    const sources = (await db.query("SELECT id,retention_allowed FROM bronze.sources WHERE source_key='toyota'")).rows;
    assert.equal(sources.length, 1); assert.equal(sources[0].retention_allowed, true);
    await db.query('UPDATE bronze.sources SET retention_allowed=false WHERE id=$1', [sources[0].id]);
    try {
      assert.equal((await read(api, 'SELECT * FROM gold.read_vehicles($1)', [a.revisionId])).length, 0);
      assert.equal((await read(api, 'SELECT * FROM gold.read_values($1)', [a.revisionId])).length, 0);
      assert.equal((await read(api, 'SELECT * FROM gold.read_vehicles($1)', [b.revisionId])).length, 0);
      const metadata = await read(api, 'SELECT * FROM gold.read_revision($1)', [a.revisionId]);
      assert.equal(metadata.length, 1); assert.equal(metadata[0].revision_id, a.revisionId);
      assert(metadata[0].evaluated_at); assert(new Date(metadata[0].expires_at) > new Date(metadata[0].evaluated_at));
      await assert.rejects(rpc(reviewer, validateSql, [c.revisionId, 'Authorized before revocation']));
      await assert.rejects(rpc(publisher, activateSql, [randomUUID(), c.revisionId, rollbackA.publicationId, 'Revoked before activation']));
      await assert.rejects(rpc(publisher, rollbackSql, [randomUUID(), b.revisionId, rollbackA.publicationId, 'Revoked historical rollback']));
      assert.equal(await scalar(db, 'SELECT publication_id FROM gold.active_revision'), rollbackA.publicationId);
      assert.deepEqual(await historyHash(a.revisionId), originalHistory);
    } finally { await db.query('UPDATE bronze.sources SET retention_allowed=$2 WHERE id=$1', [sources[0].id, sources[0].retention_allowed]); }
    assert.equal((await read(api, 'SELECT * FROM gold.read_values($1)', [a.revisionId])).length, 32);
  });
  await check('serializable-release-snapshot-rejects-intervening-silver-and-authority-commits', async () => {
    // A no-op committed UPDATE still runs the real Silver/source epoch trigger.
    // This is bounded, reversible fixture setup, not a replacement policy.
    for (const sql of ["UPDATE bronze.sources SET retention_allowed=retention_allowed WHERE source_key='toyota'", 'UPDATE silver.vehicles SET version_name=version_name']) {
      const stale = await reviewer.connect();
      try {
        await stale.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
        await stale.query('SELECT 1 FROM silver.vehicles LIMIT 1');
        await db.query(sql);
        await assert.rejects(stale.query(buildSql, [randomUUID(), 'Intervening committed writer fixture']), { code: '40001' });
      } finally { await stale.query('ROLLBACK'); stale.release(); }
    }
    // The normal retry wrapper acquires a fresh serializable snapshot.
    const fresh = await rpc(reviewer, buildSql, [randomUUID(), 'Fresh retry after committed Silver writer']);
    assert.equal(fresh.vehicles, 4); assert.equal(fresh.values, 32); assert.equal(fresh.digest, a.digest);
  });
  await check('actual-new-silver-review-and-build-serialize-without-losing-earlier-approved-facts', async () => {
    const head = (await db.query(`SELECT DISTINCT ON (r.candidate_id) r.id,r.request FROM catalogo_ops.silver_reviews r
      WHERE policy_version='toyota-technical-pdf-v1' ORDER BY r.candidate_id,r.sequence DESC LIMIT 1`)).rows[0];
    assert(head);
    const proposal = { ...head.request, reviewKey: randomUUID(), expectedPreviousReviewId: head.id,
      action: 'defer', identity: null, reason: 'Isolated later partial review preserves approved observations',
      fields: [{ sourceFieldKey: head.request.fields[0].sourceFieldKey, decision: 'defer', reason: 'Partial review leaves this prior fact untouched' }] };
    const writer = await reviewer.connect();
    let pending, settled, buildPid;
    try {
      await writer.query('BEGIN ISOLATION LEVEL READ COMMITTED');
      await writer.query("SET LOCAL statement_timeout='30s'");
      const review = await scalar(writer, 'SELECT catalogo_ops.apply_silver_review($1)', [canonicalJson(proposal)]);
      assert(review.reviewId); assert.equal(review.reused, false);
      pending = transaction(reviewer, client => { buildPid = client.processID; return scalar(client, buildSql, [randomUUID(), 'Build overlapping a real later Silver review']); });
      settled = pending.then(value => ({ value }), error => ({ error }));
      const until = Date.now() + 5000;
      while (!buildPid || !await scalar(management, 'SELECT $1=ANY(pg_blocking_pids($2))', [writer.processID, buildPid])) {
        if (Date.now() > until) throw Error('Gold build did not wait for the uncommitted real Silver review');
        await new Promise(resolve => setTimeout(resolve, 20));
      }
      await writer.query('COMMIT');
      const completed = await settled; if (completed.error) throw completed.error;
      assert.equal(completed.value.vehicles, 4); assert.equal(completed.value.values, 32);
      assert.equal(await scalar(db, `SELECT count(*)::int FROM gold.values g JOIN gold.values old USING(observation_id)
        WHERE g.revision_id=$1 AND old.revision_id=$2`, [completed.value.revisionId, a.revisionId]), 32);
      const content = await scalar(db, 'SELECT content FROM gold.manifests WHERE revision_id=$1', [completed.value.revisionId]);
      assert(content.fieldDecisions.some(decision => decision[0] === review.reviewId && decision[2] === 'defer'));
      assert.deepEqual(await rpc(reviewer, buildSql, [keyA, descriptionA]), a);
      assert.deepEqual(await historyHash(a.revisionId), originalHistory);
      results.concurrentSilverReview = review.reviewId;
    } finally { await writer.query('ROLLBACK'); writer.release(); if (settled) await settled; }
  });
  await check('unreviewed-silver-observation-cannot-forge-gold-authority', async () => {
    const id = randomUUID();
    await db.query(`INSERT INTO silver.observations(id,subject_id,field,context_id,state,original_value,normalized_value,evidence_id,run_id)
      SELECT $1,subject_id,field,context_id,state,original_value,'999999'::jsonb,evidence_id,run_id FROM silver.observations ORDER BY id LIMIT 1`, [id]);
    const forged = await rpc(reviewer, buildSql, [randomUUID(), 'Isolated unreviewed observation fixture']);
    assert.equal(forged.values, 32);
    assert.equal(await scalar(db, 'SELECT count(*)::int FROM gold.values WHERE revision_id=$1 AND observation_id=$2', [forged.revisionId, id]), 0);
    assert.equal(await scalar(db, "SELECT content->'excludedObservations' @> jsonb_build_array($2::uuid) FROM gold.manifests WHERE revision_id=$1", [forged.revisionId, id]), true);
    assert.deepEqual(await historyHash(a.revisionId), originalHistory);
  });
  // Separate clone: synthetic decision histories never affect strict principal
  // reconciliation or the production-policy baseline checked above.
  await restorePrincipal(clean.client);
  results.syntheticLifecycle = await exerciseGoldLifecycle({ db: clean.client, management,
    reviewer: await rolePool('reviewer', clean.name), publisher: await temporaryPool('catalogo_publisher', clean.name),
    api: await temporaryPool('catalogo_api', clean.name), rpc, read, transaction, check });
} catch (error) { failure = error; }
finally {
  try {
    for (const connection of connections.reverse()) await connection.end();
    for (const database of databases.reverse()) {
      assert.match(database, /^catalogo_gold_(empty|upgrade)_[a-f0-9]{12}$/u);
      await management.query(`DROP DATABASE ${identifier(database)} WITH (FORCE)`);
    }
    for (const role of temporaryRoles.reverse()) {
      assert.match(role, /^catalogo_gold_verify_[a-f0-9]{16}$/u);
      await management.query(`DROP ROLE ${identifier(role)}`);
    }
    if (before) assert.deepEqual(await snapshot(), before);
    assert.deepEqual(await Promise.all(names.map(async n => hash(await readFile(new URL(n, directory))))), migrationHashes);
    assert.equal(forbiddenCalls, 0);
  } catch (error) { failure = new AggregateError([failure, error].filter(Boolean), 'Gold verification cleanup or preservation check failed'); }
  finally { await admin.end(); await management.end(); globalThis.fetch = nativeFetch; }
}
await writeFile(evidence, JSON.stringify({ passed: !failure, verifiedAt: new Date().toISOString(), checks, migrationHashes,
  principalBefore: before, forbiddenCalls, results, ...(failure ? { message: failure.message, errors: failure.errors?.map(e => e.message) } : {}) }, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
if (failure) throw failure;
console.log(JSON.stringify({ passed: true, checks: checks.length, evidence: evidence.pathname,
  vehicles: results.revisionA?.vehicles, values: results.revisionA?.values,
  evidenceLinks: results.toyotaEvidenceMatrix?.length, syntheticFunctionsUnchanged: results.syntheticLifecycle?.functionsUnchanged }));
