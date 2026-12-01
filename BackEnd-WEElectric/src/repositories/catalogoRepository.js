import { getCatalogoPool } from '../database/catalogo.js'

export function createCatalogoRepository(getPool = getCatalogoPool) {
  return {
    async snapshot(requested = null) {
      const client = await getPool().connect()
      try {
        await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
        await client.query('SET LOCAL ROLE catalogo_api')
        await client.query("SET LOCAL statement_timeout='30s'; SET LOCAL lock_timeout='5s'")
        const { rows: [identity] } = await client.query(`SELECT current_user='catalogo_api' AND session_user<>'catalogo_api'
          AND NOT EXISTS(SELECT FROM pg_roles r WHERE (r.rolname=session_user AND
            (r.rolsuper OR r.rolbypassrls OR r.rolcreatedb OR r.rolcreaterole OR r.rolreplication OR r.rolinherit))
            OR (r.rolname NOT IN (session_user,'catalogo_api') AND pg_has_role(session_user,r.oid,'MEMBER')))
          AND (SELECT count(*)=1 AND bool_and(parent.rolname='catalogo_api' AND m.set_option
            AND NOT m.admin_option AND NOT m.inherit_option) FROM pg_auth_members m
            JOIN pg_roles member ON member.oid=m.member JOIN pg_roles parent ON parent.oid=m.roleid
            WHERE member.rolname=session_user)
          AND NOT EXISTS(SELECT FROM pg_shdepend d JOIN pg_roles r ON r.oid=d.refobjid
            WHERE d.refclassid='pg_authid'::regclass AND r.rolname=session_user AND d.deptype IN ('a','o','i','r')) AS restricted`)
        if (identity?.restricted !== true) throw new Error('CATALOGO_API_RESTRICTED_LOGIN_REQUIRED')
        const { rows: [meta] } = await client.query('SELECT * FROM gold.read_revision($1::uuid)', [requested])
        const revision = meta.revision_id
        const vehicles = await client.query('SELECT * FROM gold.read_vehicles($1::uuid)', [revision])
        const values = await client.query('SELECT * FROM gold.read_values($1::uuid)', [revision])
        const identifiers = await client.query('SELECT * FROM gold.read_identifiers($1::uuid)', [revision])
        await client.query('COMMIT')
        return { meta, vehicles: vehicles.rows, values: values.rows, identifiers: identifiers.rows }
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {})
        throw error
      } finally {
        client.release()
      }
    },
  }
}

export const catalogoRepository = createCatalogoRepository()
