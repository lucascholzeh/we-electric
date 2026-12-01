import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PILOT_TARGETS, validatePilotManifest } from './manifest.js';

const manifest = JSON.parse(readFileSync(new URL('../../../pilot/manifest.json', import.meta.url), 'utf8'));
const clone = value => structuredClone(value);
const uuid = number => `00000000-0000-4000-8000-${number.toString().padStart(12, '0')}`;
const assertion = { ICE: 'combustion_only', BEV: 'battery_electric', HEV: 'full_hybrid', PHEV: 'plug_in_hybrid', MHEV: 'mild_hybrid' };
function fullSynthetic() {
  const result = clone(manifest); result.entries = [];
  for (const [powertrain, count] of Object.entries({ ICE: 20, BEV: 15, HEV: 5, PHEV: 5, MHEV: 5 })) {
    for (let i = 0; i < count; i++) {
      const entry = clone(manifest.entries[0]), ordinal = result.entries.length + 1;
      entry.vehicleId = uuid(ordinal); entry.candidateId = uuid(1000 + ordinal);
      entry.identity.versionName = `SYNTHETIC ${powertrain} ${i}`;
      entry.identity.modelYear = powertrain === 'ICE' && i < 10 ? 2014 : 2026;
      entry.classification = { status: 'documentary_proposed', powertrain, assertion: assertion[powertrain] };
      result.entries.push(entry);
    }
  }
  return result;
}

describe('pilot documentary manifest', () => {
  it('keeps the real three-entry manifest valid and explicitly 47 short of completion', () => {
    const result = validatePilotManifest(manifest);
    expect(result.valid).toBe(true); expect(result.complete).toBe(false);
    expect(result.coverage.current).toEqual({ total: 3, ICE: 3, BEV: 0, HEV: 0, PHEV: 0, MHEV: 0, ICEBefore2015: 0 });
    expect(result.coverage.missing).toEqual({ total: 47, ICE: 17, BEV: 15, HEV: 5, PHEV: 5, MHEV: 5, ICEBefore2015: 10 });
  });
  it('recognizes exactly 50 synthetic versions with the official composition and ten old ICE', () => {
    const input = fullSynthetic(), before = clone(input), result = validatePilotManifest(input);
    expect(result.valid).toBe(true); expect(result.complete).toBe(true); expect(input).toEqual(before);
    expect(result.coverage.current).toEqual(PILOT_TARGETS);
  });
  it('accepts historical model-years and requires at least ten pre-2015 ICE', () => {
    const input = fullSynthetic(); input.entries[0].identity.modelYear = 1930;
    expect(validatePilotManifest(input).complete).toBe(true);
    input.entries[0].identity.modelYear = 2015;
    expect(validatePilotManifest(input).valid).toBe(true);
    expect(validatePilotManifest(input).coverage.missing.ICEBefore2015).toBe(1);
    expect(validatePilotManifest(input).complete).toBe(false);
  });
  it('allows expansion to 51 and 100 while enforcing all minimum quotas and the 100 ceiling', () => {
    const input = fullSynthetic(), extra = clone(input.entries[0]);
    extra.vehicleId = uuid(6000); extra.candidateId = uuid(7000); extra.identity.versionName = 'SYNTHETIC extra';
    input.entries.push(extra);
    expect(validatePilotManifest(input).complete).toBe(true);
    expect(validatePilotManifest(input).compositionComplete).toBe(true);
    expect(validatePilotManifest(input).coverage.excess).toMatchObject({ total: 1, ICE: 1 });
    for (let ordinal = 52; ordinal <= 100; ordinal++) {
      const entry = clone(extra); entry.vehicleId = uuid(8000 + ordinal); entry.candidateId = uuid(9000 + ordinal);
      entry.identity.versionName = `SYNTHETIC expansion ${ordinal}`; input.entries.push(entry);
    }
    expect(input.entries).toHaveLength(100);
    expect(validatePilotManifest(input).complete).toBe(true);
    const over = clone(extra); over.vehicleId = uuid(20000); over.candidateId = uuid(21000); over.identity.versionName = 'SYNTHETIC 101';
    input.entries.push(over);
    expect(validatePilotManifest(input).valid).toBe(false); expect(validatePilotManifest(input).complete).toBe(false);
  });
  it('does not compensate a missing category by adding vehicles to another quota', () => {
    const input = fullSynthetic(); input.entries[20].classification = clone(input.entries[0].classification);
    expect(validatePilotManifest(input).complete).toBe(false);
    expect(validatePilotManifest(input).coverage.missing.BEV).toBe(1);
  });
  it.each(['targets', 'quotas', 'requirements'])('rejects attempts to lower official targets through %s', field => {
    const input = clone(manifest); input[field] = { total: 3, ICE: 3, ICEBefore2015: 0 };
    const result = validatePilotManifest(input);
    expect(result.valid).toBe(false); expect(result.complete).toBe(false); expect(result.targets).toEqual(PILOT_TARGETS);
    result.targets.total = 3; expect(validatePilotManifest(manifest).targets.total).toBe(50);
  });
  it('rejects repeated vehicle and candidate UUIDs, even with different identities', () => {
    const input = clone(manifest); input.entries[1].vehicleId = input.entries[0].vehicleId.toUpperCase();
    expect(validatePilotManifest(input).errors.some(e => e.message === 'Duplicate vehicleId')).toBe(true);
    input.entries[1].candidateId = input.entries[0].candidateId;
    expect(validatePilotManifest(input).errors.some(e => e.message === 'Duplicate candidateId')).toBe(true);
  });
  it('rejects a repeated normalized version/model-year identity under a new UUID', () => {
    const input = clone(manifest); input.entries[1].identity = clone(input.entries[0].identity);
    input.entries[1].identity.versionName = '  xrx  '; input.entries[1].identity.brandName = 'TOYOTA';
    expect(validatePilotManifest(input).errors.some(e => e.message.includes('Duplicate version'))).toBe(true);
    delete input.entries[1].identity.transmission; delete input.entries[1].references.transmission;
    expect(validatePilotManifest(input).valid).toBe(false);
  });
  it.each(['engineName', 'transmission', 'market'])('distinguishes documented %s configurations', field => {
    const input = clone(manifest); input.entries[1].identity = clone(input.entries[0].identity);
    input.entries[1].identity[field] = 'OTHER DOCUMENTED CONFIGURATION';
    expect(validatePilotManifest(input).valid).toBe(true);
  });
  it.each(['identity', 'modelYear', 'market', 'powertrain', 'engineName', 'transmission'])('rejects missing or empty %s references', field => {
    const input = clone(manifest); delete input.entries[0].references[field];
    expect(validatePilotManifest(input).valid).toBe(false);
    input.entries[0].references[field] = []; expect(validatePilotManifest(input).valid).toBe(false);
  });
  it.each(['extractionArtifactId', 'envelopeSha256', 'envelopeFile'])('rejects a missing source %s', field => {
    const input = clone(manifest); delete input.entries[0].source[field];
    expect(validatePilotManifest(input).valid).toBe(false);
  });
  it('rejects malformed UUID, SHA, locator and absent decision document', () => {
    for (const mutate of [e => { e.vehicleId = 'not-a-uuid'; }, e => { e.source.envelopeSha256 = 'abc'; },
      e => { e.references.powertrain = ['page 9']; }, e => { delete e.decisionDocument; },
      e => { e.source.envelopeFile = '.catalogo-local/../secrets.json'; }]) {
      const input = clone(manifest); mutate(input.entries[0]); expect(validatePilotManifest(input).valid).toBe(false);
    }
  });
  it('rejects edition/manufacture year in place of a documentary model-year', () => {
    const input = clone(manifest); input.entries[0].identity.yearKind = 'document_edition';
    expect(validatePilotManifest(input).valid).toBe(false);
    input.entries[0].identity.yearKind = 'manufacture_year'; expect(validatePilotManifest(input).valid).toBe(false);
    input.entries[0].identity.yearKind = 'model_year'; input.entries[0].identity.modelYear = 'MY26';
    expect(validatePilotManifest(input).valid).toBe(false);
  });
  it('rejects ambiguous/unknown propulsion and contradictory classification assertions', () => {
    for (const value of ['HYBRID', 'flex', null, 'FCEV']) {
      const input = clone(manifest); input.entries[0].classification.powertrain = value;
      expect(validatePilotManifest(input).valid).toBe(false);
    }
    const input = clone(manifest); input.entries[0].classification.powertrain = 'HEV';
    expect(validatePilotManifest(input).valid).toBe(false);
    input.entries[0].classification.status = 'canonical_confirmed'; expect(validatePilotManifest(input).valid).toBe(false);
  });
});
