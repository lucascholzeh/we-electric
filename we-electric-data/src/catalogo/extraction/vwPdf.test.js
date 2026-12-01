import { describe, expect, it } from 'vitest';
import { vwFixture } from '../../../scripts/fixtures/vw.mjs';
import { adaptVwPdf, validateVwContract, VW_LAYOUT_HASHES } from './vwPdf.js';
import { canonicalJson, extractionHash } from './persist.js';
const hash = (value) => extractionHash(canonicalJson(value));

describe('VW closed native documentary adapter', () => {
  it('reproduces one configuration, all168 positions and64 fields with34 documentary decimals', async () => {
    const f = await vwFixture(), c = f.output.candidates[0];
    expect(hash(f.contract)).toBe(VW_LAYOUT_HASHES[f.contract.layoutId]);
    expect(hash(f.result)).toBe(f.contract.source.canonicalResultSha256);
    expect(f.result.pages.map(hash)).toEqual(f.contract.pageFingerprints.map((p) => p.sha256));
    expect(f.output.reconciliation).toEqual({ items: 168, dispositions: { descriptor_reference: 125, whitespace: 43 }, candidates: 1 });
    expect(Object.keys(c.fields)).toHaveLength(64);
    expect(Object.values(c.fields).filter((v) => v.readingState === 'parsed')).toHaveLength(34);
    expect(c).toMatchObject({ modelYear: null, canonicalIdentity: null, subjectId: null, canonicalPropulsion: null });
    expect(Object.keys(c).sort()).toEqual(['id', 'locator', 'fields', 'identityEvidence', 'subjectId', 'canonicalIdentity', 'modelYear',
      'canonicalPropulsion', 'identityStatus', 'publicationStatus', 'diagnostics'].sort());
    expect(Object.values(c.fields).every((v) => v.domain === null && v.promotion === 'defer_only' && v.publicationStatus === 'pending_review')).toBe(true);
    expect(f.output.extraction).toEqual(f.contract.source);
    expect(f.output.policyVersion).toBe('manufacturer-documentary-v1');
    expect(hash(f.output)).toBe('d95507a03716549c2f2d1b90988cff1ef0f3fb7260e59be13eec2c1d4cc9e8c9');
    expect(hash(c)).toBe('d44d224b4236bd76b34c146f5ec33d0ae7c4fd8865289d2b9c90cf5d85bddf45');
    const before = canonicalJson({ contract: f.contract, result: f.result, provenance: f.provenance });
    expect(adaptVwPdf(f)).toEqual(f.output);
    expect(canonicalJson({ contract: f.contract, result: f.result, provenance: f.provenance })).toBe(before);
  });
  it('retains E22/E100 units, rotations, standards and performance scenarios in the same candidate', async () => {
    const { fields: v } = (await vwFixture()).output.candidates[0];
    expect([v.powerPrimaryE22.value, v.powerSecondaryE22.value, v.powerPrimaryE100.value, v.powerSecondaryE100.value]).toEqual(['74', '101', '76', '104']);
    expect([v.torquePrimaryE22.value, v.torqueSecondaryE22.value, v.torquePrimaryE100.value, v.torqueSecondaryE100.value]).toEqual(['151', '15.4', '153', '15.6']);
    expect([v.powerPrimaryE22.context.unit, v.powerSecondaryE22.context.unit, v.torquePrimaryE22.context.unit, v.torqueSecondaryE22.context.unit]).toEqual(['kW', 'cv', 'Nm', 'kgfm']);
    for (const [suffix, fuel, performance] of [['E22', 'Gasolina (E22)', ['10.8', '32.7', '15.6', '183']], ['E100', 'Etanol (E100)', ['10.5', '32.4', '15.3', '184']]]) {
      expect(v[`powerSpeed${suffix}`]).toMatchObject({ value: '5250', context: { fuel, unit: 'rpm', qualifiers: { standard: 'NBR ISO 1585' } } });
      expect(v[`torqueSpeed${suffix}`].value).toBe('2500');
      const fields = ['accelerationTo100Kmh', 'accelerationTo1000m', 'recoveryInFifth', 'topSpeed'].map((key) => v[`${key}${suffix}`]);
      expect(fields.map((f) => f.value)).toEqual(performance);
      expect(fields.map((f) => f.context.scenario)).toEqual(['Aceleração 0-100 km/h (s)', 'Aceleração 0-1.000 m (s)', 'Retomada 80-120 km/h, 5a. (s)', 'Velocidade máxima (km/h)']);
      for (const field of fields) expect(field.context).toMatchObject({ fuel, cycle: null });
    }
    expect(v.luggageCapacity).toMatchObject({ value: '260', context: { unit: 'litros', qualifiers: { standard: 'ISO 3832 (V210)' } } });
    expect(v.documentDate.value).toBe('Dados Oficiais: Fevereiro/ 2013');
    for (const key of ['modelYear', 'manufactureYear', 'versionLabel', 'electricRange', 'fuelConsumption']) expect(v).not.toHaveProperty(key);
  });
  it('preserves compound measurements, unresolved dashes and unattached maintenance footnote', async () => {
    const v = (await vwFixture()).output.candidates[0].fields;
    expect([v.engineGeometry.value, v.width.value, v.track.value, v.towedWeight.value]).toEqual(['76,5 x 86,9', '1641 / 1901', '1425 / 1422', '400/400']);
    for (const key of ['engineGeometry', 'width', 'track', 'towedWeight']) expect(v[key].diagnostics).toContain('COMPOUND_MEASUREMENT_PRESERVED');
    for (const key of ['rearSuspension', 'brakeSystem']) { expect(v[key].value).toContain('\n-'); expect(v[key].diagnostics).toContain('DASH_MEANING_UNRESOLVED'); }
    expect(v.severeUseNote.value).toContain('5.000 km ou 6 meses');
    expect(v.severeUseNote.diagnostics).toContain('FOOTNOTE_ROW_ASSOCIATION_UNRESOLVED');
    expect(v.serviceInterval.diagnostics).toContain('FOOTNOTE_ROW_ASSOCIATION_UNRESOLVED');
  });
  const mutations = {
    model: (f) => { f.result.pages[0].items[116].str = 'Fox 1.0l'; },
    fuel: (f) => { f.result.pages[0].items[4].str = 'Etanol (E100)'; },
    scenario: (f) => { f.contract.blocks[0].fields.recoveryInFifthE22.qualifiers.scenario = '0-100'; },
    header: (f) => { f.contract.blocks[0].fields.powerPrimaryE22.header[0].itemIndexes = [0]; },
    order: (f) => { f.result.pages[0].items.reverse(); },
    coordinates: (f) => { f.result.pages[0].items[4].transform[4] += 1; },
    width: (f) => { f.result.pages[0].items[4].width += 1; },
    hash: (f) => { f.result.input.sha256 = 'a'.repeat(64); },
    page: (f) => { f.contract.pageFingerprints[0].sha256 = 'a'.repeat(64); },
    normalization: (f) => { f.contract.blocks[0].fields.powerPrimaryE22.normalization.expectedValue = '76'; },
    unit: (f) => { f.contract.blocks[0].fields.powerPrimaryE22.unit = 'cv'; },
    diagnostics: (f) => { f.contract.blocks[0].fields.severeUseNote.diagnostics = []; },
    promotion: (f) => { f.contract.blocks[0].fields.powerPrimaryE22.promotion = 'numeric'; },
    identity: (f) => { f.contract.blocks[0].modelYear = 2013; },
    originalId: (f) => { f.provenance.originalArtifactId = 'other'; },
    originalBytes: (f) => { f.provenance.byteLength++; },
    derivedClaim: (f) => { f.provenance.derivedArtifactId = f.provenance.originalArtifactId; },
  };
  it.each(Object.keys(mutations))('rejects whole mutated %s', async (kind) => {
    const f = await vwFixture(); mutations[kind](f); expect(() => adaptVwPdf(f)).toThrow();
  });
  it('checks all six coordinates on every blank position', async () => {
    const f = await vwFixture(); let blanks = 0;
    for (const item of f.result.pages[0].items) if (!item.str.trim()) {
      blanks++;
      for (let i = 0; i < 6; i++) { const before = item.transform[i]; item.transform[i] += 0.01; expect(() => adaptVwPdf(f)).toThrow(); item.transform[i] = before; }
    }
    expect(blanks).toBe(43);
    expect(() => validateVwContract({ layoutId: 'constructor' })).toThrow('VW_DESCRIPTOR_NOT_APPROVED');
  });
});
