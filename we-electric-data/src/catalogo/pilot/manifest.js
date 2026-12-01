import { z } from 'zod';

// Official pilot quotas are code constants. A manifest cannot override them.
export const PILOT_TARGETS = Object.freeze({ total: 50, ICE: 20, BEV: 15, HEV: 5, PHEV: 5, MHEV: 5, ICEBefore2015: 10 });
export const PILOT_MAX_ENTRIES = 100;
export const POWERTRAINS = Object.freeze(['ICE', 'BEV', 'HEV', 'PHEV', 'MHEV']);
const assertions = Object.freeze({ ICE: 'combustion_only', BEV: 'battery_electric', HEV: 'full_hybrid', PHEV: 'plug_in_hybrid', MHEV: 'mild_hybrid' });
const text = z.string().trim().min(1).max(4000);
const locator = z.string().regex(/^result\.pages\[\d+\]\.items\[\d+\]$/u);
const locators = z.array(locator).min(1).max(200).refine(values => new Set(values).size === values.length);
const safePath = value => !value.includes('..') && !value.includes('//');
const decisionPath = z.string().regex(/^docs\/catalogo\/[a-zA-Z0-9_/-]+\.md(?:#[a-zA-Z0-9_-]+)?$/u).refine(safePath);
const envelopePath = z.string().regex(/^\.catalogo-local\/[a-zA-Z0-9_./-]+\.json$/u).refine(safePath);
const identity = z.strictObject({ brandName: text, familyName: text, versionName: text,
  modelYear: z.number().int().min(1886).max(2200), yearKind: z.literal('model_year'), market: text,
  engineName: text.optional(), transmission: text.optional() });
const entry = z.strictObject({ vehicleId: z.uuid(), candidateId: z.uuid(), identity,
  classification: z.strictObject({ status: z.literal('documentary_proposed'), powertrain: z.enum(POWERTRAINS),
    assertion: z.enum(Object.values(assertions)) }),
  source: z.strictObject({ extractionArtifactId: z.uuid(), envelopeSha256: z.string().regex(/^[a-f0-9]{64}$/u), envelopeFile: envelopePath }),
  references: z.strictObject({ identity: locators, modelYear: locators, market: locators, powertrain: locators,
    engineName: locators.optional(), transmission: locators.optional() }),
  decisionDocument: decisionPath,
}).superRefine((value, ctx) => {
  if (value.classification.assertion !== assertions[value.classification.powertrain])
    ctx.addIssue({ code: 'custom', path: ['classification'], message: 'Powertrain and documentary assertion disagree' });
  for (const field of ['engineName', 'transmission']) if (value.identity[field] && !value.references[field])
    ctx.addIssue({ code: 'custom', path: ['references', field], message: 'Identity attribute requires documentary locators' });
});
const schema = z.strictObject({ format: z.literal('catalogo-pilot-manifest-v1'),
  status: z.literal('documentary_classification_only'), goldRevisionId: z.uuid(), entries: z.array(entry).max(PILOT_MAX_ENTRIES) });
const normalize = value => value?.normalize('NFC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase('en');

// Omitted optional motor/transmission never make a duplicate into a new vehicle.
function sameIdentity(a, b) {
  return ['brandName', 'familyName', 'versionName', 'modelYear', 'market'].every(key => normalize(String(a[key])) === normalize(String(b[key])))
    && ['engineName', 'transmission'].every(key => !a[key] || !b[key] || normalize(a[key]) === normalize(b[key]));
}

export function validatePilotManifest(input) {
  const parsed = schema.safeParse(input);
  const errors = parsed.success ? [] : parsed.error.issues.map(issue => ({ path: issue.path.join('.'), message: issue.message }));
  const current = { total: 0, ICE: 0, BEV: 0, HEV: 0, PHEV: 0, MHEV: 0, ICEBefore2015: 0 };
  if (parsed.success) {
    const vehicles = new Set(), candidates = new Set(), identities = [];
    for (const [index, value] of parsed.data.entries.entries()) {
      const id = value.vehicleId.toLowerCase(), candidate = value.candidateId.toLowerCase();
      const duplicateVehicle = vehicles.has(id), duplicateCandidate = candidates.has(candidate);
      const duplicateIdentity = identities.some(previous => sameIdentity(previous, value.identity));
      if (duplicateVehicle) errors.push({ path: `entries.${index}.vehicleId`, message: 'Duplicate vehicleId' });
      if (duplicateCandidate) errors.push({ path: `entries.${index}.candidateId`, message: 'Duplicate candidateId' });
      if (duplicateIdentity)
        errors.push({ path: `entries.${index}.identity`, message: 'Duplicate version/model-year identity' });
      vehicles.add(id); candidates.add(candidate); identities.push(value.identity);
      if (duplicateVehicle || duplicateCandidate || duplicateIdentity) continue;
      current.total++; current[value.classification.powertrain]++;
      if (value.classification.powertrain === 'ICE' && value.identity.modelYear < 2015) current.ICEBefore2015++;
    }
  }
  const missing = Object.fromEntries(Object.entries(PILOT_TARGETS).map(([key, target]) => [key, Math.max(0, target - current[key])]));
  const excess = Object.fromEntries(Object.entries(PILOT_TARGETS).filter(([key]) => key !== 'ICEBefore2015')
    .map(([key, target]) => [key, Math.max(0, current[key] - target)]));
  const valid = errors.length === 0;
  const compositionComplete = valid && current.total <= PILOT_MAX_ENTRIES && Object.values(missing).every(value => value === 0);
  // complete is retained as an alias for callers; neither property is Stage 8 acceptance.
  return { valid, complete: compositionComplete, compositionComplete, targets: { ...PILOT_TARGETS }, maximumTotal: PILOT_MAX_ENTRIES,
    coverage: { current, missing, excess }, errors };
}
