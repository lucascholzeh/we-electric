import { open, readFile, readdir, link, unlink } from 'node:fs/promises';
import { randomBytes, randomUUID } from 'node:crypto';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { LOCAL_DATABASE_URL, assertLocalUrl } from '../src/localSafety.js';
import { LOCAL_ROLES, LOCAL_ROLES_FILE, LOCAL_PUBLISHER_FILE, LOCAL_PUBLISHER_ROLE, LOCAL_API_FILE, LOCAL_API_ROLE,
  localRoleError, parseLocalRoles, parseLocalPublisher, parseLocalApi } from '../src/catalogo/localRoles.js';

const MIGRATIONS = ['20261028025147', '20261028140817', '20261028185619', '20261030141958'];
const NAMES = Object.values(LOCAL_ROLES);
const ROLE_QUERY = `SELECT rolname,rolcanlogin,rolsuper,rolinherit,rolcreaterole,rolcreatedb,rolreplication,rolbypassrls,rolconnlimit,rolvaliduntil,rolconfig
  FROM pg_roles WHERE rolname=ANY($1::text[]) ORDER BY rolname`;

async function credentials(file, roles, random) {
  let contents;
  try { contents = await readFile(file, 'utf8'); }
  catch (error) {
    if (error.code !== 'ENOENT') throw localRoleError();
    if (roles.length) throw localRoleError('LOCAL_ROLES_INCONSISTENT');
    const passwords = [random(32).toString('hex'), random(32).toString('hex')];
    if (passwords[0] === passwords[1]) throw localRoleError();
    contents = `CATALOGO_INGEST_DATABASE_URL=postgresql://${NAMES[0]}:${passwords[0]}@127.0.0.1:15422/postgres\n`
      + `CATALOGO_REVIEWER_DATABASE_URL=postgresql://${NAMES[1]}:${passwords[1]}@127.0.0.1:15422/postgres\n`;
    parseLocalRoles(contents);
    // Persist before any CREATE ROLE; a failed transaction can reuse this file.
    const handle = await open(file, 'wx', 0o600);
    try { await handle.writeFile(contents, 'utf8'); await handle.sync(); }
    finally { await handle.close(); }
  }
  return parseLocalRoles(contents);
}

async function validateRoles(client, roleNames = LOCAL_ROLES) {
  const names = Object.values(roleNames);
  const { rows } = await client.query(ROLE_QUERY, [names]);
  if (rows.length !== names.length || rows.some((role) => !role.rolcanlogin || role.rolsuper || role.rolinherit || role.rolcreaterole
    || role.rolcreatedb || role.rolreplication || role.rolbypassrls || role.rolconnlimit !== -1
    || role.rolvaliduntil !== null || role.rolconfig !== null)) throw localRoleError('LOCAL_ROLES_INCONSISTENT');
  const memberships = await client.query(`SELECT member.rolname AS member,parent.rolname AS parent,
    m.admin_option,m.inherit_option,m.set_option FROM pg_auth_members m
    JOIN pg_roles member ON member.oid=m.member JOIN pg_roles parent ON parent.oid=m.roleid
    WHERE member.rolname=ANY($1::text[]) OR parent.rolname=ANY($1::text[])`, [names]);
  for (const [kind, name] of Object.entries(roleNames)) {
    const grants = memberships.rows.filter((row) => row.member === name);
    if (grants.length !== 1 || grants[0].parent !== `catalogo_${kind}` || grants[0].admin_option
      || grants[0].inherit_option || !grants[0].set_option) throw localRoleError('LOCAL_ROLES_INCONSISTENT');
    const administrators = memberships.rows.filter((row) => row.parent === name);
    if (administrators.length !== 1 || administrators[0].member !== 'postgres' || !administrators[0].admin_option
      || administrators[0].inherit_option || administrators[0].set_option) throw localRoleError('LOCAL_ROLES_INCONSISTENT');
  }
  const reachable = await client.query(`WITH RECURSIVE accessible(login,roleid) AS (
    SELECT rolname,oid FROM pg_roles WHERE rolname=ANY($1::text[])
    UNION SELECT a.login,m.roleid FROM accessible a JOIN pg_auth_members m ON m.member=a.roleid WHERE m.set_option OR m.inherit_option
  ) SELECT a.login,r.rolname AS role FROM accessible a JOIN pg_roles r ON r.oid=a.roleid
    WHERE r.rolname<>a.login ORDER BY a.login,r.rolname`, [names]);
  for (const [kind, name] of Object.entries(roleNames)) {
    const roles = reachable.rows.filter((row) => row.login === name);
    if (roles.length !== 1 || roles[0].role !== `catalogo_${kind}`) throw localRoleError('LOCAL_ROLES_INCONSISTENT');
  }
  // Shared dependencies include object ownership and ACL grants across databases.
  const dependencies = await client.query(`SELECT 1 FROM pg_shdepend d JOIN pg_roles r ON r.oid=d.refobjid
    WHERE d.refclassid='pg_authid'::regclass AND r.rolname=ANY($1::text[]) AND d.deptype IN ('a','o','i','r') LIMIT 1`, [names]);
  if (dependencies.rows.length) throw localRoleError('LOCAL_ROLES_INCONSISTENT');
  const settings = await client.query(`SELECT 1 FROM pg_db_role_setting s JOIN pg_roles r ON r.oid=s.setrole
    WHERE r.rolname=ANY($1::text[]) LIMIT 1`, [names]);
  if (settings.rows.length) throw localRoleError('LOCAL_ROLES_INCONSISTENT');
}

async function verifyLogin(Client, kind, options) {
  const client = new Client(options);
  try {
    await client.connect();
    const { rows: [identity] } = await client.query('SELECT session_user,current_user,current_database() AS database');
    if (identity.session_user !== (kind === 'api' ? LOCAL_API_ROLE : kind === 'publisher' ? LOCAL_PUBLISHER_ROLE : LOCAL_ROLES[kind]) || identity.current_user !== `catalogo_${kind}` || identity.database !== 'postgres') {
      throw localRoleError('LOCAL_ROLES_INCONSISTENT');
    }
  } finally { await client.end(); }
}

async function publishCredentials(file, contents, io) {
  const target = file instanceof URL ? fileURLToPath(file) : file;
  const staging = `${target}.tmp-${randomUUID()}`;
  let handle;
  let ownsStaging = false;
  try {
    handle = await io.open(staging, 'wx', 0o600);
    ownsStaging = true;
    await handle.writeFile(contents, 'utf8');
    await handle.sync();
    await handle.close();
    handle = undefined;
    try {
      // A hard link publishes the complete file atomically and refuses replacement.
      await io.link(staging, target);
      return contents;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      // A concurrent creator owns this path; validate and reuse it below.
      return await io.readFile(target, 'utf8');
    }
  } finally {
    try { if (handle) await handle.close(); }
    finally {
      // Never remove the final credential or another attempt's staging file.
      if (ownsStaging) await io.unlink(staging);
    }
  }
}

async function publisherCredentials(file, exists, random, originalOptions, io) {
  let contents;
  try { contents = await io.readFile(file, 'utf8'); }
  catch (error) {
    if (error.code !== 'ENOENT') throw localRoleError();
    if (exists) throw localRoleError('LOCAL_ROLES_INCONSISTENT');
    const password = random(32).toString('hex');
    contents = `CATALOGO_PUBLISHER_DATABASE_URL=postgresql://${LOCAL_PUBLISHER_ROLE}:${password}@127.0.0.1:15422/postgres\n`;
    parseLocalPublisher(contents);
    if (Object.values(originalOptions).some((value) => new URL(value.connectionString).password === password)) throw localRoleError();
    contents = await publishCredentials(file, contents, io);
  }
  const options = parseLocalPublisher(contents);
  if (Object.values(originalOptions).some((value) => new URL(value.connectionString).password === new URL(options.connectionString).password)) throw localRoleError();
  return options;
}

async function apiCredentials(file, exists, random, originalOptions, io) {
  let contents;
  try { contents = await io.readFile(file, 'utf8'); }
  catch (error) {
    if (error.code !== 'ENOENT') throw localRoleError();
    if (exists) throw localRoleError('LOCAL_ROLES_INCONSISTENT');
    const password = random(32).toString('hex');
    contents = `CATALOGO_API_DATABASE_URL=postgresql://${LOCAL_API_ROLE}:${password}@127.0.0.1:15422/postgres\n`;
    parseLocalApi(contents);
    if (Object.values(originalOptions).some((value) => new URL(value.connectionString).password === password)) throw localRoleError();
    contents = await publishCredentials(file, contents, io);
  }
  const options = parseLocalApi(contents);
  if (Object.values(originalOptions).some((value) => new URL(value.connectionString).password === new URL(options.connectionString).password)) throw localRoleError();
  return options;
}

export async function provisionLocalRoles({ file = LOCAL_ROLES_FILE, publisherFile = LOCAL_PUBLISHER_FILE,
  apiFile = LOCAL_API_FILE, includePublisher = false, includeApi = false, connectionString = LOCAL_DATABASE_URL,
  environment = process.env, random = randomBytes, publisherIO = {}, apiIO = {}, Client } = {}) {
  if (environment.WE_ENV !== undefined && environment.WE_ENV !== 'local') throw localRoleError('LOCAL_ONLY');
  let target;
  try { assertLocalUrl(connectionString, 'DATABASE_URL'); target = new URL(connectionString); }
  catch { throw localRoleError('INVALID_LOCAL_CONFIG'); }
  if (target.port !== '15422' || target.pathname !== '/postgres' || target.username !== 'postgres') throw localRoleError('INVALID_LOCAL_CONFIG');
  if (!Client) ({ default: { Client } } = await import('pg'));
  const client = new Client({ connectionString });
  let transaction = false;
  try {
    await client.connect();
    const { rows: [identity] } = await client.query('SELECT session_user,current_user,current_database() AS database');
    if (identity.session_user !== 'postgres' || identity.current_user !== 'postgres' || identity.database !== 'postgres') throw localRoleError('INVALID_LOCAL_CONFIG');
    const { rows: versions } = await client.query('SELECT version FROM supabase_migrations.schema_migrations ORDER BY version');
    const files = (await readdir(new URL('../supabase/migrations/', import.meta.url))).filter((name) => /^\d{14}_.+\.sql$/.test(name)).sort();
    const installed = versions.map((row) => row.version);
    if (installed.length < MIGRATIONS.length || installed.length > files.length
      || !MIGRATIONS.every((version, index) => installed[index] === version)
      || installed.some((version, index) => version !== files[index].slice(0, 14))
      || (includePublisher && !files.slice(0, installed.length).some((name) => name.endsWith('_catalogo_gold_publication.sql')))
      || (includeApi && !files.slice(0, installed.length).some((name) => name.endsWith('_catalogo_api_identifiers.sql')))) throw localRoleError('LOCAL_MIGRATIONS_REQUIRED');
    await client.query('BEGIN'); transaction = true;
    await client.query("SELECT pg_advisory_xact_lock(hashtext('catalogo-local-role-bootstrap'))");
    const { rows: roles } = await client.query(ROLE_QUERY, [NAMES]);
    if (roles.length !== 0 && roles.length !== 2) throw localRoleError('LOCAL_ROLES_INCONSISTENT');
    const options = await credentials(file, roles, random);
    if (!roles.length) {
      for (const [kind, name] of Object.entries(LOCAL_ROLES)) {
        // Identifiers are fixed constants; passwords are validated random hex.
        const password = new URL(options[kind].connectionString).password;
        await client.query(`CREATE ROLE ${name} LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '${password}'`);
        await client.query(`GRANT catalogo_${kind} TO ${name} WITH ADMIN FALSE, INHERIT FALSE, SET TRUE`);
      }
    }
    await validateRoles(client);
    if (roles.length) for (const kind of Object.keys(LOCAL_ROLES)) await verifyLogin(Client, kind, options[kind]);
    let publisherCreated = false;
    let publisherOptions;
    if (includePublisher) {
      const { rows: publishers } = await client.query(ROLE_QUERY, [[LOCAL_PUBLISHER_ROLE]]);
      publisherOptions = await publisherCredentials(publisherFile, publishers.length > 0, random, options,
        { open, readFile, link, unlink, ...publisherIO });
      publisherCreated = publishers.length === 0;
      if (publisherCreated) {
        const password = new URL(publisherOptions.connectionString).password;
        await client.query(`CREATE ROLE ${LOCAL_PUBLISHER_ROLE} LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '${password}'`);
        await client.query(`GRANT catalogo_publisher TO ${LOCAL_PUBLISHER_ROLE} WITH ADMIN FALSE, INHERIT FALSE, SET TRUE`);
      }
      await validateRoles(client, { publisher: LOCAL_PUBLISHER_ROLE });
      if (!publisherCreated) await verifyLogin(Client, 'publisher', publisherOptions);
    }
    let apiCreated = false;
    let apiOptions;
    if (includeApi) {
      const { rows: apis } = await client.query(ROLE_QUERY, [[LOCAL_API_ROLE]]);
      // Check a separately provisioned publisher too, without changing its file or login.
      let existingPublisher;
      if (!publisherOptions) {
        try { existingPublisher = parseLocalPublisher(await readFile(publisherFile, 'utf8')); }
        catch (error) { if (error.code !== 'ENOENT') throw error; }
      }
      apiOptions = await apiCredentials(apiFile, apis.length > 0, random,
        { ...options, ...((publisherOptions || existingPublisher) ? { publisher: publisherOptions || existingPublisher } : {}) },
        { open, readFile, link, unlink, ...apiIO });
      apiCreated = apis.length === 0;
      if (apiCreated) {
        const password = new URL(apiOptions.connectionString).password;
        await client.query(`CREATE ROLE ${LOCAL_API_ROLE} LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '${password}'`);
        await client.query(`GRANT catalogo_api TO ${LOCAL_API_ROLE} WITH ADMIN FALSE, INHERIT FALSE, SET TRUE`);
      }
      await validateRoles(client, { api: LOCAL_API_ROLE });
      if (!apiCreated) await verifyLogin(Client, 'api', apiOptions);
    }
    await client.query('COMMIT'); transaction = false;
    if (!roles.length) for (const kind of Object.keys(LOCAL_ROLES)) await verifyLogin(Client, kind, options[kind]);
    if (publisherCreated) await verifyLogin(Client, 'publisher', publisherOptions);
    if (apiCreated) await verifyLogin(Client, 'api', apiOptions);
    return { target: 'local', created: roles.length === 0, logins: [...NAMES, ...(includePublisher ? [LOCAL_PUBLISHER_ROLE] : []), ...(includeApi ? [LOCAL_API_ROLE] : [])],
      ...(includePublisher ? { publisherCreated } : {}), ...(includeApi ? { apiCreated } : {}) };
  } finally {
    if (transaction) await client.query('ROLLBACK');
    await client.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const args = process.argv.slice(2);
    if (args.some((arg) => !['--publisher', '--api'].includes(arg)) || new Set(args).size !== args.length) throw localRoleError('INVALID_LOCAL_ROLES');
    process.stdout.write(`${JSON.stringify({ success: true, data: await provisionLocalRoles({ includePublisher: args.includes('--publisher'), includeApi: args.includes('--api') }) })}\n`);
  }
  catch (error) {
    const codes = ['INVALID_LOCAL_ROLES', 'LOCAL_ROLES_INCONSISTENT', 'LOCAL_ONLY', 'INVALID_LOCAL_CONFIG', 'LOCAL_MIGRATIONS_REQUIRED'];
    process.stderr.write(`${JSON.stringify({ success: false, error: codes.includes(error.code) ? error.code : 'LOCAL_ROLE_BOOTSTRAP_FAILED' })}\n`);
    process.exitCode = 1;
  }
}
