import { allVehicles, modelo, flat, resolve } from './catalogoLegacy.js'

export async function listarMarcas() {
  return [...new Set((await allVehicles()).map((v) => v.brandName).filter(Boolean))].sort()
    .map((nome) => ({ id: null, nome, slug: nome.toLowerCase().replace(/\s+/g, '-') }))
}
export async function listarModelos(filtros = {}) {
  return (await allVehicles()).map(modelo).filter((v) => (!filtros.marca || v.marca?.toLowerCase() === filtros.marca.toLowerCase())
    && (!filtros.combustivel || v.combustivel === filtros.combustivel)
    && (!filtros.q || `${v.marca} ${v.modelo}`.toLowerCase().includes(filtros.q.toLowerCase())))
}
export async function listarModelosComSpecs() { return (await allVehicles()).map(modelo) }
export async function listarVeiculosCalculadora() { return (await allVehicles()).map(flat) }
export async function obterModeloPorId(id) { return modelo(resolve(await allVehicles(), id)) }
export async function obterHistoricoPrecos(id) {
  return resolve(await allVehicles(), id).facts.filter((f) => ['suggested_price', 'fipe_reference'].includes(f.field))
    .map((f) => ({ preco: f.historicalValue ?? f.value, registrado_em: f.context?.valid_from ?? null,
      state: f.state, context: f.context, provenanceId: f.provenanceId }))
}
