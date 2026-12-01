import { allVehicles, flat, resolve, isCombustion } from './catalogoLegacy.js'
import { catalogoError } from './catalogoService.js'

const vehicles = async () => (await allVehicles()).filter(isCombustion)
export async function listarMarcas(filtro = '') {
  return [...new Set((await vehicles()).map((v) => v.brandName).filter((v) => v && v.toLowerCase().includes(filtro.toLowerCase())))].sort()
}
export async function listarModelosPorMarcaBanco(marca) {
  return (await vehicles()).filter((v) => v.brandName?.toLowerCase() === marca.toLowerCase()).map(flat)
}
export async function buscarModelosPorMarca(marca, textoModelo) {
  const modelos = (await listarModelosPorMarcaBanco(marca)).filter((v) => v.nome.toLowerCase().includes(textoModelo.toLowerCase()))
  return { fonte: 'banco', modelos }
}
export async function buscarVeiculo(q) {
  return (await vehicles()).map(flat).filter((v) => v.nome.toLowerCase().includes(q.toLowerCase()))
}
export async function selecionarVeiculo(autodataId) {
  return flat(resolve(await allVehicles(), autodataId, 'autodata'))
}
export async function seedMarcas() { throw catalogoError(410, 'EXTERNAL_COLLECTION_DISABLED') }
