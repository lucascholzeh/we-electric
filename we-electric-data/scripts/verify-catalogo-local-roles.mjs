import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import pg from 'pg';
import { LOCAL_DATABASE_URL } from '../src/localSafety.js';
import { LOCAL_ROLES_FILE, loadLocalRoleOptions } from '../src/catalogo/localRoles.js';
import { provisionLocalRoles } from './provision-catalogo-local.mjs';

const admin = new pg.Client({ connectionString: LOCAL_DATABASE_URL });
const checks = [];
const fingerprint = () => readFile(LOCAL_ROLES_FILE).then((value) => createHash('sha256').update(value).digest('hex'));

async function snapshot() {
  const { rows } = await admin.query(`SELECT 'relations' AS kind,n.nspname||'.'||c.relname AS name,
    jsonb_build_array(c.relowner,c.relacl,c.relrowsecurity,c.relforcerowsecurity)::text AS value
    FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','bronze','silver','gold','catalogo_ops','storage')
    UNION ALL SELECT 'schema',nspname,jsonb_build_array(nspowner,nspacl)::text FROM pg_namespace
      WHERE nspname IN ('public','bronze','silver','gold','catalogo_ops','storage')
    UNION ALL SELECT 'policy',schemaname||'.'||tablename||'.'||policyname,to_jsonb(p)::text FROM pg_policies p
    UNION ALL SELECT 'migration',version,to_jsonb(m)::text FROM supabase_migrations.schema_migrations m
    UNION ALL SELECT 'role',rolname,to_jsonb(r)::text FROM pg_roles r WHERE rolname IN
      ('postgres','anon','authenticated','service_role','catalogo_api','catalogo_ingest','catalogo_reviewer','catalogo_publisher')
    ORDER BY kind,name`);
  return rows;
}

async function memberships() {
  return (await admin.query(`SELECT parent.rolname AS parent,member.rolname AS member,m.admin_option,m.inherit_option,m.set_option
    FROM pg_auth_members m JOIN pg_roles parent ON parent.oid=m.roleid JOIN pg_roles member ON member.oid=m.member
    WHERE parent.rolname IN ('catalogo_ingest_local','catalogo_reviewer_local')
      OR member.rolname IN ('catalogo_ingest_local','catalogo_reviewer_local') ORDER BY parent,member`)).rows;
}

async function denied(client, sql, values = []) {
  await client.query('SAVEPOINT denial');
  let error;
  try { await client.query(sql, values); } catch (failure) { error = failure; }
  await client.query('ROLLBACK TO SAVEPOINT denial');
  assert.equal(error?.code, '42501', `Expected 42501 for ${sql}`);
}

async function verifyLogin(kind) {
  const client = new pg.Client(await loadLocalRoleOptions(kind));
  try {
    await client.connect();
    const { rows: [identity] } = await client.query('SELECT session_user,current_user');
    assert.deepEqual(identity, { session_user: `catalogo_${kind}_local`, current_user: `catalogo_${kind}` });
    await client.query('BEGIN');
    await client.query('SELECT id,terms,retention_allowed FROM bronze.sources LIMIT 1');
    const key = `local-login-fixture-${randomUUID()}`;
    if (kind === 'reviewer') {
      const { rows: [source] } = await client.query(`INSERT INTO bronze.sources(source_key,kind,name,terms,retention_allowed)
        VALUES ($1,'local','Fixture local login','Fixture permission',true) RETURNING id`, [key]);
      const updated = await client.query("UPDATE bronze.sources SET terms='Revised fixture permission',retention_allowed=false WHERE id=$1", [source.id]);
      assert.equal(updated.rowCount, 1);
    } else {
      await denied(client, "INSERT INTO bronze.sources(source_key,kind,name) VALUES ($1,'local','Denied fixture')", [key]);
      await denied(client, "UPDATE bronze.sources SET terms='Denied fixture' WHERE false");
      await denied(client, 'UPDATE bronze.sources SET retention_allowed=true WHERE false');
    }
    await client.query('RESET ROLE');
    // RESET restores the startup role selected by connection options.
    assert.equal((await client.query('SELECT current_user')).rows[0].current_user, `catalogo_${kind}`);
    const forbidden = kind === 'ingest' ? ['catalogo_reviewer', 'catalogo_publisher', 'postgres']
      : ['catalogo_ingest', 'catalogo_publisher', 'postgres'];
    for (const role of forbidden) await denied(client, `SET ROLE ${role}`);
    await client.query('SET ROLE NONE');
    assert.equal((await client.query('SELECT current_user')).rows[0].current_user, `catalogo_${kind}_local`);
    await denied(client, 'SELECT id FROM bronze.sources LIMIT 1');
    await client.query(`SET ROLE catalogo_${kind}`);
    checks.push(`${kind}-identity-access-reset-and-escalation-denials`);
  } finally {
    try { await client.query('ROLLBACK'); } finally { await client.end(); }
  }
}

try {
  await admin.connect();
  const before = await snapshot();
  const initial = await provisionLocalRoles();
  const saved = await fingerprint();
  const firstMemberships = await memberships();
  await verifyLogin('reviewer');
  await verifyLogin('ingest');
  assert.equal((await provisionLocalRoles()).created, false);
  assert.equal(await fingerprint(), saved);
  assert.deepEqual(await memberships(), firstMemberships);
  assert.deepEqual(await snapshot(), before);
  checks.push('second-bootstrap-passwords-and-memberships-stable', 'public-catalog-storage-acl-rls-roles-migrations-unchanged');
  process.stdout.write(`${JSON.stringify({ target: 'local', created: initial.created, checks, fixtures: 'independent transactions rolled back' })}\n`);
} finally { await admin.end(); }
