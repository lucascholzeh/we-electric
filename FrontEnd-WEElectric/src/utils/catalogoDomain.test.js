import { describe, it, expect } from 'vitest'
import { completeVehicle, fact, NOW, profile } from './catalogoFixtures.js'
import { costComparison, operatingCost, matchEligibility, currentPrice } from './catalogoDomain.js'

const hypotheses = { km: 15000, fuelPrice: 6, energyPrice: 1 }
describe('Gold product calculations with explicit synthetic facts', () => {
  it('does not advertise savings across incompatible cycles', () => {
    expect(costComparison({ value: 100, cycle: 'PBEV' }, { value: 50, cycle: 'WLTP' })).toBeNull()
    expect(costComparison({ value: 100, cycle: 'PBEV' }, { value: 50, cycle: 'PBEV' })).toEqual({ monthly: 50, annual: 600 })
  })
  it.each(['ICE', 'HEV', 'MHEV'])('%s uses only liquid fuel and distance weighting', (pt) => {
    expect(operatingCost(completeVehicle(pt), hypotheses).value).toBeCloseTo(6750)
  })
  it('BEV uses electrical quantities', () => expect(operatingCost(completeVehicle(), hypotheses).value).toBeCloseTo(2500))
  it.each([[0, 6750], [50, 4625], [100, 2500]])('PHEV user share %s%%', (electricShare, expected) => {
    expect(operatingCost(completeVehicle('PHEV'), { ...hypotheses, electricShare }).value).toBeCloseTo(expected)
  })
  it.each([undefined, null, '', -1, 101, NaN])('blocks invalid/missing PHEV share %s', (electricShare) => {
    expect(operatingCost(completeVehicle('PHEV'), { ...hypotheses, electricShare }).value).toBeNull()
  })
  it('requires only participating PHEV mode', () => {
    const v = completeVehicle('PHEV'); v.facts = v.facts.filter((f) => f.field !== 'electric_consumption')
    expect(operatingCost(v, { ...hypotheses, electricShare: 0 }).value).toBeCloseTo(6750)
    expect(operatingCost(v, { ...hypotheses, electricShare: 1 }).value).toBeNull()
  })
  it.each(['km/le', 'km/l', 'unknown'])('rejects electrical unit %s', (unit) => {
    const v = completeVehicle(); v.facts.filter((f) => f.field === 'electric_consumption').forEach((f) => { f.context.unit = unit })
    expect(operatingCost(v, hypotheses).value).toBeNull()
  })
  it('converts explicit electrical MJ/km dimensionally', () => {
    const v = completeVehicle(); v.facts.filter((f) => f.field === 'electric_consumption').forEach((f) => { f.field = 'energy_consumption'; f.value = 0.6; f.context.unit = 'MJ/km' })
    expect(operatingCost(v, hypotheses).value).toBeCloseTo(2500)
    v.facts.find((f) => f.field === 'energy_consumption').context.mode = 'combined'
    expect(operatingCost(v, hypotheses).value).toBeNull()
  })
  it('rejects different city/road cycles and mixed mode cycles', () => {
    const v = completeVehicle('PHEV'); v.facts.find((f) => f.field === 'fuel_consumption').context.cycle = 'WLTP'
    expect(operatingCost(v, { ...hypotheses, electricShare: 50 }).value).toBeNull()
  })
  it.each(['boot_capacity', 'seating_capacity', 'electric_range', 'electric_consumption'])('excludes removal of mandatory %s', (field) => {
    const v = completeVehicle(); v.facts = v.facts.filter((f) => f.field !== field)
    expect(matchEligibility(v, profile, { now: NOW }).eligible).toBe(false)
  })
  it('requires price, family and current line independently', () => {
    for (const key of ['prices', 'familyId', 'currentLine']) {
      const v = completeVehicle(); v[key] = key === 'prices' ? [] : null
      expect(matchEligibility(v, profile, { now: NOW }).eligible).toBe(false)
    }
    expect(matchEligibility(completeVehicle(), profile, { now: NOW }).eligible).toBe(true)
  })
  it.each(['electric_power', 'acceleration_0_100'])('requires scored performance input %s', (field) => {
    const v = completeVehicle(); v.facts = v.facts.filter((f) => f.field !== field)
    expect(matchEligibility(v, { ...profile, prioridade: 'performance' }, { now: NOW }).eligible).toBe(false)
  })
  it('expired price and stale line remain ineligible; history only waives line', () => {
    const v = completeVehicle(); v.currentLine.context.verified_at = '2026-10-01T00:00:00Z'
    expect(matchEligibility(v, profile, { now: NOW }).eligible).toBe(false)
    expect(matchEligibility(v, profile, { now: NOW, history: true }).eligible).toBe(true)
    v.prices[0].context.valid_until = '2026-11-25T12:00:00Z'
    expect(matchEligibility(v, profile, { now: NOW, history: true }).eligible).toBe(false)
  })
  it('checks FIPE Sao Paulo month, identity, year and fuel, never borrows new price', () => {
    const v = completeVehicle('HEV')
    expect(currentPrice(v, 'used', NOW)).toBeNull()
    v.prices.push(fact('fipe_reference', 100000, { currency: 'BRL', purchase_condition: 'used', price_kind: 'fipe', identity_match: true,
      fipe_code: 'synthetic', model_year: 2026, fuel: 'gasoline', reference_month: '2026-11-01' }))
    expect(currentPrice(v, 'used', NOW)?.value).toBe(100000)
    expect(currentPrice(v, 'used', Date.parse('2026-12-01T03:00:00Z'))).toBeNull()
  })
  it.each([
    ['seating_capacity', 'unit', 'km'], ['electric_range', 'fuel', 'gasoline'], ['electric_range', 'mode', 'combined'],
    ['electric_power', 'mode', 'combustion'], ['electric_power', 'component', 'thermal'], ['electric_power', 'fuel', 'gasoline'],
    ['acceleration_0_100', 'fuel', 'gasoline'], ['acceleration_0_100', 'mode', 'combustion'],
  ])('excludes contradictory %s context %s=%s', (field, key, value) => {
    const v = completeVehicle(); v.facts.find((f) => f.field === field).context[key] = value
    expect(matchEligibility(v, { ...profile, prioridade: 'performance' }, { now: NOW }).eligible).toBe(false)
  })
  it('rejects electrical-only range attributed as hybrid total range', () => {
    const v = completeVehicle('HEV'); v.facts.find((f) => f.field === 'total_range').context.mode = 'electric'
    expect(matchEligibility(v, profile, { now: NOW }).eligible).toBe(false)
  })
  it('rejects future FIPE validity and verification', () => {
    const v = completeVehicle('HEV')
    v.prices = [fact('fipe_reference', 100000, { currency: 'BRL', purchase_condition: 'used', price_kind: 'fipe', identity_match: true,
      fipe_code: 'synthetic', model_year: 2026, fuel: 'gasoline', reference_month: '2026-11-01', valid_from: '2026-11-26T00:00:00Z' })]
    expect(currentPrice(v, 'used', NOW)).toBeNull()
  })
})

