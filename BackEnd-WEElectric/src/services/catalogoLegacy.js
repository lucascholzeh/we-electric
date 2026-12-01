import { catalogoService, catalogoError } from './catalogoService.js'
import { vehicleIdSchema } from '../validations/catalogoSchemas.js'

export const legacyIds = (v) => Object.fromEntries(['cars', 'combustion_vehicles'].map((scope) => [scope,
  v.sourceIdentifiers.filter((i) => i.namespace === scope).map((i) => i.identifier)]))
const fuel = (v) => ({ BEV: 'eletrico', HEV: 'hibrido', PHEV: 'hibrido', MHEV: 'hibrido', ICE: 'combustao' })[v.powertrain.value] ?? null
const scalar = (v, field, axes = {}) => {
  const candidates = v.facts.filter((f) => f.field === field && f.state === 'confirmed' && f.value !== null
    && Object.entries(axes).every(([key, value]) => f.context?.[key] === value))
  return candidates.length === 1 ? candidates[0].value : null
}
export function legacySpecs(v) {
  return {
    consumo_cidade: scalar(v, 'fuel_consumption', { fuel: 'gasoline', scenario: 'city', unit: 'km/l' }),
    consumo_estrada: scalar(v, 'fuel_consumption', { fuel: 'gasoline', scenario: 'highway', unit: 'km/l' }),
    consumo_cidade_eletrico: scalar(v, 'electric_consumption', { scenario: 'city', unit: 'km/kWh' }),
    consumo_estrada_eletrico: scalar(v, 'electric_consumption', { scenario: 'highway', unit: 'km/kWh' }),
    autonomia_km: scalar(v, 'electric_range', { unit: 'km' }),
    potencia_eletrica_cv: scalar(v, 'electric_power', { unit: 'cv' }),
    potencia_combustao_cv: scalar(v, 'thermal_power', { unit: 'cv' }),
    potencia_combinada_cv: scalar(v, 'combined_power', { unit: 'cv' }),
    porta_malas_l: scalar(v, 'boot_capacity', { unit: 'l' }),
    preco_base: scalar(v, 'suggested_price', { currency: 'BRL', purchase_condition: 'new' }),
    capacidade_tanque_l: scalar(v, 'fuel_tank_capacity', { unit: 'l' }),
    capacidade_bateria_kwh: scalar(v, 'battery_capacity', { unit: 'kWh' }),
    tempo_0_100: scalar(v, 'acceleration_0_100', { unit: 's' }),
    velocidade_maxima_kmh: scalar(v, 'maximum_vehicle_speed', { unit: 'km/h' }),
    numero_lugares: scalar(v, 'seating_capacity'), classificacao_inmetro: scalar(v, 'inmetro_classification'),
    fonte_dados: null, confiabilidade: null,
  }
}
function carsId(v) {
  const ids = legacyIds(v).cars
  return ids.length === 1 && /^[1-9]\d*$/.test(ids[0]) && Number.isSafeInteger(Number(ids[0])) ? Number(ids[0]) : v.id
}
export function modelo(v) {
  return { id: carsId(v), vehicle_id: v.id, modelo: [v.familyName, v.versionName].filter(Boolean).join(' '),
    ano: v.modelYear ?? null, combustivel: fuel(v), marca: v.brandName ?? null, brand_id: null,
    imagem_url: null, descricao: null, specs: legacySpecs(v), legacyIds: legacyIds(v),
    sourceIdentifiers: v.sourceIdentifiers, estados: { motorizacao: v.powertrain.state, combustivel: v.fuel.state }, facts: v.facts }
}
export function flat(v) {
  const s = legacySpecs(v)
  return { ...modelo(v), id: v.id, nome: [v.brandName, v.familyName, v.versionName].filter(Boolean).join(' '),
    consumoKwh: s.consumo_cidade_eletrico, consumoL: s.consumo_cidade,
    consumo: v.powertrain.value === 'BEV' ? s.consumo_cidade_eletrico : s.consumo_cidade,
    consumo_cidade: s.consumo_cidade, consumo_estrada: s.consumo_estrada,
    modelo_limpo: [v.familyName, v.versionName].filter(Boolean).join(' '), classificacao_inmetro: s.classificacao_inmetro,
    autodata_id: v.sourceIdentifiers.find((i) => i.namespace === 'autodata')?.identifier ?? null }
}
export const allVehicles = async (revision) => (await catalogoService.read(revision)).vehicles
export function resolve(vehicles, id, namespace = 'cars') {
  const uuid = vehicleIdSchema.safeParse(String(id))
  const matches = vehicles.filter((v) => uuid.success && v.id === uuid.data
    || v.sourceIdentifiers.some((i) => i.namespace === namespace && i.identifier === String(id)))
  if (matches.length > 1) throw catalogoError(409, 'AMBIGUOUS_IDENTIFIER')
  if (!matches.length) throw catalogoError(404, 'UNKNOWN_EXTERNAL_ID')
  return matches[0]
}
export const isCombustion = (v) => ['ICE', 'HEV', 'PHEV', 'MHEV'].includes(v.powertrain.value)
