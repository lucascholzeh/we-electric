import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { canonicalJson, toyotaBlock } from '../../src/catalogo/candidates/contract.js';
import { toyotaFixture } from './toyota.mjs';

const sha256 = value => createHash('sha256').update(value).digest('hex');
const scalar = async (client, sql, args = []) => Object.values((await client.query(sql, args)).rows[0])[0];
const fields = {
  fuelTankCapacity: 'fuel_tank_capacity', groundClearance: 'ground_clearance', height: 'vehicle_height',
  kerbWeight: 'kerb_weight', length: 'vehicle_length', thermalPower: 'thermal_power',
  thermalTorque: 'thermal_torque', wheelbase: 'wheelbase',
};
const paths = refs => refs.flatMap(ref => typeof ref === 'string'
  ? [`result.pages[${Number(ref.split('/')[0]) - 1}].items[${Number(ref.split('/')[1])}]`]
  : ref.itemIndexes.map(index => `result.pages[${ref.pageNumber - 1}].items[${index}]`));

// Expectations come from the closed source adapter and the immutable Stage 4
// operator proof, independently of Gold's snapshot, registry and projection.
export async function reconcileToyotaGold(db, revisionId) {
  const root = new URL('../../../.catalogo-local/toyota-silver-principal/', import.meta.url);
  const proof = async name => {
    const envelope = JSON.parse(await readFile(new URL(name, root), 'utf8'));
    assert.equal(envelope.format, 'toyota-principal-proof-v1');
    assert.equal(envelope.sha256, sha256(canonicalJson(envelope.data)), name);
    return envelope.data;
  };
  const keys = await proof('identity-keys.json'), staged = await proof('stage-list.json');
  const fixture = await toyotaFixture(), matrix = [];
  const identities = (await db.query('SELECT * FROM gold.vehicles WHERE revision_id=$1 ORDER BY vehicle_id', [revisionId])).rows;
  assert.deepEqual(identities.map(v => v.vehicle_id), [...keys.vehicleIds].sort());
  const checkEvidence = async (ids, expected) => {
    assert.equal(ids.length, 1);
    const evidence = (await db.query('SELECT id,artifact_id,locator_kind,locator FROM bronze.evidence WHERE id=$1', ids)).rows[0];
    assert(evidence); assert.equal(evidence.artifact_id, fixture.extraction.id);
    assert.equal(evidence.locator_kind, 'json_path'); assert.equal(evidence.locator, canonicalJson(expected));
    return evidence;
  };
  for (const stagedCandidate of staged.candidates) {
    const source = fixture.output.candidates[stagedCandidate.ordinal], block = toyotaBlock(source.locator.blockId);
    const proposal = await proof(`proposal-${stagedCandidate.id}.json`), applied = await proof(`apply-${stagedCandidate.id}.json`);
    assert.equal(proposal.candidateId, stagedCandidate.id);
    assert.equal(proposal.candidateSha256, sha256(canonicalJson(source)));
    assert.equal(proposal.identity.vehicleId, keys.vehicleIds[stagedCandidate.ordinal]);
    assert.deepEqual(proposal.identity.attributes, block.jointIdentity.attributes);
    const identity = identities.find(v => v.vehicle_id === proposal.identity.vehicleId);
    assert.equal(identity.family_id, keys.familyId);
    const attributeEvidence = {};
    for (const [attribute, value] of Object.entries(block.jointIdentity.attributes)) {
      const column = { brandName: 'brand_name', familyName: 'family_name', versionName: 'version_name', modelYear: 'model_year',
        manufactureYear: 'manufacture_year', powertrain: 'powertrain', engineName: 'engine_name', transmission: 'transmission', market: 'market' }[attribute];
      assert.deepEqual(identity[column], value);
      if (value !== null) attributeEvidence[attribute] = await checkEvidence(proposal.identity.evidence[attribute], paths(block.jointIdentity.evidence[attribute]));
    }
    const approved = proposal.fields.filter(f => f.decision === 'approve').sort((a, b) => a.sourceFieldKey.localeCompare(b.sourceFieldKey, 'en'));
    assert.deepEqual(approved.map(f => f.sourceFieldKey), Object.keys(fields).sort());
    assert.equal(applied.observationIds.length, 8);
    for (const [index, request] of approved.entries()) {
      const expected = source.fields[request.sourceFieldKey], observationId = applied.observationIds[index];
      const value = (await db.query('SELECT * FROM gold.values WHERE revision_id=$1 AND observation_id=$2', [revisionId, observationId])).rows[0];
      assert(value, `Missing pinned observation ${observationId}`);
      assert.equal(value.vehicle_id, proposal.identity.vehicleId); assert.equal(value.field, fields[request.sourceFieldKey]);
      assert.equal(value.state, 'confirmed'); assert.deepEqual(value.normalized_value, expected.value);
      assert.deepEqual(value.original_value, expected); assert.deepEqual(request.context, expected.context);
      const valueEvidence = await checkEvidence([value.evidence_id], paths(expected.evidence));
      const contextEvidence = {};
      for (const [axis, refs] of Object.entries(expected.contextEvidence)) contextEvidence[axis] = await checkEvidence(request.contextEvidence[axis], paths(refs));
      if (['thermalPower', 'thermalTorque'].includes(request.sourceFieldKey)) {
        assert.equal(value.context.fuel, 'ethanol'); assert.equal(value.context.qualifiers.component, 'thermal');
        assert.equal(value.context.qualifiers.engineSpeedRpm, expected.context.qualifiers.engineSpeedRpm);
        assert.equal(value.context.qualifiers.fuelCondition, '100%');
      }
      matrix.push({ vehicleId: value.vehicle_id, field: value.field, observationId, reviewId: applied.reviewId,
        value: value.normalized_value, valueEvidence, contextEvidence, attributeEvidence });
    }
  }
  assert.equal(matrix.length, 32);
  assert.deepEqual((await db.query('SELECT observation_id FROM gold.values WHERE revision_id=$1 ORDER BY observation_id', [revisionId])).rows.map(v => v.observation_id), matrix.map(v => v.observationId).sort());
  return matrix;
}

// Owner-only synthetic decision history, confined to a separately restored
// disposable database. All production Gold eligibility/proof functions stay
// unchanged. Existing source/evidence lineage is reused; these numeric review
// decisions are fixtures, not new documentary truth or a principal acceptance.
export async function exerciseGoldLifecycle({ db, management, reviewer, publisher, api, rpc, read, transaction, check }) {
  assert.match(await scalar(db, 'SELECT current_database()'), /^catalogo_gold_empty_[a-f0-9]{12}$/u);
  const functionHash = async () => scalar(db, `SELECT md5(string_agg(pg_get_functiondef(p.oid),'' ORDER BY p.oid))
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('gold','catalogo_ops') AND p.prokind='f'`);
  const originalFunctions = await functionHash();
  const seed = (await db.query(`SELECT r.*,to_jsonb(o) AS observation,to_jsonb(c) AS context
    FROM catalogo_ops.silver_reviews r JOIN catalogo_ops.silver_review_fields f ON f.review_id=r.id
    JOIN silver.observations o ON o.id=f.observation_id JOIN silver.contexts c ON c.id=o.context_id
    WHERE r.policy_version='toyota-technical-pdf-v1' AND f.source_field_key='height' ORDER BY r.id LIMIT 1`)).rows[0];
  assert(seed);
  const originalField = seed.request.fields.find(f => f.sourceFieldKey === 'height');
  const baseValue = seed.observation.normalized_value, resolvedValue = String(Number(baseValue) + 5);
  const subject = seed.subject_id, originalObservationId = seed.observation.id;
  const buildSql = 'SELECT catalogo_ops.build_gold_revision($1,$2)', validateSql = 'SELECT catalogo_ops.validate_revision($1,$2)';
  const activateSql = 'SELECT catalogo_ops.activate_revision($1,$2,$3,$4)', rollbackSql = 'SELECT catalogo_ops.rollback_revision($1,$2,$3,$4)';
  let activeEvent = null;
  const rowFor = rows => { const matches = rows.filter(v => v.vehicle_id === subject && v.field === 'vehicle_height'); assert.equal(matches.length, 1); return matches[0]; };
  const release = async label => {
    const revision = await rpc(reviewer, buildSql, [randomUUID(), `Synthetic lifecycle: ${label}`]);
    assert.equal(revision.vehicles, 4); assert.equal(revision.values, 32);
    await rpc(reviewer, validateSql, [revision.revisionId, `Synthetic lifecycle: ${label}`]);
    const event = await rpc(publisher, activateSql, [randomUUID(), revision.revisionId, activeEvent, `Synthetic lifecycle: ${label}`]);
    activeEvent = event.publicationId;
    const content = await scalar(db, 'SELECT content FROM gold.manifests WHERE revision_id=$1', [revision.revisionId]);
    const group = content.groups.find(g => g.vehicleId === subject && g.field === 'vehicle_height'); assert(group);
    return { ...revision, event, group, value: rowFor(await read(api, 'SELECT * FROM gold.read_values($1)', [revision.revisionId])) };
  };
  const append = async ({ id, decision = 'approve', value = baseValue, supersedes = null, resolved = [], contextId = null }) => {
    const head = (await db.query('SELECT id,sequence FROM catalogo_ops.silver_reviews WHERE candidate_id=$1 ORDER BY sequence DESC LIMIT 1', [seed.candidate_id])).rows[0];
    if (!contextId) {
      contextId = randomUUID();
      await db.query(`INSERT INTO silver.contexts SELECT (jsonb_populate_record(NULL::silver.contexts,$1::jsonb)).*`, [JSON.stringify({ ...seed.context, id: contextId })]);
    }
    const field = { ...originalField, decision, value, comparedObservationIds: [...resolved].sort(),
      ...(decision === 'approve' ? {} : { supersedesId: supersedes }) };
    const request = { ...seed.request, reviewKey: `gold-synthetic-${randomUUID()}`, expectedPreviousReviewId: head.id,
      action: decision === 'approve' ? 'approve_fields' : decision === 'correct' ? 'correct_fields' : 'resolve_conflict',
      reason: 'OWNER-SEEDED SYNTHETIC GOLD LIFECYCLE FIXTURE; not a documentary claim', fields: [field] };
    const reviewId = randomUUID();
    await db.query(`INSERT INTO catalogo_ops.silver_reviews(id,review_key,candidate_id,sequence,previous_review_id,action,proposal_sha256,
      policy_version,identity_snapshot,subject_id,reason,request)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`, [reviewId, request.reviewKey, seed.candidate_id, head.sequence + 1, head.id,
      request.action, sha256(canonicalJson(request)), seed.policy_version, seed.identity_snapshot, subject, request.reason, request]);
    await db.query(`INSERT INTO silver.observations(id,subject_id,field,context_id,state,original_value,normalized_value,evidence_id,supersedes_id,correction_reason,run_id)
      VALUES($1,$2,$3,$4,'confirmed',$5,$6,$7,$8,$9,$10)`, [id, subject, seed.observation.field, contextId, seed.observation.original_value,
      JSON.stringify(value), seed.observation.evidence_id, supersedes, supersedes ? request.reason : null, seed.observation.run_id]);
    await db.query(`INSERT INTO catalogo_ops.silver_review_fields(review_id,source_field_key,decision,reason,domain_field,intended_state,
      context_id,evidence_id,observation_id,context_evidence,compared_observation_ids,resolved_observation_ids)
      VALUES($1,'height',$2,$3,$4,'confirmed',$5,$6,$7,$8,$9,$10)`, [reviewId, decision, request.reason, seed.observation.field,
      contextId, seed.observation.evidence_id, id, originalField.contextEvidence, [...resolved].sort(), [...resolved].sort()]);
    return { id, contextId, reviewId };
  };
  const fixed = suffix => `00000000-0000-4000-8000-${suffix.padStart(12, '0')}`;
  const fixtureProof = { classification: 'owner-seeded synthetic Silver history; real Gold pipeline and unchanged source eligibility', subject, originalObservationId };
  let first, conflict, resolved, reopened, corrected;
  await check('integrated-same-transaction-approve-correct-reversed-uuid-dependencies', async () => {
    await db.query('BEGIN');
    try {
      const parent = await append({ id: fixed('90') });
      const child = await append({ id: fixed('10'), decision: 'correct', supersedes: parent.id, contextId: parent.contextId });
      const times = (await db.query('SELECT id,created_at FROM silver.observations WHERE id=ANY($1::uuid[]) ORDER BY id', [[parent.id, child.id]])).rows;
      assert.equal(times[0].id, child.id); assert.equal(times[0].created_at.valueOf(), times[1].created_at.valueOf());
      await db.query('COMMIT');
    } catch (error) { await db.query('ROLLBACK'); throw error; }
    first = await release('same-transaction causal correction');
    assert.equal(first.group.decision.state, 'confirmed'); assert.equal(first.group.decision.observationId, fixed('10'));
    assert.equal(first.value.normalized_value, baseValue);
  });
  await check('integrated-conflict-resolution-new-competitor-and-correction-use-real-readers', async () => {
    await append({ id: fixed('80'), value: String(Number(baseValue) + 1) });
    conflict = await release('different-context comparable conflict');
    assert.equal(conflict.group.decision.state, 'conflicting'); assert.equal(conflict.value.effective_state, 'conflicting');
    assert.equal(conflict.value.normalized_value, null);
    assert(new Set(conflict.group.history.map(h => h.contextId)).size > 1);
    await append({ id: fixed('05'), decision: 'resolve_conflict', value: resolvedValue, resolved: conflict.group.decision.participants });
    resolved = await release('exact participant resolution');
    assert.equal(resolved.value.effective_state, 'confirmed'); assert.equal(resolved.value.normalized_value, resolvedValue);
    assert.deepEqual(resolved.group.decision.participants, [fixed('05')]);
    const competitor = await append({ id: fixed('70'), value: String(Number(baseValue) + 2) });
    reopened = await release('new divergent competitor');
    assert.equal(reopened.value.effective_state, 'conflicting'); assert.equal(reopened.value.normalized_value, null);
    await append({ id: fixed('01'), decision: 'correct', value: resolvedValue, supersedes: competitor.id, contextId: competitor.contextId });
    corrected = await release('competitor corrected to equivalent value');
    assert.equal(corrected.value.effective_state, 'confirmed'); assert.equal(corrected.value.normalized_value, resolvedValue);
    assert.equal(await scalar(db, 'SELECT bool_and(state=\'confirmed\') FROM silver.observations WHERE subject_id=$1 AND field=\'vehicle_height\'', [subject]), true);
    assert.equal(conflict.group.history.length, 4);
    assert.deepEqual(corrected.group.decision.participants, [fixed('01'), fixed('05')]);
  });
  await check('rollback-restores-actually-substituted-historical-value-with-identical-history', async () => {
    const historical = async revision => scalar(db, `SELECT jsonb_build_object('manifest',(SELECT to_jsonb(m) FROM gold.manifests m WHERE revision_id=$1),
      'vehicles',(SELECT jsonb_agg(to_jsonb(v) ORDER BY vehicle_id) FROM gold.vehicles v WHERE revision_id=$1),
      'values',(SELECT jsonb_agg(to_jsonb(v) ORDER BY observation_id) FROM gold.values v WHERE revision_id=$1),
      'publishedAt',(SELECT published_at FROM gold.revisions WHERE id=$1))`, [revision]);
    const before = await historical(first.revisionId);
    assert.notEqual(corrected.value.normalized_value, first.value.normalized_value);
    const key = randomUUID(), args = [key, first.revisionId, activeEvent, 'Synthetic restore of substituted historical fact'];
    const event = await rpc(publisher, rollbackSql, args); activeEvent = event.publicationId;
    assert.equal(event.previousRevisionId, corrected.revisionId);
    assert.equal(rowFor(await read(api, 'SELECT * FROM gold.read_values(NULL)')).normalized_value, baseValue);
    assert.equal(rowFor(await read(api, 'SELECT * FROM gold.read_values($1)', [corrected.revisionId])).normalized_value, resolvedValue);
    assert.deepEqual(await historical(first.revisionId), before);
    assert.deepEqual(await rpc(publisher, rollbackSql, args), event);
  });
  await check('real-revocation-races-validation-and-publication-without-moving-active', async () => {
    const source = await scalar(db, "SELECT id FROM bronze.sources WHERE source_key='toyota'");
    const race = async (pool, sql, args) => {
      let pending, settled, pid;
      await db.query('BEGIN');
      try {
        await db.query('UPDATE bronze.sources SET retention_allowed=false WHERE id=$1', [source]);
        pending = transaction(pool, client => { pid = client.processID; return scalar(client, sql, args); });
        settled = pending.then(value => ({ value }), error => ({ error }));
        const until = Date.now() + 5000;
        while (!pid || !await scalar(management, 'SELECT $1=ANY(pg_blocking_pids($2))', [db.processID, pid])) {
          if (Date.now() > until) throw Error('Release did not wait for the real uncommitted revocation');
          await new Promise(resolve => setTimeout(resolve, 20));
        }
        await db.query('COMMIT');
        const result = await settled; assert(result.error); assert.match(result.error.message, /GOLD_AUTHORITY_REVOKED|GOLD_STALE_REVISION|GOLD_EMPTY_REVISION/u);
      } finally {
        await db.query('ROLLBACK'); if (settled) await settled;
        await db.query('UPDATE bronze.sources SET retention_allowed=true WHERE id=$1', [source]);
      }
    };
    const draft = await rpc(reviewer, buildSql, [randomUUID(), 'Synthetic concurrent validation target']);
    await race(reviewer, validateSql, [draft.revisionId, 'Overlapping actual revocation']);
    assert.equal(await scalar(db, 'SELECT status FROM gold.revisions WHERE id=$1', [draft.revisionId]), 'draft');
    await rpc(reviewer, validateSql, [draft.revisionId, 'Authorized after restoration']);
    await race(publisher, activateSql, [randomUUID(), draft.revisionId, activeEvent, 'Overlapping actual publication revocation']);
    assert.equal(await scalar(db, 'SELECT publication_id FROM gold.active_revision'), activeEvent);
    assert.equal(await scalar(db, 'SELECT status FROM gold.revisions WHERE id=$1', [draft.revisionId]), 'validated');
    assert.equal(await scalar(db, 'SELECT count(*)::int FROM catalogo_ops.publications WHERE revision_id=$1', [draft.revisionId]), 0);
  });
  assert.equal(await functionHash(), originalFunctions);
  return { ...fixtureProof, functionsUnchanged: true,
    revisions: [first, conflict, resolved, reopened, corrected].map(r => ({ revisionId: r.revisionId, digest: r.digest, decision: r.group.decision, effectiveState: r.value.effective_state })) };
}
