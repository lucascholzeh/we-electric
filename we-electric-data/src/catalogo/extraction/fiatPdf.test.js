import { describe, expect, it } from 'vitest';
import { fiatFixture } from '../../../scripts/fixtures/fiat.mjs';
import { adaptFiatPdf, FIAT_CONTRACT_ID, FIAT_LAYOUT_HASHES, FIAT_POLICY_VERSION, isFiatLayout, validateFiatContract } from './fiatPdf.js';
import { canonicalJson, extractionHash } from './persist.js';

const digest = (value) => extractionHash(canonicalJson(value));
const expectedHashes = {
  pulse: { output: 'f37bf8cbd0edfe02cb53e666e6d6a448d84759a25168cbd5a0b85d496ad0a70a',
    candidates: ['31663177c1c69e6c42615a66122d7e22c888efb009e7ece3ae25ed73e8757c68', '63c004a248c7aeddc93f45b86d7b2d3c2ad99b9f6557689be41aee668d2a6e89'] },
  fastback: { output: '7562489fa7b94987c6f7fda612c60e60c4f673e7f03a940bb395e451d4691306',
    candidates: ['8833892d570959748365c19241839de9fbc67a643e66afdae344b8643fac0a10', '76f2f485e42c49ba8731182c7daa7661d9462d44ddf02145fdecaa48e9f5d584'] },
};

describe('Fiat bounded documentary PDF adapter', () => {
  it.each([['pulse', 213, 130, 83, 38], ['fastback', 230, 138, 92, 39]])(
    'reconstructs exact preserved %s fingerprints and produces two private complete candidates', async (name, items, referenced, whitespace, decimals) => {
      const f = await fiatFixture(name), { contract, result, output } = f;
      expect(digest(contract)).toBe(FIAT_LAYOUT_HASHES[contract.layoutId]);
      expect(validateFiatContract(contract)).toBe(contract);
      expect(digest(result)).toBe(contract.source.canonicalResultSha256);
      expect(result.pages.map(digest)).toEqual(contract.pageFingerprints.map((page) => page.sha256));
      expect(output).toMatchObject({ contractId: FIAT_CONTRACT_ID, policyVersion: FIAT_POLICY_VERSION,
        adapter: { name: 'fiat-firecrawl-pdf-candidates', version: '1' }, publicationStatus: 'pending_review',
        reconciliation: { items, dispositions: { descriptor_reference: referenced, whitespace }, candidates: 2 } });
      expect(output.extraction).toEqual(contract.source);
      expect(output.extraction).toMatchObject({ targetSource: 'fiat_stellantis', provider: 'firecrawl', provenanceStatus: 'incomplete', ...f.provenance });
      for (const forbidden of ['originalArtifactId', 'originalSha256', 'originalByteLength', 'sourceSha256', 'byteLength']) expect(output.extraction).not.toHaveProperty(forbidden);
      expect(new Set(output.pages.flatMap((page) => page.items.map((item) => `${page.pageNumber}/${item.itemIndex}`))).size).toBe(items);
      expect(output.candidates.map((candidate) => candidate.fields.versionLabel.value)).toEqual(['Audace', 'Impetus']);
      expect(new Set(output.candidates.map((candidate) => candidate.id)).size).toBe(2);
      for (const candidate of output.candidates) {
        expect(candidate).toMatchObject({ subjectId: null, canonicalIdentity: null, modelYear: null, canonicalPropulsion: null,
          identityStatus: 'pending_review', publicationStatus: 'pending_review' });
        expect(Object.keys(candidate.fields)).toHaveLength(67);
        expect(Object.values(candidate.fields).filter((field) => field.readingState === 'parsed')).toHaveLength(decimals);
        expect(Object.values(candidate.fields).every((field) => field.promotion === 'defer_only' && field.domain === null && field.publicationStatus === 'pending_review')).toBe(true);
        expect(candidate.identityEvidence.modelYear).toEqual([]);
        expect(candidate.identityEvidence.market).toEqual([]);
        expect(candidate.identityEvidence.versionName).toHaveLength(2);
        for (const diagnostic of ['MODEL_YEAR_UNEVIDENCED', 'MARKET_UNEVIDENCED', 'CANONICAL_PROPULSION_UNEVIDENCED']) expect(candidate.diagnostics).toContain(diagnostic);
      }
      expect(digest(output)).toBe(expectedHashes[name].output);
      expect(output.candidates.map(digest)).toEqual(expectedHashes[name].candidates);
      const before = canonicalJson({ contract, result, provenance: f.provenance });
      expect(adaptFiatPdf(f)).toEqual(output);
      expect(canonicalJson({ contract, result, provenance: f.provenance })).toBe(before);
      output.candidates[0].fields.modelLabel.context.qualifiers.scope = 'changed';
      output.extraction.provenanceStatus = 'changed';
      expect(canonicalJson({ contract, result, provenance: f.provenance })).toBe(before);
    });

  it.each(['pulse', 'fastback'])('retains %s fuel, engine-speed ambiguity, battery charge, cycles and transmission mode', async (name) => {
    const f = await fiatFixture(name);
    for (const { fields } of f.output.candidates) {
      expect([fields.thermalPowerGasoline.value, fields.thermalPowerEthanol.value]).toEqual(['125', '130']);
      expect(fields.thermalPowerGasoline.context).toMatchObject({ unit: 'cv', fuel: 'gasoline', qualifiers: { component: 'thermal' } });
      expect(fields.thermalPowerGasoline.context.qualifiers).not.toHaveProperty('engineSpeedRpm');
      expect(fields.thermalPowerGasoline.diagnostics).toContain('RPM_PRINTED_ONLY_AT_END_OF_PAIR');
      expect(fields.thermalPowerGasoline.diagnosticEvidence.RPM_PRINTED_ONLY_AT_END_OF_PAIR).not.toHaveLength(0);
      expect(fields.thermalPowerEthanol.context).toMatchObject({ fuel: 'ethanol', qualifiers: { engineSpeedRpm: '5750' } });
      expect(fields.thermalPowerGasoline.text).toBe(fields.thermalPowerEthanol.text);
      for (const fuel of ['Gasoline', 'Ethanol']) {
        expect(fields[`thermalTorque${fuel}`]).toMatchObject({ value: '20.4', context: { unit: 'kgfm', qualifiers: { engineSpeedRpm: '1750' } } });
      }
      expect([fields.electricMotorVoltage.value, fields.systemVoltage.value]).toEqual(['12', '12']);
      expect(fields.batteryChargeCapacity).toMatchObject({ value: '68', context: { unit: 'Ah' } });
      expect(fields.auxiliaryBatteryChargeCapacity).toMatchObject({ value: '11', context: { unit: 'Ah' } });
      expect([fields.batteryChemistry.value, fields.auxiliaryBatteryChemistry.value]).toEqual(['chumbo', 'íon-lítio']);
      expect(fields.gearRatio1).toMatchObject({ value: '2.27', context: { mode: 'manual_emulated' } });
      expect(fields.reverseRatioRange.value).toBe('entre 2,60 e 0,42');
      expect(Object.values(fields).some((field) => field.value === '1.60')).toBe(true);
      const economy = ['fuelEconomyUrbanGasoline', 'fuelEconomyRoadGasoline', 'fuelEconomyUrbanEthanol', 'fuelEconomyRoadEthanol'].map((key) => fields[key]);
      expect(economy.map((field) => field.value)).toEqual(name === 'pulse' ? ['13.4', '14.4', '9.3', '10.2'] : ['12.6', '13.9', '8.9', '9.8']);
      expect(economy.map((field) => [field.context.scenario, field.context.fuel])).toEqual([
        ['Urbano', 'gasoline'], ['Estrada', 'gasoline'], ['Urbano', 'ethanol'], ['Estrada', 'ethanol'],
      ]);
      for (const field of economy) expect(field.context).toMatchObject({ cycle: 'PBEV', unit: 'km/l', qualifiers: { scope: 'shared_model_specification' } });
      for (const forbidden of ['modelYear', 'combinedPower', 'combinedTorque', 'electricRange', 'energyConsumption', 'tractionBatteryCapacity']) expect(fields).not.toHaveProperty(forbidden);
    }
  });

  it('preserves wrong printed speed units, missing Pulse height units and Fastback-only 3 kW', async () => {
    const pulse = (await fiatFixture()).output.candidates.map((candidate) => candidate.fields);
    const fastback = (await fiatFixture('fastback')).output.candidates.map((candidate) => candidate.fields);
    for (const [fields, speeds] of [[pulse, ['187,0 s', '189,0 s']], [fastback, ['194,0 s', '196,0 s']]]) for (const f of fields) {
      expect([f.topSpeedGasoline.value, f.topSpeedEthanol.value]).toEqual(speeds);
      for (const key of ['topSpeedGasoline', 'topSpeedEthanol']) expect(f[key]).toMatchObject({ readingState: 'text_preserved',
        context: { unit: 's' }, diagnostics: ['SPEED_PRINTED_WITH_TIME_UNIT'], promotion: 'defer_only', domain: null });
      expect([f.accelerationGasoline.value, f.accelerationEthanol.value]).toEqual(['9.7', '9.4']);
    }
    expect(pulse.map((f) => f.height.value)).toEqual(['1.550', '1.547']);
    for (const f of pulse) {
      expect(f.height).toMatchObject({ readingState: 'text_preserved', context: { unit: null }, diagnostics: ['HEIGHT_UNIT_ABSENT'] });
      expect(f).not.toHaveProperty('electricMotorLinePower');
    }
    expect(fastback.map((f) => f.height.value)).toEqual(['1547', '1544']);
    for (const f of fastback) {
      expect(f.electricMotorLinePower).toMatchObject({ value: '3', text: '12V\n–\n3kW', context: { unit: 'kW', qualifiers: { component: 'electric_motor' } },
        diagnostics: ['POWER_IN_VOLTAGE_ROW_RATING_UNSPECIFIED'] });
      expect(f.groundClearance).toMatchObject({ diagnostics: ['LOAD_CONDITION_UNSPECIFIED'] });
      expect(f.groundClearance.text).toBe('200,4 mm (Audace) / 198,6 mm\n(Impetus)');
      expect(f.groundClearance.context.qualifiers).not.toHaveProperty('loadCondition');
    }
  });

  it('keeps version-specific wheels, tyre association and inherited page-one section evidence', async () => {
    const pulse = (await fiatFixture()).output.candidates.map((candidate) => candidate.fields);
    const fastback = (await fiatFixture('fastback')).output.candidates.map((candidate) => candidate.fields);
    expect(pulse.map((f) => f.kerbWeight.value)).toEqual(['1234', '1245']);
    expect(fastback.map((f) => f.kerbWeight.value)).toEqual(['1253', '1271']);
    expect(pulse.map((f) => f.wheels.value)).toEqual(['R16 x 6,0', 'R17 x 6,0']);
    expect(fastback.map((f) => f.wheels.value)).toEqual(['R17 x 7,0', 'R18 x 7,0']);
    expect(pulse.map((f) => f.tyres.value)).toEqual(['195/60R16 89H (Goodyear / Pirelli)', '205/50R17 89H (Pirelli)']);
    expect(fastback.map((f) => f.tyres.value)).toEqual(['205/50R17\n89H\n(Pirelli)', '215/45 R18 93H\n(Continental)']);
    for (const f of [...pulse, ...fastback]) {
      expect(f.tyres.diagnostics).toContain('TYRE_VERSION_LINK_BY_RIM_AND_ORDER');
      expect(f.tyres.contextEvidence.matchingRim.length).toBeGreaterThan(0);
      expect(f.tyres.context.qualifiers.scope).toBe('matching_wheel_diameter_and_order');
    }
    expect(pulse[0].rearBrake.contextEvidence.section).toEqual([{ pageNumber: 1, itemIndexes: [112] }]);
    expect(pulse[0].rearBrake.evidence).toEqual([{ pageNumber: 2, itemIndexes: [1, 2, 3] }]);
    expect(fastback[0].frontDampers.contextEvidence.section).toEqual([{ pageNumber: 1, itemIndexes: [125] }]);
    expect(fastback[0].frontSpring.contextEvidence.section).toEqual([{ pageNumber: 1, itemIndexes: [125] }]);
    expect(fastback[0].frontSpring.evidence[0].pageNumber).toBe(2);
  });

  const contractMutations = {
    model: (c) => { c.blocks[0].fields.modelLabel.normalization.expectedValue = 'Fastback'; },
    version: (c) => { c.blocks[0].fields.versionLabel.normalization.expectedValue = 'Impetus'; },
    blockOrder: (c) => { c.blocks.reverse(); },
    fuel: (c) => { c.blocks[0].fields.thermalPowerGasoline.qualifiers.fuel = 'ethanol'; },
    scenario: (c) => { c.blocks[0].fields.fuelEconomyUrbanGasoline.qualifiers.scenario = 'Estrada'; },
    cycle: (c) => { c.blocks[0].fields.fuelEconomyUrbanGasoline.qualifiers.cycle = 'NEDC'; },
    mode: (c) => { c.blocks[0].fields.gearRatio1.qualifiers.mode = 'automatic'; },
    unit: (c) => { c.blocks[0].fields.topSpeedGasoline.unit = 'km/h'; },
    header: (c) => { c.blocks[0].fields.thermalPowerGasoline.header[0].itemIndexes = [26]; },
    field: (c) => { delete c.blocks[1].fields.fuelEconomyRoadEthanol; },
    diagnostic: (c) => { c.blocks[0].fields.topSpeedGasoline.diagnostics = []; },
    diagnosticEvidence: (c) => { c.blocks[0].fields.topSpeedGasoline.diagnosticEvidence = {}; },
    contextEvidence: (c) => { c.blocks[0].fields.tyres.contextEvidence.matchingRim = []; },
    promotion: (c) => { c.blocks[0].fields.thermalPowerGasoline.promotion = 'numeric'; },
    domain: (c) => { c.blocks[0].fields.thermalPowerGasoline.domain = 'power'; },
    modelYear: (c) => { c.blocks[0].modelYear = 2026; },
    identity: (c) => { c.blocks[0].subjectId = 'invented'; },
    hash: (c) => { c.pageFingerprints[0].sha256 = 'a'.repeat(64); },
    blankPin: (c) => { delete c.items['1/1']; },
    source: (c) => { c.source.targetSource = 'byd'; },
    response: (c) => { c.source.responseArtifactId = c.source.derivedArtifactId; },
    lineage: (c) => { c.source.provenanceStatus = 'complete'; },
  };
  it.each(Object.keys(contractMutations))('rejects altered approved descriptor: %s', async (name) => {
    const f = await fiatFixture();
    contractMutations[name](f.contract);
    expect(() => adaptFiatPdf(f)).toThrow('FIAT_DESCRIPTOR_NOT_APPROVED');
  });

  const resultMutations = {
    model: (r) => { r.pages[0].items[4].str = 'Fastback T200 Hybrid'; },
    header: (r) => { r.pages[0].items[23].str = 'Torque'; },
    version: (r) => { r.pages[1].items[38].str = r.pages[1].items[38].str.replace('Audace', 'Impetus'); },
    fuel: (r) => { r.pages[0].items[24].str = r.pages[0].items[24].str.replace('gasolina', 'etanol'); },
    scenario: (r) => { r.pages[1].items[90].str = 'Estrada'; },
    coordinates: (r) => { r.pages[0].items[24].transform[4] += 0.01; },
    width: (r) => { r.pages[0].items[24].width += 0.01; },
    order: (r) => { [r.pages[0].items[24], r.pages[0].items[25]] = [r.pages[0].items[25], r.pages[0].items[24]]; },
    pageOrder: (r) => { r.pages.reverse(); },
    pageView: (r) => { r.pages[0].view[2] += 1; },
    height: (r) => { r.pages[0].items[24].height += 1; },
    font: (r) => { r.pages[0].items[24].fontName = 'replaced'; },
    extraItem: (r) => { r.pages[0].items.push({ ...r.pages[0].items[1], itemIndex: r.pages[0].items.length }); },
    resultHash: (r) => { r.input.sha256 = 'a'.repeat(64); },
    byteLength: (r) => { r.input.byteLength++; },
  };
  it.each(Object.keys(resultMutations))('rejects altered preserved result: %s', async (name) => {
    const f = await fiatFixture();
    resultMutations[name](f.result);
    expect(() => adaptFiatPdf(f)).toThrow();
  });

  it.each(['pulse', 'fastback'])('rejects %s blank coordinate changes at both ends of every page', async (name) => {
    const f = await fiatFixture(name);
    let blanks = 0;
    // All pins are checked on valid input. Negative cases exercise each coordinate
    // on each page without repeating the same whole-result hash rejection 1,050 times.
    for (const page of f.result.pages) {
      const empty = page.items.filter(item => !item.str.trim()); blanks += empty.length;
      for (const item of new Set([empty[0], empty.at(-1)].filter(Boolean))) {
        for (let coordinate = 0; coordinate < 6; coordinate++) {
          const previous = item.transform[coordinate];
          item.transform[coordinate] += 0.01;
          expect(() => adaptFiatPdf(f)).toThrow('FIAT_UNSUPPORTED_LAYOUT');
          item.transform[coordinate] = previous;
        }
      }
    }
    expect(blanks).toBe(name === 'pulse' ? 83 : 92);
  });

  it.each(['derivedArtifactId', 'derivedSha256', 'derivedBytes', 'originalArtifactId', 'sourceSha256', 'byteLength', 'missing'])('requires explicit derived provenance: %s', async (key) => {
    const f = await fiatFixture();
    if (key === 'missing') f.provenance = null;
    else f.provenance[key] = key.endsWith('Bytes') ? 1 : 'incorrect';
    expect(() => adaptFiatPdf(f)).toThrow('FIAT_UNSUPPORTED_LAYOUT');
  });

  it('rejects cross-document result/provenance and inherited layout names', async () => {
    const pulse = await fiatFixture(), fastback = await fiatFixture('fastback');
    expect(() => adaptFiatPdf({ ...pulse, result: fastback.result })).toThrow();
    expect(() => adaptFiatPdf({ ...pulse, provenance: fastback.provenance })).toThrow();
    for (const layoutId of ['__proto__', 'constructor', 'toString', 'hasOwnProperty']) {
      expect(isFiatLayout(layoutId)).toBe(false);
      expect(() => validateFiatContract({ layoutId })).toThrow('FIAT_DESCRIPTOR_NOT_APPROVED');
    }
    expect(() => validateFiatContract(null)).toThrow('FIAT_DESCRIPTOR_NOT_APPROVED');
  });
});
