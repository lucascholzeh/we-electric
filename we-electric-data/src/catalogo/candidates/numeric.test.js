import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { silverFixture } from '../../../scripts/fixtures/silver.mjs';
import { manufacturerFixture } from '../../../scripts/fixtures/manufacturer.mjs';
import { numericFields, fieldMapping, validNumericValue, validateReviewProposal, POLICY_VERSION,
  NUMERIC_POLICY_VERSION, LAYOUT_ID, NUMERIC_LAYOUT_ID } from './contract.js';
import { validateNumericField, validateManufacturerField, currentComparable, suggestedContextEvidence } from './review.js';

const context = (source, edition) => {
  const { unit, fuel, scenario, cycle, mode, ...qualifiers } = source.context;
  return { unit, fuel, scenario, cycle, mode, qualifiers: { ...qualifiers, documentEdition: edition } };
};
const preparedField = async (layoutId, key, token = '1,2500') => {
  const f = await silverFixture({ layoutId, numericValues: { [key]: token } });
  const source = f.candidate.payload.fields[key], mapping = fieldMapping(NUMERIC_POLICY_VERSION, layoutId, key);
  const field = { sourceFieldKey: key, decision: 'approve', state: 'confirmed', value: source.value,
    context: context(source, f.original.edition) };
  return { f, source, mapping, field, validate: () => validateNumericField(field, source, mapping, f.candidate.payload, f) };
};

describe('manufacturer closed numeric domain and exact context', () => {
  it.each([0, 1])('maps all eligible fields of block %i without inferring test dimensions', async (ordinal) => {
    const f = await manufacturerFixture(ordinal), c = f.candidate.payload;
    for (const [key, source] of Object.entries(c.fields)) {
      const mapping = fieldMapping('manufacturer-technical-pdf-v1', f.layout.layoutId, key, c.locator.blockId);
      expect(Boolean(mapping)).toBe(source.promotion === 'numeric');
      if (!mapping) continue;
      const field = { sourceFieldKey: key, decision: 'approve', state: 'confirmed', value: source.value, context: structuredClone(source.context) };
      expect(() => validateManufacturerField(field, source, mapping)).not.toThrow();
      const suggestions = suggestedContextEvidence(f, c, 'manufacturer-technical-pdf-v1')[key];
      expect(suggestions.unit).toHaveLength(1); expect(suggestions.documentEdition).toHaveLength(1);
      expect(suggestions.fuel).toBeUndefined(); expect(suggestions.cycle).toBeUndefined();
      for (const value of ['0', '-1', '+1', '1e2', 'NaN', '12 kWh']) {
        expect(() => validateManufacturerField({ ...field, value }, source, mapping)).toThrow();
      }
      for (const context of [{ ...field.context, unit: 'kW' }, { ...field.context, fuel: 'diesel' },
        { ...field.context, qualifiers: { ...field.context.qualifiers, protocolLabel: 'invented' } }]) {
        expect(() => validateManufacturerField({ ...field, context }, source, mapping)).toThrow();
      }
    }
  });
  it('rejects nonconfirmed states, diagnostics, torque and fields from another block', async () => {
    const f = await manufacturerFixture(), c = f.candidate.payload, source = c.fields.thermalPower;
    expect(fieldMapping('manufacturer-technical-pdf-v1', f.layout.layoutId, 'thermalTorqueAt', c.locator.blockId)).toBeNull();
    expect(fieldMapping('manufacturer-technical-pdf-v1', f.layout.layoutId, 'thermalTorque', c.locator.blockId)).toBeNull();
    const mapping = fieldMapping('manufacturer-technical-pdf-v1', f.layout.layoutId, 'thermalPower', c.locator.blockId);
    const field = { state: 'missing', value: null, context: source.context };
    expect(() => validateManufacturerField(field, source, mapping)).toThrow();
    expect(() => validateManufacturerField({ ...field, state: 'confirmed', value: source.value }, { ...source, diagnostics: ['unresolved'] }, mapping)).toThrow();
  });
});

describe('closed numeric PDF policy', () => {
  it('maps exactly the descriptor numeric keys, with explicit units and separate emission domains', async () => {
    const f = await silverFixture();
    const full = JSON.parse(await (await import('node:fs/promises')).readFile(new URL('../../../../docs/catalogo/fixtures/inmetro-pdf-layouts.json', import.meta.url), 'utf8'));
    for (const layout of full.layouts) {
      expect(Object.keys(numericFields[layout.layoutId]).sort()).toEqual(layout.columns.filter((c) => c.kind === 'number').map((c) => c.field).sort());
      expect(Object.keys(numericFields[layout.layoutId])).toHaveLength(layout.layoutId === LAYOUT_ID ? 10 : 19);
      for (const col of layout.columns.filter((c) => c.kind === 'number')) expect(numericFields[layout.layoutId][col.field].unit).toBe(col.unit);
    }
    expect(f.original.edition).toBe('2013');
    expect(numericFields[LAYOUT_ID].co.unit).toBe('g/km'); expect(numericFields[NUMERIC_LAYOUT_ID].co.unit).toBe('mg/km');
    expect(numericFields[LAYOUT_ID].nmhc.domain).not.toBe(numericFields[NUMERIC_LAYOUT_ID].nmogNox.domain);
    expect(fieldMapping(POLICY_VERSION, NUMERIC_LAYOUT_ID, 'ethanolCity')).toBeNull();
    expect(fieldMapping(POLICY_VERSION, LAYOUT_ID, 'co')).toBeNull();
    expect(fieldMapping(NUMERIC_POLICY_VERSION, LAYOUT_ID, 'electricRange')).toBeNull();
    expect(fieldMapping('other', LAYOUT_ID, 'co')).toBeNull();
  });
  for (const [layoutId, fields] of Object.entries(numericFields)) for (const key of Object.keys(fields)) {
    it(`${layoutId}/${key}: preserves exact decimal, source context and evidence suggestions`, async () => {
      const { f, field, validate } = await preparedField(layoutId, key);
      expect(validate).not.toThrow(); expect(field.value).toBe('1.2500');
      const suggestions = suggestedContextEvidence(f, f.candidate.payload, NUMERIC_POLICY_VERSION)[key];
      expect(suggestions.unit).toHaveLength(1); expect(suggestions.documentEdition).toHaveLength(1);
      expect(suggestions.cycle).toBeUndefined();
      if (key.startsWith('equivalent')) expect(field.context.fuel).toBeNull();
    });
  }
  it.each(['0', '+0', '-0', '0.00000', '+0.000', '-0.000'])('preserves emission zero lexical form %s', async (token) => {
    const { field, validate } = await preparedField(LAYOUT_ID, 'fossilCo2Ethanol', token);
    expect(validate).not.toThrow(); expect(field.value).toBe(token);
  });
  it.each(['fuel_consumption', 'equivalent_electric_consumption', 'energy_consumption', 'electric_range'])('%s requires strictly positive decimals', (domain) => {
    for (const value of ['0', '+0', '-0.000', '-1', '1e2', '1 km', '1 2', '#####', '', null]) expect(validNumericValue(value, domain)).toBe(false);
    expect(validNumericValue('+0.000000000000000000000000000000001', domain)).toBe(true);
  });
  it.each(['-1', '#####', '1e2', '1 km', 'ND', '-', '\\'])('cannot confirm unreadable or negative source %s through correction', async (token) => {
    const f = await preparedField(NUMERIC_LAYOUT_ID, 'co', token);
    f.field.value = '1'; f.field.decision = 'correct'; expect(f.validate).toThrow();
  });
  it.each(['0', '-0', '+0'])('cannot correct source consumption zero %s into a positive confirmation', async (token) => {
    const f = await preparedField(LAYOUT_ID, 'ethanolCity', token); f.field.value = '1'; f.field.decision = 'correct'; expect(f.validate).toThrow();
  });
  it('allows documented missing/empty and invalid while retaining the source and null normalized value', async () => {
    for (const token of ['', ' ', '#####', '-1']) {
      const f = await preparedField(NUMERIC_LAYOUT_ID, 'co', token);
      f.field.state = token.trim() ? 'invalid' : 'missing'; f.field.value = null; expect(f.validate).not.toThrow();
    }
  });
  it('does not erase known context or reinterpret equivalent fuel and measurement units', async () => {
    const f = await preparedField(NUMERIC_LAYOUT_ID, 'equivalentElectricFlexEthanolCity');
    for (const mutate of [(c) => { c.fuel = 'ethanol'; }, (c) => { c.unit = 'km/kWh'; },
      (c) => { c.scenario = null; }, (c) => { c.mode = null; }, (c) => { c.qualifiers.referenceFuelLabel = null; }]) {
      const old = structuredClone(f.field.context); mutate(f.field.context); expect(f.validate).toThrow(); f.field.context = old;
    }
    expect(f.field.context.qualifiers.applicabilityLabel).toBe('VEHP FLEX Etanol');
    const common = await preparedField(NUMERIC_LAYOUT_ID, 'equivalentElectricCity');
    common.field.context.qualifiers.referenceFuelLabel = 'Gasolina'; expect(common.validate).toThrow();
    const grouped = await preparedField(NUMERIC_LAYOUT_ID, 'gasolineOrDieselCity');
    grouped.field.context.fuel = 'electricity'; expect(grouped.validate).toThrow();
    const energy = await preparedField(NUMERIC_LAYOUT_ID, 'energyConsumption');
    expect([energy.field.context.fuel, energy.field.context.scenario, energy.field.context.mode]).toEqual([null, null, null]);
  });
  it('requires same-row G/D fuel evidence and preserves E/E100 unknown', async () => {
    const f = await preparedField(NUMERIC_LAYOUT_ID, 'gasolineOrDieselCity');
    expect(f.field.context.fuel).toBe('gasoline');
    f.source.contextEvidence.fuel[1].itemIndexes = [999]; expect(f.validate).toThrow();
    for (const fuelCode of ['E', 'E100', 'unknown']) {
      const a = await silverFixture({ layoutId: NUMERIC_LAYOUT_ID, numericValues: { gasolineOrDieselCity: '1', fuelCode } });
      expect(a.candidate.payload.fields.gasolineOrDieselCity.context.fuel).toBeNull();
    }
  });
  it('keeps schema boundaries at old32/new33, nullable new dimensions and strict operator keys', async () => {
    const f = await silverFixture();
    const p = { reviewKey: 'test', candidateId: randomUUID(), candidateSha256: f.candidate.candidate_sha256,
      policyVersion: NUMERIC_POLICY_VERSION, expectedPreviousReviewId: null, action: 'defer', reason: 'wait', identity: null,
      fields: Array.from({ length: 33 }, (_, i) => ({ sourceFieldKey: `key${i}`, decision: 'defer', reason: 'wait' })) };
    expect(() => validateReviewProposal(p)).not.toThrow();
    expect(() => validateReviewProposal({ ...p, fields: [...p.fields, { sourceFieldKey: 'extra', decision: 'defer', reason: 'wait' }] })).toThrow();
    expect(() => validateReviewProposal({ ...p, policyVersion: POLICY_VERSION })).toThrow();
    expect(() => validateReviewProposal({ ...p, domain: 'co_emission' })).toThrow();
  });
  it('compares only the same domain and keeps incomplete candidate contexts separate', async () => {
    const { field } = await preparedField(LAYOUT_ID, 'co');
    Object.assign(field.context, { fuel: 'test-fuel', scenario: 'test-scenario', cycle: 'test-cycle', mode: 'test-mode' });
    Object.assign(field.context.qualifiers, { testProtocolLabel: 'test-protocol', referenceFuelLabel: 'test-reference' });
    const row = (domain) => ({ observation: { id: randomUUID(), subject_id: 'subject', field: domain, state: 'confirmed' }, context: field.context });
    const same = row('co_emission'), other = row('nox_emission');
    expect(currentComparable([same, other], field, 'subject', 'candidate', 'co_emission', NUMERIC_POLICY_VERSION)).toEqual([same.observation.id]);
    field.context.fuel = null;
    expect(currentComparable([same], field, 'subject', 'candidate', 'co_emission', NUMERIC_POLICY_VERSION)).toEqual([]);
  });
});
