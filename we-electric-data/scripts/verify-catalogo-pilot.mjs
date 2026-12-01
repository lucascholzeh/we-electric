// Bounded Stage 8 audit: SELECT only, preserved local bytes, no dotenv or acquisition.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import pg from 'pg';
import { assertLocalUrl, LOCAL_DATABASE_URL } from '../src/localSafety.js';
import { canonicalJson } from '../src/catalogo/extraction/persist.js';
import { validatePilotManifest } from '../src/catalogo/pilot/manifest.js';

const root = new URL('../../', import.meta.url);
const reportDirectory = new URL('.catalogo-local/pilot/', root);
const sha256 = value => createHash('sha256').update(value).digest('hex');
const paths = refs => refs.map(ref => {
  const [page, item] = ref.split('/').map(Number);
  return `result.pages[${page - 1}].items[${item}]`;
});
const expectedIds = [
  ['bd476349-66a0-4c6e-90a3-c9aa9cc080e1', '87006576-d030-4c80-941d-ff46f6f17b9c'],
  ['848ccdc3-fc62-4c40-94e3-d9461fd86e15', '30a1936b-4428-4ab4-867b-644d50aafc70'],
  ['11fb63dc-e030-4bab-9484-cbe815fbb142', '3e613cc8-1c90-4c13-a1c5-762dc1a0c0f8'],
];
const columns = { brandName: 'brand_name', familyName: 'family_name', versionName: 'version_name', modelYear: 'model_year',
  market: 'market', engineName: 'engine_name', transmission: 'transmission' };
const report = { format: 'catalogo-pilot-verification-v1', checkedAt: new Date().toISOString(),
  scope: 'three_toyota_documentary_classifications_only', databaseReadOnly: true, checks: [] };
const client = new pg.Client({ connectionString: assertLocalUrl(LOCAL_DATABASE_URL, 'DATABASE_URL'),
  options: '-c default_transaction_read_only=on', connectionTimeoutMillis: 5000, statement_timeout: 15000 });
let connected = false, failure;
try {
  assert.equal(process.argv.length, 2, 'This verifier accepts no URL, credentials or override arguments');
  const bytes = await readFile(new URL('we-electric-data/pilot/manifest.json', root));
  const manifest = JSON.parse(bytes), validation = validatePilotManifest(manifest);
  report.manifestSha256 = sha256(bytes); report.validation = validation;
  assert.equal(validation.valid, true, 'Invalid documentary manifest');
  assert.equal(manifest.entries.length, 3, 'This local evidence audit is bounded to the three documented Toyota ICE');
  assert.equal(manifest.goldRevisionId, '73c4e4d6-0228-4d99-a506-ff03c39b8871');
  const layout = JSON.parse(await readFile(new URL('docs/catalogo/fixtures/toyota-corolla-cross-my26-12p-v1-layout.json', root), 'utf8'));
  await client.connect(); connected = true;
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  assert.equal((await client.query('SHOW transaction_read_only')).rows[0].transaction_read_only, 'on');
  assert.equal((await client.query('SHOW default_transaction_read_only')).rows[0].default_transaction_read_only, 'on');
  for (const entry of manifest.entries) {
    const ordinal = expectedIds.findIndex(([candidate, vehicle]) => candidate === entry.candidateId && vehicle === entry.vehicleId) + 1;
    assert.ok(ordinal > 0, 'Identity outside the reviewed inventory');
    const block = layout.blocks[ordinal], expectedIdentity = { ...block.jointIdentity.attributes };
    delete expectedIdentity.manufactureYear; delete expectedIdentity.powertrain;
    assert.deepEqual(entry.identity, { ...expectedIdentity, yearKind: 'model_year' });
    assert.deepEqual(entry.classification, { status: 'documentary_proposed', powertrain: 'ICE', assertion: 'combustion_only' });
    assert.equal(entry.source.extractionArtifactId, layout.source.extractionArtifactId);
    assert.equal(entry.source.envelopeSha256, layout.source.extractionSha256);
    assert.equal(entry.source.envelopeFile, '.catalogo-local/firecrawl-pdf-operation/result-envelope.json');
    assert.equal(entry.decisionDocument, 'docs/catalogo/etapa8-inventario-evidencias.md#primeiro-bloco-do-manifesto');
    const evidence = block.jointIdentity.evidence;
    assert.deepEqual(entry.references, {
      identity: paths([...evidence.brandName, ...evidence.familyName, ...evidence.versionName]),
      modelYear: paths(evidence.modelYear), market: paths(evidence.market),
      powertrain: paths(['9/23', ...block.anchor, '9/39', '9/41', '9/77']),
      engineName: paths(evidence.engineName), transmission: paths(evidence.transmission),
    });
    const envelopeBytes = await readFile(new URL(entry.source.envelopeFile, root));
    assert.equal(sha256(envelopeBytes), entry.source.envelopeSha256, 'Preserved envelope hash mismatch');
    const envelope = JSON.parse(envelopeBytes), passages = {};
    for (const [field, references] of Object.entries(entry.references)) {
      passages[field] = references.map(reference => {
        const [, page, item] = /^result\.pages\[(\d+)\]\.items\[(\d+)\]$/u.exec(reference);
        const value = envelope.result.pages[Number(page)]?.items[Number(item)];
        assert.ok(value && typeof value.str === 'string' && value.str.trim(), 'Missing documentary locator');
        return { locator: reference, text: value.str };
      });
    }
    assert.ok(passages.powertrain.some(passage => passage.text === 'Combustão'));
    assert.ok(passages.powertrain.some(passage => passage.text === 'N/A'));
    assert.ok(passages.modelYear.some(passage => passage.text === 'FICHA TÉCNICA COROLLA CROSS MY26'));
    const [documentPath, anchor] = entry.decisionDocument.split('#');
    const documentBytes = await readFile(new URL(documentPath, root));
    assert.ok(documentBytes.toString('utf8').includes('### Primeiro bloco do manifesto') && anchor === 'primeiro-bloco-do-manifesto');
    const rows = (await client.query(`SELECT to_jsonb(v) AS vehicle, to_jsonb(g) AS gold_vehicle,
      f.brand_name,f.name AS family_name,c.id AS candidate_id,c.ordinal,c.payload,c.candidate_sha256,
      b.id AS batch_id,b.extraction_artifact_id,b.canonical_result_sha256,a.sha256 AS extraction_sha256,
      r.id AS review_id,r.subject_id AS review_subject_id
      FROM silver.vehicles v JOIN silver.families f ON f.id=v.family_id
      JOIN silver.candidates c ON c.id=$2 JOIN silver.candidate_batches b ON b.id=c.batch_id
      JOIN bronze.artifacts a ON a.id=b.extraction_artifact_id
      JOIN LATERAL (SELECT id,subject_id FROM catalogo_ops.silver_reviews
        WHERE candidate_id=c.id ORDER BY sequence DESC LIMIT 1) r ON r.subject_id=v.id
      JOIN gold.vehicles g ON g.vehicle_id=v.id AND g.revision_id=$3
      WHERE v.id=$1`, [entry.vehicleId, entry.candidateId, manifest.goldRevisionId])).rows;
    assert.equal(rows.length, 1, 'Vehicle/candidate/review/batch/Gold chain missing');
    const row = rows[0];
    assert.equal(row.ordinal, ordinal);
    assert.equal(row.extraction_artifact_id, entry.source.extractionArtifactId);
    assert.equal(row.extraction_sha256, entry.source.envelopeSha256);
    assert.equal(row.canonical_result_sha256, sha256(canonicalJson(envelope.result)));
    assert.equal(row.candidate_sha256, sha256(canonicalJson(row.payload)));
    for (const [key, column] of Object.entries(columns)) {
      const silverValue = key === 'brandName' ? row.brand_name : key === 'familyName' ? row.family_name : row.vehicle[column];
      assert.deepEqual(silverValue, entry.identity[key], `Silver identity mismatch: ${key}`);
      assert.deepEqual(row.gold_vehicle[column], entry.identity[key], `Gold identity mismatch: ${key}`);
      assert.deepEqual(row.payload.proposedIdentity[key], entry.identity[key], `Candidate identity mismatch: ${key}`);
    }
    // Documentary classification does not promote or infer canonical powertrain.
    assert.equal(row.vehicle.powertrain, null); assert.equal(row.gold_vehicle.powertrain, null);
    assert.equal(row.payload.proposedIdentity.powertrain, null);
    report.checks.push({ vehicleId: entry.vehicleId, candidateId: entry.candidateId, batchId: row.batch_id,
      reviewId: row.review_id, extractionArtifactId: row.extraction_artifact_id, envelopeSha256: row.extraction_sha256,
      canonicalResultSha256: row.canonical_result_sha256, classification: entry.classification,
      canonicalPowertrain: { silver: row.vehicle.powertrain, gold: row.gold_vehicle.powertrain },
      decisionDocument: entry.decisionDocument, decisionDocumentSha256: sha256(documentBytes), passages });
  }
  await client.query('COMMIT');
  report.success = true;
} catch (error) {
  failure = error; report.success = false;
  // Keep connection strings, arbitrary server messages and stacks out of output/proof.
  report.failure = { code: typeof error.code === 'string' ? error.code : 'PILOT_VERIFICATION_FAILED' };
  if (connected) await client.query('ROLLBACK').catch(() => {});
} finally {
  await client.end().catch(() => {});
  await mkdir(reportDirectory, { recursive: true });
  const name = `verification-${new Date().toISOString().replaceAll(/[:.]/gu, '-')}-${randomUUID()}.json`;
  await writeFile(new URL(name, reportDirectory), JSON.stringify(report, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  process.stdout.write(JSON.stringify({ success: report.success, verifiedEntries: report.checks.length,
    complete: report.validation?.complete ?? false, compositionComplete: report.validation?.compositionComplete ?? false,
    coverage: report.validation?.coverage ?? null,
    report: `.catalogo-local/pilot/${name}`, ...(failure ? { error: report.failure.code } : {}) }) + '\n');
}
if (failure) process.exitCode = 1;
