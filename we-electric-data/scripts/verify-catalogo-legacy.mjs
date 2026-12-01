// Isolated, disposable local database: no existing catalogue/auth row is changed.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { importLegacyBaseline } from '../src/catalogo/legacyBaseline.js';
process.env.WE_ENV = 'local';
const { databaseOptions } = await import('../src/config.js');
const { default: pg } = await import('pg');
const options = databaseOptions();
const suffix = randomBytes(5).toString('hex');
const database = `catalogo_fixture_${suffix}`;
const testRoles = ['catalogo_api', 'catalogo_ingest', 'catalogo_reviewer', 'catalogo_publisher'].map((role) => `${role}_${suffix}`);
const admin = new pg.Client(options);
let fixture;
let created = false;

async function captureAuth() {
  const result = {};
  for (const table of ['usuarios', 'usuario_tipos_veiculo', 'perfis_condutor']) {
    result[table] = {
      rows: (await fixture.query(`SELECT to_jsonb(t) AS row FROM public.${table} t ORDER BY 1::text`)).rows,
      columns: (await fixture.query(`SELECT column_name,data_type,is_nullable,column_default FROM information_schema.columns
        WHERE table_schema='public' AND table_name=$1 ORDER BY ordinal_position`, [table])).rows,
      privileges: (await fixture.query(`SELECT relacl,relrowsecurity FROM pg_class WHERE oid=$1::regclass`, [`public.${table}`])).rows,
      constraints: (await fixture.query(`SELECT pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conrelid=$1::regclass ORDER BY 1`, [`public.${table}`])).rows,
    };
  }
  return result;
}

try {
  await admin.connect();
  await admin.query(`CREATE DATABASE ${database}`);
  created = true;
  const url = new URL(options.connectionString);
  url.pathname = `/${database}`;
  fixture = new pg.Client({ ...options, connectionString: url.href });
  await fixture.connect();
  // Minimal Storage shape in the isolated legacy DB. Actual Storage/RLS policies
  // are separately exercised against Supabase in verify-catalogo-schema.mjs.
  await fixture.query(`CREATE SCHEMA storage;
    CREATE TABLE storage.buckets(id text PRIMARY KEY,name text NOT NULL,public boolean,file_size_limit bigint);
    CREATE TABLE storage.objects(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),bucket_id text REFERENCES storage.buckets,name text);
    ALTER TABLE storage.buckets ENABLE ROW LEVEL SECURITY;
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;`);
  const legacySql = await readFile(new URL('../../BackEnd-WEElectric/src/database/init.sql', import.meta.url), 'utf8');
  await fixture.query(legacySql);
  await fixture.query(`ALTER TABLE public.car_specs ADD COLUMN potencia_cv integer, ADD COLUMN consumo_eletrico numeric, ADD COLUMN campo_extra jsonb;
    ALTER TABLE public.combustion_vehicles ADD COLUMN autodata_id text;
    CREATE TABLE public.combustion_brands(id integer PRIMARY KEY,nome text);
    INSERT INTO public.usuarios(id,nome_completo,sexo,data_nascimento,email,senha_hash,rua,numero,bairro,cidade,estado,cep)
      VALUES ('10000000-0000-0000-0000-000000000001','Pessoa fixture','outro','1990-01-01','fixture@example.invalid','test-fixture-hash','Rua fixture','1','Bairro','Cidade','SP','00000000');
    INSERT INTO public.usuario_tipos_veiculo(usuario_id,tipo) VALUES ('10000000-0000-0000-0000-000000000001','combustao');
    INSERT INTO public.perfis_condutor(usuario_id,possui_carro,perfil_deslocamento,km_mensal_medio,frequencia_viagens_longas,faixa_investimento,passageiros_frequentes,prioridade,uso_principal)
      VALUES ('10000000-0000-0000-0000-000000000001','sim','cidade_curta',1000,'nunca','nao_definido',2,'economia','misto');
    INSERT INTO public.brands(id,nome,slug) VALUES (1,'Marca fixture','marca-fixture');
    INSERT INTO public.cars(id,brand_id,modelo,ano,combustivel) VALUES (1,1,'Mesmo nome',2010,'hibrido');
    INSERT INTO public.car_specs(car_id,potencia_cv,consumo_eletrico,campo_extra) VALUES (1,123,45.6,'{"legacy_extra":9007199254740993}');
    INSERT INTO public.price_history(id,car_id,preco) VALUES (1,1,12345.67);
    INSERT INTO public.scraping_metadata(id,car_id,fonte,url) VALUES (1,1,'fixture','https://fixture.invalid');
    INSERT INTO public.combustion_vehicles(id,nome,marca,consumo,ano,autodata_id) VALUES (1,'Mesmo nome','Marca fixture',10,NULL,'external-multi-year');
    INSERT INTO public.combustion_brands(id,nome) VALUES (1,'Marca fixture');`);
  const before = await captureAuth();
  const migrationDir = new URL('../supabase/migrations/', import.meta.url);
  const names = (await readdir(migrationDir)).filter((name) => /^\d{14}_[a-z0-9_]+\.sql$/.test(name)).sort();
  for (const name of names) {
    let sql = await readFile(new URL(name, migrationDir), 'utf8');
    // Roles are cluster-wide; only these four role identifiers are namespaced
    // for a repeatable test alongside the real installed local catalogue.
    for (const [index, role] of ['catalogo_api', 'catalogo_ingest', 'catalogo_reviewer', 'catalogo_publisher'].entries()) {
      sql = sql.replace(new RegExp(`\\b${role}\\b`, 'g'), testRoles[index]);
    }
    await fixture.query(sql);
  }
  assert.deepEqual(await captureAuth(), before);
  const first = await importLegacyBaseline(fixture, { captureKey: 'fixture-capture' });
  const replay = await importLegacyBaseline(fixture, { captureKey: 'fixture-capture' });
  assert.equal(first.snapshots, 7);
  assert.equal(first.newVehicles, 2);
  assert.equal(replay.newVehicles, 0);
  assert.equal(replay.captureId, first.captureId);
  assert.deepEqual(await captureAuth(), before);
  const { rows: maps } = await fixture.query('SELECT origin,legacy_id,vehicle_id FROM silver.legacy_map ORDER BY origin');
  assert.equal(maps.length, 2);
  assert.equal(new Set(maps.map((map) => map.vehicle_id)).size, 2);
  assert.ok(maps.every((map) => map.legacy_id === '1'));
  const { rows: [preserved] } = await fixture.query(`SELECT raw->>'potencia_cv' AS power,raw->>'consumo_eletrico' AS old_consumption,
    raw->>'numero_lugares' AS seats,raw->'campo_extra'->>'legacy_extra' AS large_number FROM bronze.legacy_snapshots WHERE origin='car_specs'`);
  assert.deepEqual(preserved, { power: '123', old_consumption: '45.6', seats: '5', large_number: '9007199254740993' });
  assert.equal((await fixture.query('SELECT count(*)::int AS count FROM silver.observations')).rows[0].count, 0);
  assert.equal((await fixture.query('SELECT count(*)::int AS count FROM gold.revisions')).rows[0].count, 0);
  assert.equal((await fixture.query("SELECT count(*)::int AS count FROM bronze.legacy_snapshots WHERE origin IN ('usuarios','usuario_tipos_veiculo','perfis_condutor')")).rows[0].count, 0);
  assert.ok((await fixture.query('SELECT * FROM silver.vehicles')).rows.every((row) => row.resolution_state === 'pending' && row.model_year === null && row.powertrain === null && row.family_id === null));
  await fixture.query("INSERT INTO public.combustion_brands(id,nome) VALUES (2,'Marca posterior')");
  await assert.rejects(importLegacyBaseline(fixture, { captureKey: 'fixture-capture' }), /new captureKey/);
  assert.equal((await fixture.query('SELECT count(*)::int AS count FROM bronze.legacy_snapshots')).rows[0].count, 7);
  await fixture.query('DELETE FROM public.combustion_brands WHERE id=2');
  await fixture.query('DELETE FROM public.price_history WHERE id=1');
  await assert.rejects(importLegacyBaseline(fixture, { captureKey: 'fixture-capture' }), /new captureKey/);
  await fixture.query('INSERT INTO public.price_history(id,car_id,preco,registrado_em) SELECT 1,1,12345.67,(raw->>\'registrado_em\')::timestamptz FROM bronze.legacy_snapshots WHERE origin=\'price_history\'');
  await fixture.query("UPDATE public.car_specs SET potencia_cv=124 WHERE car_id=1");
  await assert.rejects(importLegacyBaseline(fixture, { captureKey: 'fixture-capture' }), /different catalogue data/);
  const next = await importLegacyBaseline(fixture, { captureKey: 'fixture-capture-next' });
  assert.equal(next.newVehicles, 0);
  assert.equal((await fixture.query('SELECT count(*)::int AS count FROM bronze.legacy_snapshots')).rows[0].count, 14);
  assert.deepEqual(await captureAuth(), before);
  process.stdout.write(JSON.stringify({ target: 'isolated-local-database', migrationOnLegacy: true,
    snapshots: first.snapshots, mappedVehicles: maps.length, replay: 'idempotent', history: 'preserved',
    authRowsStructurePermissions: 'unchanged', technicalAssertionsPromoted: 0 }) + '\n');
} finally {
  if (fixture) await fixture.end();
  if (created) await admin.query(`DROP DATABASE ${database} WITH (FORCE)`);
  for (const role of testRoles) await admin.query(`DROP ROLE IF EXISTS ${role}`);
  await admin.end();
}
