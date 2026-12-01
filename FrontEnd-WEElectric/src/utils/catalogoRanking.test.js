import { describe, it, expect, vi, afterEach } from 'vitest'
import { completeVehicle, fact, NOW, profile } from './catalogoFixtures.js'
import { adaptVehicle } from './catalogoDomain.js'
import { rankearVeiculos } from './matchScoring.js'
import { CATEGORIAS, vencedorCategoria } from './compareWinners.js'
afterEach(() => vi.useRealTimers())
const adapted = (id = 'a') => adaptVehicle(completeVehicle('BEV', id), { revision: 'synthetic', expiresAt: new Date(NOW + 60000).toISOString() }, 'new', NOW)
describe('catalog ranking and comparable advantages', () => {
  it.each([0, 1, 2, 3])('returns exactly %s eligible families, no padding', (count) => {
    vi.useFakeTimers(); vi.setSystemTime(NOW)
    const vehicles = Array.from({ length: count }, (_, i) => adapted(String(i)))
    const partial = adapted('partial'); partial.facts = []
    expect(rankearVeiculos(profile, [...vehicles, partial], { now: NOW })).toHaveLength(count)
  })
  it('groups by canonical family UUID and does not merge shared first words', () => {
    vi.useFakeTimers(); vi.setSystemTime(NOW)
    const a = adapted('a'), b = adapted('b'), c = adapted('c')
    a.modelo = 'Corolla Cross'; b.modelo = 'Corolla Sedan'; c.modelo = 'Completely Different'
    c.familyId = a.familyId
    const ranking = rankearVeiculos(profile, [a, b, c], { now: NOW })
    expect(ranking).toHaveLength(2)
    expect(ranking.find((v) => v.veiculo.familyId === a.familyId).variantes).toHaveLength(2)
    expect(ranking.every((v) => !/silêncio|ergonomia|acima da média|equipamento/i.test(v.score.justificativa))).toBe(true)
  })
  it('scores only the participating PHEV mode and selected flex fuel', () => {
    vi.useFakeTimers(); vi.setSystemTime(NOW)
    const v = completeVehicle('PHEV', 'p'); v.facts = v.facts.filter((f) => f.field !== 'fuel_consumption')
    const electric = { ...adaptVehicle(v, null, 'new', NOW), simulation: { electricShare: 100 } }
    const results = rankearVeiculos(profile, [electric], { now: NOW, electricShare: 100 })
    expect(results).toHaveLength(1)
    expect(results[0].score.dimensoes.prioridade).toBe(25)
    const h = completeVehicle('HEV', 'h'); h.fuel.value = 'flex'
    const flex = { ...adaptVehicle(h, null, 'new', NOW), simulation: { fuel: 'gasoline' } }
    const selected = rankearVeiculos(profile, [flex], { now: NOW, fuel: 'gasoline' })
    expect(selected).toHaveLength(1)
    expect(selected[0].score.dimensoes.prioridade).toBeCloseTo(73.333333)
  })
  it.each([[0, 73.333333], [50, 49.166666], [100, 25]])('scores PHEV %s%% from participating measured modes', (share, expected) => {
    vi.useFakeTimers(); vi.setSystemTime(NOW)
    const v = completeVehicle('PHEV', 'p')
    if (share === 0) v.facts = v.facts.filter((f) => f.field !== 'electric_consumption')
    if (share === 100) v.facts = v.facts.filter((f) => f.field !== 'fuel_consumption')
    const vehicle = { ...adaptVehicle(v, null, 'new', NOW), simulation: { electricShare: share } }
    const ranking = rankearVeiculos(profile, [vehicle], { now: NOW, electricShare: share })
    expect(ranking).toHaveLength(1)
    expect(ranking[0].score.dimensoes.prioridade).toBeCloseTo(expected)
  })
  it('scores ethanol consumption selected independently of gasoline on flex', () => {
    vi.useFakeTimers(); vi.setSystemTime(NOW)
    const v = completeVehicle('HEV'); v.fuel.value = 'flex'
    v.facts.push(...v.facts.filter((f) => f.field === 'fuel_consumption').map((f) => ({ ...f, value: Number(f.value) * 0.7, context: { ...f.context, fuel: 'ethanol' } })))
    const vehicle = { ...adaptVehicle(v, null, 'new', NOW), simulation: { fuel: 'ethanol' } }
    const ranking = rankearVeiculos(profile, [vehicle], { now: NOW, fuel: 'ethanol' })
    expect(ranking).toHaveLength(1)
    expect(ranking[0].score.dimensoes.prioridade).toBeCloseTo(33.333333)
  })
  it('only awards available comparable metrics', () => {
    const a = adapted('a'), b = adapted('b')
    b.facts.find((f) => f.field === 'boot_capacity').value = 600; b.specs.porta_malas_l = 600
    const space = CATEGORIAS.find((c) => c.chave === 'espaco'), range = CATEGORIAS.find((c) => c.chave === 'autonomia')
    expect(vencedorCategoria([a, b], space).vencedor.id).toBe('b')
    b.specs.autonomia_km = 600; b.facts.find((f) => f.field === 'electric_range').context.cycle = 'WLTP'
    expect(vencedorCategoria([a, b], range)).toBeNull()
    b.facts.find((f) => f.field === 'boot_capacity').context.unit = 'kg'
    expect(vencedorCategoria([a, b], space)).toBeNull()
  })
  it('uses the validated principal component value for ranking and advantage', () => {
    vi.useFakeTimers(); vi.setSystemTime(NOW)
    const v = completeVehicle(), extra = fact('combined_power', 999, { unit: 'cv' })
    v.facts.push(extra)
    const vehicle = adaptVehicle(v, null, 'new', NOW)
    const category = CATEGORIAS.find((c) => c.chave === 'potencia')
    expect(category.getter(vehicle)).toBe(200)
    const score = rankearVeiculos({ ...profile, prioridade: 'performance' }, [vehicle], { now: NOW })[0].score
    expect(score.dimensoes.prioridade).toBeCloseTo(50.588235)
  })
})
