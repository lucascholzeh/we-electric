import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { canonicalJson, extractionHash } from '../extraction/persist.js';
import { MANUFACTURER_DESCRIPTOR_SHA256, MANUFACTURER_LAYOUT_ID, MANUFACTURER_POLICY_VERSION } from '../extraction/manufacturerPdf.js';
import { BYD_LAYOUT_HASHES, BYD_POLICY_VERSION, isBydLayout, validateBydContract } from '../extraction/bydPdf.js';
import { TOYOTA_LAYOUT_ID, TOYOTA_POLICY_VERSION, validateToyotaContract, toyotaFieldContext } from '../extraction/toyotaPdf.js';
import { FIAT_LAYOUT_HASHES, FIAT_POLICY_VERSION, isFiatLayout, validateFiatContract } from '../extraction/fiatPdf.js';
import { VW_LAYOUT_HASHES, isVwLayout, validateVwContract } from '../extraction/vwPdf.js';

export { MANUFACTURER_DESCRIPTOR_SHA256, MANUFACTURER_LAYOUT_ID, MANUFACTURER_POLICY_VERSION };
export { BYD_POLICY_VERSION, isBydLayout };
export { TOYOTA_LAYOUT_ID, TOYOTA_POLICY_VERSION };
export { FIAT_POLICY_VERSION, isFiatLayout };
export { isVwLayout };
export const DOCUMENTARY_POLICY_VERSION = 'manufacturer-documentary-v1';
export const isDocumentaryPolicy = (policy) => [FIAT_POLICY_VERSION, DOCUMENTARY_POLICY_VERSION].includes(policy);
const toyotaContract = validateToyotaContract(JSON.parse(readFileSync(new URL('../../../../docs/catalogo/fixtures/toyota-corolla-cross-my26-12p-v1-layout.json', import.meta.url), 'utf8')));
const manufacturerContract = JSON.parse(readFileSync(new URL('../../../../docs/catalogo/fixtures/chevrolet-trailblazer-2013-layout.json', import.meta.url), 'utf8'));
if (extractionHash(canonicalJson(manufacturerContract)) !== MANUFACTURER_DESCRIPTOR_SHA256) throw new Error('MANUFACTURER_DESCRIPTOR_NOT_APPROVED');
const bydContracts = Object.keys(BYD_LAYOUT_HASHES).map((layoutId) => validateBydContract(JSON.parse(readFileSync(
  new URL(`../../../../docs/catalogo/fixtures/${layoutId}-layout.json`, import.meta.url), 'utf8'))));
const fiatContracts = Object.keys(FIAT_LAYOUT_HASHES).map((layoutId) => validateFiatContract(JSON.parse(readFileSync(
  new URL(`../../../../docs/catalogo/fixtures/${layoutId}-layout.json`, import.meta.url), 'utf8'))));
const vwContracts = Object.keys(VW_LAYOUT_HASHES).map((layoutId) => validateVwContract(JSON.parse(readFileSync(
  new URL(`../../../../docs/catalogo/fixtures/${layoutId}-layout.json`, import.meta.url), 'utf8'))));

export { canonicalJson };
export const candidateHash = extractionHash;
export const candidateError = (code) => Object.assign(new Error(code), { code });
export const POLICY_VERSION = 'inmetro-liquid-2013-v1';
export const LAYOUT_ID = 'inmetro-pdf-2013-23-v1';
export const NUMERIC_POLICY_VERSION = 'inmetro-numeric-pdf-v1';
export const WORKBOOK_POLICY_VERSION = 'inmetro-local-xlsx-review-v1';
export const NUMERIC_LAYOUT_ID = 'inmetro-pdf-2026-33-v1';
export const SUPPORTED_LAYOUTS = Object.freeze([LAYOUT_ID, NUMERIC_LAYOUT_ID]);
const CONTRACT_HASH = 'd36421e1e102b7fb37025c0ea4cf0b3ca0313a49bbb5626e3e89725a3577a481';
export const uuidSchema = z.uuid();
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const reason = z.string().trim().min(1).max(4000);
const label = z.string().trim().min(1).max(1000);
const ids = z.array(uuidSchema).min(1).max(100).refine((v) => new Set(v).size === v.length);
const nullableLabel = label.nullable();
export const contextSchema = z.strictObject({ unit: label, fuel: label, scenario: label,
  cycle: nullableLabel, mode: nullableLabel, qualifiers: z.strictObject({ testProtocolLabel: nullableLabel,
    referenceFuelLabel: nullableLabel, fuelGroup: nullableLabel, applicabilityLabel: nullableLabel,
    documentEdition: nullableLabel }) });
const evidenceMap = z.record(z.string(), ids);
const identitySchema = z.strictObject({ vehicleId: uuidSchema, familyId: uuidSchema,
  expectedVehicle: z.record(z.string(), z.json()).nullable(), expectedFamily: z.record(z.string(), z.json()).nullable(),
  attributes: z.strictObject({ brandName: label, familyName: label, versionName: label,
    modelYear: z.number().int().min(1886).max(2200), manufactureYear: z.number().int().min(1886).max(2200).nullable(),
    powertrain: nullableLabel, engineName: label, transmission: label, market: label }), evidence: evidenceMap, reason });
const simpleField = z.strictObject({ sourceFieldKey: label.max(128), decision: z.enum(['defer', 'reject']), reason });
const fieldProperties = { sourceFieldKey: label.max(128), reason, state: z.enum(['confirmed', 'missing', 'invalid']),
  value: z.string().regex(/^[+-]?[0-9]+(?:\.[0-9]+)?$/).max(100).nullable(), context: contextSchema,
  contextEvidence: evidenceMap, comparedObservationIds: z.array(uuidSchema).max(1000).refine((v) => new Set(v).size === v.length) };
const promotedField = z.union([
  z.strictObject({ ...fieldProperties, decision: z.literal('approve') }),
  z.strictObject({ ...fieldProperties, decision: z.literal('correct'), supersedesId: uuidSchema, valueEvidenceIds: ids }),
  z.strictObject({ ...fieldProperties, decision: z.literal('resolve_conflict'), valueEvidenceIds: ids }),
]);
const reviewProperties = { reviewKey: z.string().trim().min(1).max(200), candidateId: uuidSchema,
  candidateSha256: digest, policyVersion: z.literal(POLICY_VERSION), expectedPreviousReviewId: uuidSchema.nullable(),
  action: z.enum(['defer', 'reject', 'approve_fields', 'correct_fields', 'resolve_conflict']), reason,
  identity: identitySchema.nullable(), fields: z.array(z.union([simpleField, promotedField])).max(32) };
const numericContextSchema = contextSchema.extend({ fuel: nullableLabel, scenario: nullableLabel });
const numericField = z.union([
  z.strictObject({ ...fieldProperties, context: numericContextSchema, decision: z.literal('approve') }),
  z.strictObject({ ...fieldProperties, context: numericContextSchema, decision: z.literal('correct'), supersedesId: uuidSchema, valueEvidenceIds: ids }),
  z.strictObject({ ...fieldProperties, context: numericContextSchema, decision: z.literal('resolve_conflict'), valueEvidenceIds: ids }),
]);
export const manufacturerContextSchema = z.strictObject({ unit: label, fuel: z.null(), scenario: z.null(), cycle: z.null(), mode: z.null(),
  qualifiers: z.strictObject({ component: nullableLabel, measurement: nullableLabel, engineSpeedRpm: nullableLabel,
    protocolLabel: nullableLabel, transmissionCondition: nullableLabel, capacityCondition: nullableLabel, documentEdition: nullableLabel }) });
const manufacturerField = z.union([
  z.strictObject({ ...fieldProperties, state: z.literal('confirmed'), value: z.string().regex(/^[0-9]+(?:\.[0-9]+)?$/).max(100), context: manufacturerContextSchema, decision: z.literal('approve') }),
  z.strictObject({ ...fieldProperties, state: z.literal('confirmed'), value: z.string().regex(/^[0-9]+(?:\.[0-9]+)?$/).max(100), context: manufacturerContextSchema, decision: z.literal('correct'), supersedesId: uuidSchema, valueEvidenceIds: ids }),
]);
export const toyotaContextSchema = manufacturerContextSchema.extend({ fuel: z.enum(['ethanol']).nullable(),
  qualifiers: manufacturerContextSchema.shape.qualifiers.extend({ fuelCondition: nullableLabel }) });
const toyotaField = z.strictObject({ ...fieldProperties, state: z.literal('confirmed'),
  value: z.string().regex(/^[0-9]+(?:\.[0-9]+)?$/).max(100), context: toyotaContextSchema, decision: z.literal('approve') });
export const reviewSchema = z.discriminatedUnion('policyVersion', [z.strictObject(reviewProperties),
  z.strictObject({ ...reviewProperties, policyVersion: z.literal(NUMERIC_POLICY_VERSION), fields: z.array(z.union([simpleField, numericField])).max(33) }),
  z.strictObject({ ...reviewProperties, policyVersion: z.literal(WORKBOOK_POLICY_VERSION), action: z.enum(['defer', 'reject']),
    identity: z.null(), fields: z.array(simpleField).max(28) }),
  z.strictObject({ ...reviewProperties, policyVersion: z.literal(MANUFACTURER_POLICY_VERSION), action: z.enum(['defer', 'reject', 'approve_fields', 'correct_fields']),
    fields: z.array(z.union([simpleField, manufacturerField])).max(64) }),
  z.strictObject({ ...reviewProperties, policyVersion: z.literal(BYD_POLICY_VERSION), action: z.enum(['defer', 'reject']),
    identity: z.null(), fields: z.array(simpleField).max(110) }),
  ...[FIAT_POLICY_VERSION, DOCUMENTARY_POLICY_VERSION].map((policyVersion) => z.strictObject({ ...reviewProperties,
    policyVersion: z.literal(policyVersion), action: z.enum(['defer', 'reject']), identity: z.null(), fields: z.array(simpleField).max(100) })),
  z.strictObject({ ...reviewProperties, policyVersion: z.literal(TOYOTA_POLICY_VERSION), action: z.enum(['defer', 'reject', 'approve_fields']),
    fields: z.array(z.union([simpleField, toyotaField])).max(129) })]);

// Parsing validates without coercing or trimming the request used for idempotency.
export function validateReviewProposal(proposal) {
  const parsed = reviewSchema.safeParse(proposal);
  if (!parsed.success || Buffer.byteLength(canonicalJson(proposal)) > 1024 * 1024
    || new Set(proposal.fields.map((f) => f.sourceFieldKey)).size !== proposal.fields.length) throw candidateError('INVALID_REVIEW_PROPOSAL');
  const promotion = { approve_fields: 'approve', correct_fields: 'correct', resolve_conflict: 'resolve_conflict' }[proposal.action];
  if (promotion ? !proposal.identity || !proposal.fields.some((f) => f.decision === promotion)
    || proposal.fields.some((f) => !['defer', 'reject', promotion].includes(f.decision))
    : proposal.identity !== null || proposal.fields.some((f) => !['defer', 'reject'].includes(f.decision))) throw candidateError('INVALID_REVIEW_PROPOSAL');
  return proposal;
}

export async function loadApprovedCandidateAdapter() {
  const contract = JSON.parse(await readFile(new URL('../../../../docs/catalogo/fixtures/inmetro-pdf-layouts.json', import.meta.url), 'utf8'));
  if (candidateHash(canonicalJson(contract)) !== CONTRACT_HASH) throw candidateError('CANDIDATE_ADAPTER_NOT_APPROVED');
  return { name: 'inmetro-pdf-candidates', version: '1', contract };
}

export async function loadApprovedManufacturerAdapter() {
  return { name: 'manufacturer-pdf-candidates', version: '1', contract: structuredClone(manufacturerContract) };
}

export async function loadApprovedBydAdapter(originalArtifactId) {
  const contract = bydContracts.find((layout) => layout.source.originalArtifactId === originalArtifactId);
  if (!contract) throw candidateError('BYD_UNSUPPORTED_LAYOUT');
  return { name: 'byd-manufacturer-pdf-candidates', version: '1', contract: structuredClone(contract) };
}

export async function loadApprovedToyotaAdapter() {
  return { name: 'toyota-firecrawl-pdf-candidates', version: '1', contract: structuredClone(toyotaContract) };
}

export const isFiatExtraction = (id) => fiatContracts.some((contract) => contract.source.extractionArtifactId === id);
export async function loadApprovedFiatAdapter(extractionArtifactId) {
  const contract = fiatContracts.find((layout) => layout.source.extractionArtifactId === extractionArtifactId);
  if (!contract) throw candidateError('FIAT_UNSUPPORTED_LAYOUT');
  return { ...contract.adapter, contract: structuredClone(contract) };
}
export const isVwExtraction = (id) => vwContracts.some((contract) => contract.source.extractionArtifactId === id);
export async function loadApprovedVwAdapter(extractionArtifactId) {
  const contract = vwContracts.find((layout) => layout.source.extractionArtifactId === extractionArtifactId);
  if (!contract) throw candidateError('VW_UNSUPPORTED_LAYOUT');
  return { ...contract.adapter, contract: structuredClone(contract) };
}

// A catalog entry is trusted host code. Selection never opens an operator path.
export const documentaryDescriptorToken = (descriptor) =>
  `${descriptor.name}@${descriptor.version}:${candidateHash(canonicalJson(descriptor.contract))}`;
export function createDocumentaryDescriptorLoader(descriptors) {
  const known = structuredClone(descriptors);
  return async (extractionArtifactId, selection) => {
    const entries = known.filter((descriptor) => descriptor.contract.source.extractionArtifactId === extractionArtifactId);
    const token = typeof selection === 'string' ? selection : selection
      ? `${selection.adapter?.name}@${selection.adapter?.version}:${selection.layoutDescriptorSha256}` : null;
    const descriptor = token === null ? entries[0] : entries.find((entry) => documentaryDescriptorToken(entry) === token);
    if (!descriptor) throw candidateError('CANDIDATE_ADAPTER_NOT_APPROVED');
    return structuredClone(descriptor);
  };
}
export const loadApprovedDocumentaryAdapter = createDocumentaryDescriptorLoader(
  [...fiatContracts, ...vwContracts].map((contract) => ({ ...contract.adapter, contract })));

const documentarySourceSchema = z.strictObject(Object.fromEntries(Object.entries(fiatContracts[0].source).map(([key, value]) =>
  [key, typeof value === 'string' ? z.string() : typeof value === 'number' ? z.number().int().positive() : z.record(z.string(), z.json())])));
const nativeDocumentarySourceSchema = z.strictObject({ kind: z.literal('manufacturer'), sourceKey: label, sourceId: uuidSchema,
  url: z.url(), originalArtifactId: uuidSchema, originalSha256: digest, originalByteLength: z.number().int().positive(),
  extractionArtifactId: uuidSchema, extractionSha256: digest, extractionByteLength: z.number().int().positive(),
  extractorDescriptor: z.record(z.string(), z.json()), extractorDescriptorSha256: digest, canonicalResultSha256: digest });
export const documentaryManifestSchema = z.strictObject({ version: z.literal(1),
  policyVersion: z.enum([FIAT_POLICY_VERSION, DOCUMENTARY_POLICY_VERSION]), source: z.union([documentarySourceSchema, nativeDocumentarySourceSchema]),
  adapter: z.strictObject({ name: label, version: label }), layoutId: label, layoutDescriptorSha256: digest,
  batchKey: digest, reportSha256: digest, outputSha256: digest, candidateSha256: z.array(digest).min(1).max(100) });
export function validateDocumentaryManifest(manifest) {
  if (!documentaryManifestSchema.safeParse(manifest).success || Buffer.byteLength(canonicalJson(manifest)) > 1024 * 1024) throw candidateError('DOCUMENTARY_MANIFEST_INVALID');
  return manifest;
}
export function validateDocumentaryRegistration(input) {
  if (!input || Object.keys(input).sort().join(',') !== 'manifest,reviewReference'
    || !reason.safeParse(input.reviewReference).success || input.reviewReference !== input.reviewReference.trim()) throw candidateError('DOCUMENTARY_MANIFEST_INVALID');
  validateDocumentaryManifest(input.manifest);
  return input;
}
export function validateDocumentarySupersession(input) {
  if (!input || Object.keys(input).sort().join(',') !== 'expectedManifestSha256,manifest,reviewReference'
    || !digest.safeParse(input.expectedManifestSha256).success) throw candidateError('DOCUMENTARY_MANIFEST_INVALID');
  validateDocumentaryRegistration({ manifest: input.manifest, reviewReference: input.reviewReference });
  return input;
}

export function toyotaBlock(blockId) {
  return structuredClone(toyotaContract.blocks.find((block) => block.id === blockId) ?? null);
}

export function manufacturerBlock(blockId) {
  return structuredClone(manufacturerContract.blocks.find((block) => block.id === blockId) ?? null);
}

export function candidateIdentity({ extraction, result, descriptor, layout }) {
  return { stagingContractVersion: 1, extractionArtifactId: extraction.id, extractionArtifactSha256: extraction.sha256,
    canonicalResultSha256: candidateHash(canonicalJson(result)), adapterDescriptor: descriptor,
    layoutDescriptorSha256: candidateHash(canonicalJson(layout)) };
}

export const liquidFields = Object.freeze({ ethanolCity: ['ethanol', 'city'], ethanolHighway: ['ethanol', 'highway'],
  gasolineCity: ['gasoline', 'city'], gasolineHighway: ['gasoline', 'highway'] });

const entry = (domain, unit, fuel = null, scenario = null, mode = null, qualifiers = {}) =>
  Object.freeze({ domain, unit, fuel, scenario, mode, ...qualifiers });
const common = { ethanolCity: entry('fuel_consumption', 'km/l', 'ethanol', 'city'),
  ethanolHighway: entry('fuel_consumption', 'km/l', 'ethanol', 'highway'),
  nox: entry('nox_emission', 'g/km'), fossilCo2Ethanol: entry('fossil_co2_emission', 'g/km', 'ethanol'),
  energyConsumption: entry('energy_consumption', 'MJ/km') };
const gd = { fuelGroup: 'gasoline_or_diesel' };
const equivalent = (scenario, flex = false) => entry('equivalent_electric_consumption', 'km/le', null, scenario, 'electric',
  { applicabilityLabel: flex ? 'VEHP FLEX Etanol' : 'VE ou VEHP Gasolina', referenceFuelLabel: flex ? 'Etanol' : null });
export const numericFields = Object.freeze({
  [LAYOUT_ID]: Object.freeze({ ...common, gasolineCity: entry('fuel_consumption', 'km/l', 'gasoline', 'city'),
    gasolineHighway: entry('fuel_consumption', 'km/l', 'gasoline', 'highway'), nmhc: entry('nmhc_emission', 'g/km'),
    co: entry('co_emission', 'g/km'), fossilCo2Gasoline: entry('fossil_co2_emission', 'g/km', 'gasoline') }),
  [NUMERIC_LAYOUT_ID]: Object.freeze({ ...common, ethanolCombined: entry('fuel_consumption', 'km/l', 'ethanol', 'combined'),
    gasolineOrDieselCity: entry('fuel_consumption', 'km/l', null, 'city', null, gd),
    gasolineOrDieselHighway: entry('fuel_consumption', 'km/l', null, 'highway', null, gd),
    gasolineOrDieselCombined: entry('fuel_consumption', 'km/l', null, 'combined', null, gd),
    nmogNox: entry('nmog_nox_emission', 'mg/km'), co: entry('co_emission', 'mg/km'),
    fossilCo2GasolineOrDiesel: entry('fossil_co2_emission', 'g/km', null, null, null, gd),
    totalCo2GasolineOrDiesel: entry('total_co2_emission', 'g/km', null, null, null, gd),
    fossilCo2eVehp: entry('fossil_co2e_emission', 'g/km', null, null, null, { applicabilityLabel: 'VEHP' }),
    equivalentElectricCity: equivalent('city'), equivalentElectricHighway: equivalent('highway'),
    equivalentElectricFlexEthanolCity: equivalent('city', true), equivalentElectricFlexEthanolHighway: equivalent('highway', true),
    electricRange: entry('electric_range', 'km', null, null, 'electric') }),
});
export function fieldMapping(policy, layout, key, blockId) {
  if (policy === TOYOTA_POLICY_VERSION && layout === TOYOTA_LAYOUT_ID) {
    const block = toyotaContract.blocks.find((entry) => entry.id === blockId);
    const row = toyotaContract.technicalRows.find((entry) => entry.key === key && entry.domain);
    const cell = row?.cells.find((entry) => entry.columns.includes(block?.column));
    return cell ? { domain: row.domain, ...toyotaFieldContext(row, cell) } : null;
  }
  if (policy === MANUFACTURER_POLICY_VERSION && layout === MANUFACTURER_LAYOUT_ID) {
    const field = manufacturerContract.blocks.find((block) => block.id === blockId)?.fields[key];
    return field?.promotion === 'numeric' ? structuredClone({ domain: field.domain, ...{ unit: field.unit, fuel: null, scenario: null, cycle: null, mode: null }, qualifiers: field.qualifiers }) : null;
  }
  if (policy === POLICY_VERSION && layout === LAYOUT_ID && Object.hasOwn(liquidFields, key)) {
    const [fuel, scenario] = liquidFields[key]; return entry('fuel_consumption', 'km/l', fuel, scenario);
  }
  return policy === NUMERIC_POLICY_VERSION && Object.hasOwn(numericFields, layout) && Object.hasOwn(numericFields[layout], key)
    ? numericFields[layout][key] : null;
}
export function validNumericValue(value, domain) {
  if (typeof value !== 'string' || value.length > 100 || !/^[+-]?[0-9]+(?:\.[0-9]+)?$/.test(value)) return false;
  const zero = !/[1-9]/.test(value), emission = domain.endsWith('_emission');
  return emission ? zero || !value.startsWith('-') : !zero && !value.startsWith('-');
}
