import { describe, expect, it } from 'vitest';
import { manufacturerFixture } from '../../../scripts/fixtures/manufacturer.mjs';
import { adaptManufacturerPdf, normalizeManufacturerValue } from './manufacturerPdf.js';
import { canonicalJson, extractionHash } from './persist.js';

describe('approved manufacturer PDF adapter offline', () => {
  it('reproduces both complete blocks and accounts for all 532 items', async () => {
    const f = await manufacturerFixture(), [diesel, v6] = f.output.candidates;
    expect([diesel, v6].map((c) => Object.keys(c.fields).length)).toEqual([60, 59]);
    expect([diesel, v6].map((c) => Object.values(c.fields).filter((v) => v.promotion === 'numeric').length)).toEqual([22, 23]);
    expect(f.output.reconciliation.items).toBe(532);
    expect(Object.values(f.output.reconciliation.dispositions).reduce((a, b) => a + b, 0)).toBe(532);
    expect(f.output.pages.flatMap((p) => p.items)).toHaveLength(532);
    expect(f.output.reconciliation.dispositions.unclassified ?? 0).toBeGreaterThanOrEqual(0);
    expect(extractionHash(canonicalJson((await manufacturerFixture()).output))).toBe(extractionHash(canonicalJson(f.output)));
    expect(diesel.subjectId).toBeNull(); expect(v6.modelYear).toBeNull(); expect(diesel.canonicalPropulsion).toBeNull();
  });
  it('preserves lexical precision, units, ambiguous torque and the literal descriptions', async () => {
    const { output } = await manufacturerFixture(); const [d, v] = output.candidates.map((c) => c.fields);
    for (const [key, expected] of Object.entries({ engineDisplacement: '2776', thermalPower: '180', thermalTorqueAt: '47.9', thermalTorqueMt: '44.9',
      battery12vVoltage: '12', battery12vCapacity: '70', alternatorCurrent: '140', turningDiameter: '11.80', kerbWeight: '2157', payload: '593', acceleration0To100: '10.8' })) expect(d[key].value).toBe(expected);
    for (const [key, expected] of Object.entries({ engineDisplacement: '3564', thermalPower: '239', thermalTorque: '33.5', alternatorCurrent: '150',
      kerbWeight: '2087', payload: '633', coolantCapacity: '10.5', acceleration0To100: '9.1' })) expect(v[key].value).toBe(expected);
    expect(d.thermalPower.context.qualifiers.engineSpeedRpm).toBe('3800'); expect(v.thermalPower.context.qualifiers.engineSpeedRpm).toBe('6600');
    expect(d.thermalPower.context.unit).toBe('cv'); expect(v.thermalTorque.context.unit).toBe('kgfm');
    expect(d.thermalTorqueAt.promotion).toBe('defer_only'); expect(d.thermalTorqueMt.diagnostics).toEqual(['DOCUMENT_VARIANT_APPLICABILITY_UNRESOLVED']);
    expect(d.battery12vCapacity.context.qualifiers.component).toBe('battery_12v');
    expect(d.bodyWidth.value).toBe('1902'); expect(d.totalWidth.value).toBe('2132');
    expect(d.weightDistributionLabel.value).toBe('54/46'); expect(d.weightDistributionLabel.header.map((r) => r.pageNumber)).toEqual([2, 3]);
    expect(v.coolantCapacity.header).toEqual(v.coolantCapacity.evidence);
    expect(d.luggageVolumeRangeLabel.value).toBe('235 a 1.830');
    expect(d.transmissionLabel.value).toContain('GR6 - Automática'); expect(d.brandLabel.value).toBe('Chevrolet');
    expect(Object.keys(d).some((key) => /electricRange|traction|kwh|combinedPower/iu.test(key))).toBe(false);
  });
  it.each(['result', 'page', 'item', 'descriptor', 'provenance'])('rejects entire altered %s', async (kind) => {
    const f = await manufacturerFixture(); const provenance = { sourceSha256: f.original.sha256, originalArtifactId: f.original.id, byteLength: Number(f.original.byte_length) };
    if (kind === 'result') f.result.pages.pop();
    if (kind === 'page') f.result.pages[0].view[2] = 999;
    if (kind === 'item') f.result.pages[5].items[24].str = '10,6';
    if (kind === 'descriptor') f.layout.blocks[0].fields.thermalPower.unit = 'kW';
    if (kind === 'provenance') provenance.originalArtifactId = '00000000-0000-4000-8000-000000000001';
    expect(() => adaptManufacturerPdf({ result: f.result, provenance, contract: f.layout })).toThrow();
  });
  it.each(['1.23', '1.234.56', '12.34', '1e3', 'NaN', '1,2,3', '-1', '12 kg', ' 12', '12\n'])('rejects malformed decimal %s completely', (text) => {
    expect(() => normalizeManufacturerValue(text, { kind: 'decimal_pt_BR', pattern: '^(.+)$', capture: 1 })).toThrow();
  });
});
