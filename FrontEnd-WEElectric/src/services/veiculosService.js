import { catalogoClient } from './catalogoService.js'
import { adaptVehicle } from '@/utils/catalogoDomain.js'

export async function carregarCatalogo(filters = {}) {
  const query = Object.fromEntries(Object.entries({ linha: 'history', compra: 'new', ...filters }).filter(([, v]) => v !== ''))
  const snapshot = await catalogoClient.list(query)
  return { ...snapshot, vehicles: snapshot.vehicles.map((v) => adaptVehicle(v, snapshot.meta, filters.compra || 'new')) }
}
export async function listarVeiculosCalculadora(filters = {}) { return (await carregarCatalogo(filters)).vehicles }
export async function listarVeiculosMatch(filters = {}) { return (await carregarCatalogo({ linha: 'current', ...filters })).vehicles }
export async function buscarCombustao(q) { return (await carregarCatalogo({ nome: q })).vehicles.filter((v) => ['ICE', 'HEV', 'PHEV', 'MHEV'].includes(v.powertrain?.value)) }
export async function listarMarcasCombustao() { return (await carregarCatalogo()).facets.marcas }
export async function buscarModelosCombustao(marca, modelo) { return { modelos: (await carregarCatalogo({ marca, nome: modelo })).vehicles, fonte: 'catalogo' } }
export async function listarModelosCombustaoBanco(marca) { return (await carregarCatalogo({ marca })).vehicles }
export async function selecionarVeiculoCombustao(id) { const snapshot = await catalogoClient.details([id]); return adaptVehicle(snapshot.vehicles[0], snapshot.meta) }
