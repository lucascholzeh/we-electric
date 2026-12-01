import { candidateHash, candidateError, canonicalJson, validateReviewProposal, fieldMapping,
  POLICY_VERSION, NUMERIC_POLICY_VERSION, WORKBOOK_POLICY_VERSION, MANUFACTURER_POLICY_VERSION, MANUFACTURER_LAYOUT_ID,
  manufacturerBlock, toyotaBlock, TOYOTA_LAYOUT_ID, TOYOTA_POLICY_VERSION, LAYOUT_ID, validNumericValue } from './contract.js';
import { toyotaReferences } from '../extraction/toyotaPdf.js';
import { BYD_POLICY_VERSION, isBydLayout, uuidSchema } from './contract.js';
import { WORKBOOK_SOURCE_KEY } from '../localWorkbookDeposit.js';
import { prepareCandidateBatch, resolvePdfReference } from './persist.js';
import { isDocumentaryPolicy } from './contract.js';
import { validateDocumentarySnapshot } from './documentary.js';

export const REVIEW_IO_LIMITS = Object.freeze({ artifacts: 32, bytes: 128 * 1024 * 1024 });

const identityFields = { brandName: 'brandLabel', familyName: 'modelLabel', versionName: 'versionLabel',
  engineName: 'engineLabel', transmission: 'transmissionLabel' };
const promoted = (field) => !['defer', 'reject'].includes(field.decision);
const flattened = (context) => { const { qualifiers, ...rest } = context; return { ...rest, ...qualifiers }; };
const same = (a, b) => canonicalJson(a) === canonicalJson(b);
const manufacturer = (prepared) => prepared.layout.layoutId === MANUFACTURER_LAYOUT_ID;
const toyota = (prepared) => prepared.layout.layoutId === TOYOTA_LAYOUT_ID;
const technicalDocument = (prepared) => manufacturer(prepared) || toyota(prepared);
const sourceContextFor = (prepared, field) => technicalDocument(prepared) ? flattened(field.context)
  : { ...field.context, documentEdition: prepared.layout.edition.value };
const fieldRefs = (prepared, field) => technicalDocument(prepared) ? field.evidence : field.evidence.itemIndexes.length ? [field.evidence] : [];

function pathsFor(result, refs) { return refs.flatMap((ref) => resolvePdfReference(result, ref).map((v) => v.path)); }
function preparedPaths(prepared, refs) {
  const paths = pathsFor(prepared.result, refs);
  return technicalDocument(prepared) ? [...new Set(paths)] : paths;
}
function evidenceId(artifactId, paths) {
  const hex = candidateHash(canonicalJson([artifactId, paths]));
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
function contextReferences(prepared, field, key) {
  if (technicalDocument(prepared)) return field.contextEvidence[key] ?? [];
  if (key === 'documentEdition') return [{ pageNumber: prepared.layout.edition.page, itemIndexes: prepared.layout.edition.itemIndexes }];
  return field.contextEvidence[key] ?? [];
}

// Suggestions use exact resolved paths and deterministic UUIDs. The proposal
// must name those UUIDs explicitly; check never inserts them.
export function suggestedContextEvidence(prepared, candidate, policyVersion = NUMERIC_POLICY_VERSION) {
  const result = {};
  for (const [key, field] of Object.entries(candidate.fields)) {
    if (!fieldMapping(policyVersion, prepared.layout.layoutId, key, candidate.locator.blockId)) continue;
    result[key] = {};
    const context = sourceContextFor(prepared, field);
    for (const [attribute, value] of Object.entries(context)) {
      if (value === null) continue;
      const refs = contextReferences(prepared, field, attribute);
      if (refs.length) result[key][attribute] = [evidenceId(prepared.extraction.id, preparedPaths(prepared, refs))];
    }
  }
  return result;
}

export function suggestedManufacturerIdentityEvidence(prepared, candidate) {
  if (!manufacturer(prepared)) return {};
  const block = manufacturerBlock(candidate.locator.blockId);
  return Object.fromEntries(Object.entries(block.identityEvidence).filter(([, refs]) => refs.length)
    .map(([key, refs]) => [key, [evidenceId(prepared.extraction.id, preparedPaths(prepared, refs))]]));
}

export function suggestedToyotaIdentityEvidence(prepared, candidate) {
  if (!toyota(prepared)) return {};
  const block = toyotaBlock(candidate.locator.blockId);
  return Object.fromEntries(Object.entries(block.jointIdentity.evidence).map(([key, refs]) =>
    [key, [evidenceId(prepared.extraction.id, preparedPaths(prepared, toyotaReferences(refs)))]]));
}

export function validateToyotaField(field, source, mapping) {
  const { domain, ...context } = mapping;
  if (source.promotion !== 'numeric' || source.domain !== domain || source.diagnostics.length || source.readingState !== 'parsed'
    || field.state !== 'confirmed' || !validNumericValue(field.value, domain) || !/^[0-9]+(?:\.[0-9]+)?$/u.test(field.value ?? '')
    || field.value !== source.value || !same(field.context, source.context) || !same(field.context, context)) throw candidateError('SILVER_CONTEXT_INCOMPATIBLE');
}

export function validateManufacturerField(field, source, mapping) {
  if (source.promotion !== 'numeric' || source.diagnostics.length || source.readingState !== 'parsed'
    || field.state !== 'confirmed' || !/^[0-9]+(?:\.[0-9]+)?$/u.test(field.value ?? '')
    || !validNumericValue(field.value, mapping.domain) || !same(field.context, source.context)
    || !same(field.context, { unit: mapping.unit, fuel: null, scenario: null, cycle: null, mode: null, qualifiers: mapping.qualifiers })) throw candidateError('SILVER_CONTEXT_INCOMPATIBLE');
}

function expectedEvidence(prepared, field, key) {
  const paths = preparedPaths(prepared, contextReferences(prepared, field, key));
  if (!paths.length) return null;
  return { id: evidenceId(prepared.extraction.id, paths), artifactId: prepared.extraction.id, locator: JSON.stringify(paths) };
}

// Known source dimensions are immutable. Complements may fill unknown values,
// except fuel/mode whose meaning is fixed for equivalent electric measurements.
export function validateNumericField(field, source, mapping, candidate, prepared) {
  const sourceContext = { ...source.context, documentEdition: prepared.layout.edition.value };
  const values = flattened(field.context);
  const expected = { ...mapping };
  delete expected.domain;
  if (mapping.fuelGroup === 'gasoline_or_diesel') {
    const code = candidate.fields.fuelCode;
    expected.fuel = { F: 'gasoline', G: 'gasoline', D: 'diesel' }[code?.text] ?? null;
    if (expected.fuel !== null && (!code?.evidence?.itemIndexes.length
      || !same(source.contextEvidence.fuel, [source.header && { pageNumber: source.header.pageNumber, itemIndexes: source.header.itemIndexes }, code.evidence]))) {
      throw candidateError('SILVER_CONTEXT_INCOMPATIBLE');
    }
  }
  for (const [key, value] of Object.entries(expected)) {
    if (sourceContext[key] !== value) throw candidateError('SILVER_CONTEXT_INCOMPATIBLE');
  }
  for (const [key, value] of Object.entries(sourceContext)) {
    if (value !== null && values[key] !== value) throw candidateError('SILVER_CONTEXT_INCOMPATIBLE');
  }
  if ((mapping.domain === 'equivalent_electric_consumption' || mapping.domain === 'electric_range')
    && (values.fuel !== null || values.mode !== 'electric')) throw candidateError('SILVER_CONTEXT_INCOMPATIBLE');
  if (mapping.domain === 'equivalent_electric_consumption' && values.referenceFuelLabel !== mapping.referenceFuelLabel
    || mapping.fuelGroup === 'gasoline_or_diesel' && values.fuel !== null && !['gasoline', 'diesel'].includes(values.fuel)) throw candidateError('SILVER_CONTEXT_INCOMPATIBLE');
  if (field.state === 'confirmed' && !validNumericValue(field.value, mapping.domain)
    || field.state !== 'confirmed' && field.value !== null
    || source.readingState === 'marker_unresolved') throw candidateError('SILVER_VALUE_INVALID');
  if (field.state === 'confirmed' && (source.readingState !== 'parsed'
    || !validNumericValue(source.value, mapping.domain) || source.evidence.itemIndexes.length !== 1)) throw candidateError('SILVER_VALUE_INVALID');
  if (field.state === 'missing' && !['absent_text', 'empty_text'].includes(source.readingState)
    || field.state === 'invalid' && !['parsed', 'invalid_value'].includes(source.readingState)) throw candidateError('SILVER_VALUE_INVALID');
}

// Accepted evidence locators are exact extraction item paths or explicit UTF-8
// byte ranges. Neither whole pages nor a guessed location count as evidence.
export function resolveStoredEvidence(bytes, evidence) {
  if (evidence.locator_kind === 'json_path') {
    let paths, envelope;
    try { paths = JSON.parse(evidence.locator); envelope = JSON.parse(bytes.toString('utf8')); }
    catch { throw candidateError('SILVER_LOCATOR_INVALID'); }
    if (!Array.isArray(paths) || !paths.length || paths.length > 1000 || new Set(paths).size !== paths.length) throw candidateError('SILVER_LOCATOR_INVALID');
    const items = paths.map((path) => {
      const match = /^result\.pages\[(0|[1-9]\d*)\]\.items\[(0|[1-9]\d*)\]$/.exec(path);
      if (!match) throw candidateError('SILVER_LOCATOR_INVALID');
      return resolvePdfReference(envelope.result, { pageNumber: Number(match[1]) + 1, itemIndexes: [Number(match[2])] })[0].item;
    });
    return { paths, text: items.map((item) => item.str).join('\n') };
  }
  if (evidence.locator_kind === 'excerpt') {
    let range;
    try { range = JSON.parse(evidence.locator); } catch { throw candidateError('SILVER_LOCATOR_INVALID'); }
    if (!range || Object.keys(range).sort().join(',') !== 'endByte,startByte'
      || !Number.isSafeInteger(range.startByte) || !Number.isSafeInteger(range.endByte)
      || range.startByte < 0 || range.endByte <= range.startByte || range.endByte > bytes.length) throw candidateError('SILVER_LOCATOR_INVALID');
    const part = bytes.subarray(range.startByte, range.endByte);
    let text;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(part); }
    catch { throw candidateError('SILVER_LOCATOR_INVALID'); }
    if (!text.trim() || text.includes('\0') || !Buffer.from(text, 'utf8').equals(part)
      || evidence.excerpt !== text) throw candidateError('SILVER_LOCATOR_INVALID');
    return { paths: null, text };
  }
  throw candidateError('SILVER_LOCATOR_INVALID');
}

export function currentComparable(rows, field, subjectId, candidateId, domain = 'fuel_consumption', policy = POLICY_VERSION) {
  const c = field.context, q = c.qualifiers;
  const complete = ![MANUFACTURER_POLICY_VERSION, TOYOTA_POLICY_VERSION].includes(policy) && ![...(policy === NUMERIC_POLICY_VERSION ? [c.unit, c.fuel, c.scenario] : []),
    c.cycle, c.mode, q.testProtocolLabel, q.referenceFuelLabel].some((v) => v === null);
  if (!complete && field.decision !== 'correct') return [];
  const qualifiers = complete ? q : { ...q, _candidateId: candidateId, _sourceFieldKey: field.sourceFieldKey };
  return rows.filter(({ observation: o, context: x, superseded, resolved }) => o.subject_id === subjectId
    && o.field === domain && !superseded && !resolved && ['confirmed', 'conflicting'].includes(o.state)
    && ['unit', 'fuel', 'scenario', 'cycle', 'mode'].every((key) => x[key] === c[key])
    && same(x.qualifiers, qualifiers)
    && ['price_kind', 'currency', 'purchase_condition', 'model_year', 'reference_month', 'valid_from', 'valid_until',
      'verified_at', 'expires_at'].every((key) => x[key] == null)).map(({ observation }) => observation.id).sort();
}

export async function prepareSilverReview({ proposal, repository, storage, descriptor, extractorDescriptor }) {
  validateReviewProposal(proposal);
  const snapshot = await repository.getCandidate(proposal.candidateId);
  const { candidate, batch, latestReview } = snapshot;
  const prepared = await prepareCandidateBatch({ extractionArtifactId: batch.extraction_artifact_id, batchId: batch.id, repository, storage, descriptor, extractorDescriptor });
  const trustedCandidate = prepared.output.candidates[candidate.ordinal];
  const localWorkbook = prepared.original.kind === 'local_submission';
  const isManufacturer = manufacturer(prepared);
  const isToyota = toyota(prepared);
  const isDocumentary = isDocumentaryPolicy(prepared.output.policyVersion);
  if (isDocumentaryPolicy(proposal.policyVersion) !== isDocumentary
    || isDocumentary && proposal.policyVersion !== prepared.output.policyVersion) throw candidateError('SILVER_POLICY_LAYOUT_INCOMPATIBLE');
  if (isDocumentary) validateDocumentarySnapshot(prepared, snapshot, proposal.candidateId);
  if ((proposal.policyVersion === TOYOTA_POLICY_VERSION) !== isToyota) throw candidateError('SILVER_POLICY_LAYOUT_INCOMPATIBLE');
  if ((proposal.policyVersion === BYD_POLICY_VERSION) !== isBydLayout(prepared.layout.layoutId)) throw candidateError('SILVER_POLICY_LAYOUT_INCOMPATIBLE');
  if ((proposal.policyVersion === MANUFACTURER_POLICY_VERSION) !== isManufacturer) throw candidateError('SILVER_POLICY_LAYOUT_INCOMPATIBLE');
  if ((proposal.policyVersion === WORKBOOK_POLICY_VERSION) !== localWorkbook) throw candidateError('SILVER_POLICY_LAYOUT_INCOMPATIBLE');
  if (proposal.policyVersion === POLICY_VERSION && prepared.layout.layoutId !== LAYOUT_ID) throw candidateError('SILVER_POLICY_LAYOUT_INCOMPATIBLE');
  if (!trustedCandidate || candidateHash(canonicalJson(candidate.payload)) !== candidate.candidate_sha256
    || candidate.candidate_sha256 !== proposal.candidateSha256 || !same(candidate.payload, trustedCandidate)
    || batch.batch_key !== prepared.batchKey || !same(batch.identity, prepared.identity)
    || batch.output_sha256 !== candidateHash(canonicalJson(prepared.output))) throw candidateError('CANDIDATE_INTEGRITY');
  if (isBydLayout(prepared.layout.layoutId) || isToyota || isDocumentary) {
    const sourceRuns = [prepared.original.run_id, prepared.extraction.run_id];
    if (sourceRuns.some((id) => !uuidSchema.safeParse(id).success)) throw candidateError('BYD_SOURCE_RUN_INVALID');
    if (!uuidSchema.safeParse(batch.run_id).success) throw candidateError('BYD_BATCH_RUN_INVALID');
    const runs = new Map((await repository.getCreationRuns([...sourceRuns, batch.run_id])).map((run) => [run.id, run]));
    if (sourceRuns.some((id) => !runs.has(id) || runs.get(id).status === 'cancelled')) throw candidateError('BYD_SOURCE_RUN_INVALID');
    if (!runs.has(batch.run_id) || runs.get(batch.run_id).status === 'cancelled' || runs.get(batch.run_id).operation !== 'normalize') throw candidateError('BYD_BATCH_RUN_INVALID');
  }
  const priorRequest = await repository.getReviewByKey(proposal.reviewKey);
  const reused = priorRequest !== null;
  if (priorRequest && (priorRequest.proposal_sha256 !== candidateHash(canonicalJson(proposal))
    || priorRequest.candidate_id !== candidate.id)) throw candidateError('SILVER_REVIEW_CONFLICT');
  if (!reused && prepared.documentaryApproval?.superseded) throw candidateError('DOCUMENTARY_MANIFEST_SUPERSEDED');
  if (!reused && (latestReview?.id ?? null) !== proposal.expectedPreviousReviewId) throw candidateError('SILVER_STALE_PROPOSAL');
  const pendingEvidence = new Map(), requirements = [];
  const originalId = prepared.original.id;
  function requireEvidence(ids, { expectedPaths, externalOnly = false, auto = null, expectedValue = null, claim = 'context', attribute = null, sourceFieldKey = null } = {}) {
    if (!ids?.length) throw candidateError('IDENTITY_EVIDENCE_REQUIRED');
    if (isToyota && (!auto || !same(ids, [auto.id]) || !expectedPaths?.length || externalOnly)) throw candidateError('SILVER_LOCATOR_INVALID');
    for (const id of ids) requirements.push({ id, expectedPaths, externalOnly, auto, expectedValue, claim, attribute, sourceFieldKey });
  }
  const expectedCandidates = suggestedContextEvidence(prepared, candidate.payload, proposal.policyVersion);
  if (isDocumentary && (proposal.fields.length !== Object.keys(trustedCandidate.fields).length
    || proposal.fields.some((field) => !Object.hasOwn(trustedCandidate.fields, field.sourceFieldKey)))) throw candidateError('INVALID_REVIEW_PROPOSAL');
  for (const field of proposal.fields) {
    if (!Object.hasOwn(candidate.payload.fields, field.sourceFieldKey)) throw candidateError('INVALID_REVIEW_PROPOSAL');
    const source = candidate.payload.fields[field.sourceFieldKey];
    if (!source) throw candidateError('INVALID_REVIEW_PROPOSAL');
    if (!promoted(field)) continue;
    const mapping = fieldMapping(proposal.policyVersion, prepared.layout.layoutId, field.sourceFieldKey, candidate.payload.locator.blockId);
    const numeric = proposal.policyVersion === NUMERIC_POLICY_VERSION || isManufacturer || isToyota;
    if (!mapping || field.context.unit !== mapping.unit
      || !numeric && (field.context.fuel !== mapping.fuel || field.context.scenario !== mapping.scenario)) throw candidateError('SILVER_CONTEXT_INCOMPATIBLE');
    if (isToyota) validateToyotaField(field, source, mapping);
    else if (isManufacturer) validateManufacturerField(field, source, mapping);
    else if (numeric) validateNumericField(field, source, mapping, candidate.payload, prepared);
    if (field.decision === 'approve') {
      if (field.state === 'confirmed' && (source.readingState !== 'parsed' || source.diagnostics.length
        || field.value !== source.value || !numeric && (!/[1-9]/.test(field.value ?? '') || field.value.startsWith('-')))
        || field.state === 'missing' && (!['absent_text', 'empty_text'].includes(source.readingState) || field.value !== null)
        || field.state === 'invalid' && (!['parsed', 'invalid_value'].includes(source.readingState) || field.value !== null)) throw candidateError('SILVER_VALUE_INVALID');
    }
    const sourceContext = sourceContextFor(prepared, source);
    const values = flattened(field.context);
    if (Object.keys(field.contextEvidence).some((key) => values[key] == null)) throw candidateError('SILVER_CONTEXT_INCOMPATIBLE');
    for (const [attribute, value] of Object.entries(values)) {
      if (value === null) continue;
      const refs = contextReferences(prepared, source, attribute);
      const sameSource = sourceContext[attribute] === value && refs.length > 0;
      const auto = sameSource ? expectedEvidence(prepared, source, attribute) : null;
      requireEvidence(field.contextEvidence[attribute], { externalOnly: !sameSource,
        expectedPaths: sameSource ? preparedPaths(prepared, refs) : null, auto, expectedValue: value });
    }
    if (field.valueEvidenceIds) requireEvidence(field.valueEvidenceIds, {
      externalOnly: isManufacturer, expectedPaths: preparedPaths(prepared, fieldRefs(prepared, source)), expectedValue: field.value, claim: 'value', sourceFieldKey: field.sourceFieldKey });
  }
  if (proposal.identity) {
    const identity = proposal.identity;
    const toyotaJoint = isToyota ? toyotaBlock(candidate.payload.locator.blockId).jointIdentity : null;
    if (isToyota && (!same(identity.attributes, toyotaJoint.attributes)
      || !same(identity.evidence, suggestedToyotaIdentityEvidence(prepared, candidate.payload)))) throw candidateError('IDENTITY_EVIDENCE_REQUIRED');
    const actual = await repository.getIdentitySnapshot(identity);
    if (!reused && (!same(actual.vehicle, identity.expectedVehicle) || !same(actual.family, identity.expectedFamily))) throw candidateError('SILVER_IDENTITY_CHANGED');
    if (Object.keys(identity.evidence).some((key) => identity.attributes[key] == null)) throw candidateError('IDENTITY_EVIDENCE_REQUIRED');
    for (const [attribute, value] of Object.entries(identity.attributes)) {
      if (value === null) continue;
      const source = candidate.payload.fields[identityFields[attribute]];
      const sourcePaths = isToyota ? preparedPaths(prepared, toyotaReferences(toyotaJoint.evidence[attribute]))
        : source ? preparedPaths(prepared, fieldRefs(prepared, source)) : null;
      const auto = (isManufacturer || isToyota) && sourcePaths?.length ? { id: evidenceId(prepared.extraction.id, sourcePaths), artifactId: prepared.extraction.id, locator: JSON.stringify(sourcePaths) } : null;
      if (isManufacturer && source && value !== source.value) throw candidateError('SILVER_EVIDENCE_VALUE_MISMATCH');
      requireEvidence(identity.evidence[attribute], { externalOnly: !sourcePaths?.length, expectedPaths: sourcePaths, auto, expectedValue: value, claim: 'identity', attribute });
    }
    if (!reused) {
      const observations = await repository.getObservations(identity.vehicleId);
      for (const field of proposal.fields.filter(promoted)) {
        const mapping = fieldMapping(proposal.policyVersion, prepared.layout.layoutId, field.sourceFieldKey, candidate.payload.locator.blockId);
        const actualIds = currentComparable(observations, field, identity.vehicleId, candidate.id, mapping.domain, proposal.policyVersion);
        if ((isManufacturer || isToyota) && field.decision === 'approve' && rowsConfirmed(observations, field, identity.vehicleId, candidate.id, mapping.domain)) throw candidateError('SILVER_DUPLICATE_APPROVAL');
        if (!same(actualIds, [...field.comparedObservationIds].sort())) throw candidateError('SILVER_STALE_PROPOSAL');
      }
    }
  }
  const evidenceRows = await repository.getEvidence([...new Set(requirements.map((r) => r.id))]);
  const byId = new Map(evidenceRows.map((row) => [row.evidence.id, row]));
  const artifacts = new Map([[prepared.extraction.id, prepared.extraction], [prepared.original.id, prepared.original]]);
  for (const row of evidenceRows) artifacts.set(row.artifact.id, row.artifact);
  if (artifacts.size > REVIEW_IO_LIMITS.artifacts || [...artifacts.values()].some((a) => !Number.isSafeInteger(Number(a.byte_length))
    || Number(a.byte_length) < 1 || Number(a.byte_length) > 50 * 1024 * 1024)
    || [...artifacts.values()].reduce((n, a) => n + Number(a.byte_length), 0) > REVIEW_IO_LIMITS.bytes) throw candidateError('SILVER_EVIDENCE_LIMIT');
  const byteCache = new Map();
  let readBytes = 0;
  for (const requirement of requirements) {
    let row = byId.get(requirement.id);
    if (!row) {
      const auto = requirement.auto;
      if (!auto || auto.id !== requirement.id) throw candidateError('IDENTITY_EVIDENCE_REQUIRED');
      pendingEvidence.set(auto.id, auto);
      row = { evidence: { id: auto.id, artifact_id: auto.artifactId, locator_kind: 'json_path', locator: auto.locator },
        artifact: prepared.extraction, lineage: [{ artifactId: originalId, retentionAllowed: true, terms: prepared.source.terms,
          usageTerms: prepared.original.usage_terms, provenanceStatus: prepared.original.provenance_status }] };
    }
    if (isToyota) {
      if (!same(row.artifact, prepared.extraction) || row.evidence.artifact_id !== prepared.extraction.id
        || row.evidence.locator_kind !== 'json_path' || row.evidence.locator !== requirement.auto?.locator
        || requirement.id !== requirement.auto?.id) throw candidateError('SILVER_LOCATOR_INVALID');
      if (byId.has(requirement.id)) {
        const chain = prepared.sourceChain;
        const expected = [chain.extraction, chain.original, chain.response].map((a) => ({ artifactId: a.id, sourceId: a.source_id,
          sourceKey: a.source_id === chain.source.id ? chain.source.source_key : chain.provider.source_key, artifactKind: a.kind,
          retentionAllowed: true, terms: a.usage_terms, usageTerms: a.usage_terms, provenanceStatus: 'incomplete' }));
        if (!same([...(row.lineage ?? [])].sort((a, b) => a.artifactId.localeCompare(b.artifactId)),
          expected.sort((a, b) => a.artifactId.localeCompare(b.artifactId)))) throw candidateError('SOURCE_UNAUTHORIZED');
      }
    } else if (!row.lineage?.length || row.lineage.some((l) => !l.retentionAllowed || !l.terms?.trim()
      || l.terms !== l.usageTerms || l.provenanceStatus !== 'documented' || l.artifactKind === 'local_submission' || l.sourceKey === WORKBOOK_SOURCE_KEY)
      || requirement.externalOnly && row.lineage.some((l) => l.artifactId === originalId)) throw candidateError('SOURCE_UNAUTHORIZED');
    const artifact = row.artifact;
    if (!byteCache.has(artifact.id)) {
      const bytes = await storage.get({ bucket: artifact.storage_bucket, path: artifact.storage_path, sha256: artifact.sha256 });
      if (!Buffer.isBuffer(bytes) || bytes.length !== Number(artifact.byte_length) || candidateHash(bytes) !== artifact.sha256) throw candidateError('CANDIDATE_INTEGRITY');
      readBytes += bytes.length;
      if (readBytes > REVIEW_IO_LIMITS.bytes) throw candidateError('SILVER_EVIDENCE_LIMIT');
      byteCache.set(artifact.id, bytes);
    }
    const resolved = resolveStoredEvidence(byteCache.get(artifact.id), row.evidence);
    if (artifact.id === prepared.extraction.id && requirement.expectedPaths
      && !same(resolved.paths, requirement.expectedPaths)) throw candidateError('SILVER_LOCATOR_INVALID');
    // Trusted header mappings already describe their source labels. Identity
    // and complementary technical claims must also occur in the resolved text.
    if (!isToyota && requirement.expectedValue !== null && (artifact.id !== prepared.extraction.id || requirement.claim !== 'context')) {
      const normalize = (text) => String(text).normalize('NFC').toLocaleLowerCase('pt-BR').replace(/\s+/gu, ' ').trim();
      const expected = normalize(requirement.expectedValue), actual = normalize(resolved.text);
      const matches = requirement.claim === 'value' || typeof requirement.expectedValue === 'number'
        ? (actual.match(/[+-]?[0-9]+(?:[.,][0-9]+)*/gu) ?? []).some((token) => token.replace(',', '.') === expected)
        : artifact.id === prepared.extraction.id && requirement.claim === 'identity' ? isManufacturer
          ? candidate.payload.fields[identityFields[requirement.attribute]]?.value === requirement.expectedValue : actual === expected
          : actual.split(expected).some((part, index, all) => index < all.length - 1
            && !/[\p{L}\p{N}]$/u.test(part) && !/^[\p{L}\p{N}]/u.test(all[index + 1]));
      if (!matches) throw candidateError('SILVER_EVIDENCE_VALUE_MISMATCH');
      if (isManufacturer && requirement.claim === 'identity' && ['modelYear', 'market'].includes(requirement.attribute)) {
        const attrs = proposal.identity.attributes;
        const joint = [attrs.brandName, attrs.familyName, attrs.versionName, attrs.engineName, attrs.transmission].every((v) => actual.includes(normalize(v)));
        const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
        const label = requirement.attribute === 'modelYear' ? '(?:ano[- ]modelo|model year)' : '(?:mercado|market)';
        const labelled = new RegExp(`${label}\\s*:\\s*${escape(expected)}(?:$|[^\\p{L}\\p{N}])`, 'u').test(actual);
        if (!joint || !labelled) throw candidateError('IDENTITY_EVIDENCE_REQUIRED');
      }
      if (isManufacturer && requirement.claim === 'value') {
        const attrs = proposal.identity.attributes, source = candidate.payload.fields[requirement.sourceFieldKey];
        if (![attrs.brandName, attrs.familyName, attrs.versionName, attrs.engineName, attrs.transmission, requirement.sourceFieldKey,
          source.context.unit, ...['engineSpeedRpm', 'protocolLabel', 'transmissionCondition', 'capacityCondition'].map((key) => source.context.qualifiers[key]).filter(Boolean)]
          .every((value) => actual.includes(normalize(value)))) throw candidateError('SILVER_EVIDENCE_VALUE_MISMATCH');
      }
    }
    if (artifact.id !== prepared.extraction.id && row.lineage.some((l) => l.artifactId === originalId)) throw candidateError('SILVER_LOCATOR_INVALID');
  }
  return { proposal, pendingEvidence: [...pendingEvidence.values()], summary: { candidateId: candidate.id,
    ...(isDocumentary ? { documentaryApproval: prepared.documentaryApproval } : {}),
    policyVersion: proposal.policyVersion, layoutId: prepared.layout.layoutId,
    candidateSha256: candidate.candidate_sha256, action: proposal.action, reused, previousReviewId: latestReview?.id ?? null,
    fields: proposal.fields.map(({ sourceFieldKey, decision, state, value }) => ({ sourceFieldKey, decision,
      ...(state ? { state, value } : {}) })), pendingEvidenceCount: pendingEvidence.size,
    identity: proposal.identity ? { vehicleId: proposal.identity.vehicleId, familyId: proposal.identity.familyId } : null,
    contextEvidenceSuggestions: expectedCandidates } };
}

function rowsConfirmed(rows, field, subjectId, candidateId, domain) {
  return rows.some(({ observation, context, superseded, resolved }) => observation.subject_id === subjectId && observation.field === domain
    && observation.state === 'confirmed' && !superseded && !resolved
    && same(context.qualifiers, { ...field.context.qualifiers, _candidateId: candidateId, _sourceFieldKey: field.sourceFieldKey })
    && ['unit', 'fuel', 'scenario', 'cycle', 'mode'].every((key) => context[key] === field.context[key]));
}

export async function checkSilverReview(input) { return (await prepareSilverReview(input)).summary; }
export async function applySilverReview(input) {
  const prepared = await prepareSilverReview(input);
  return input.repository.applyReview(prepared);
}
