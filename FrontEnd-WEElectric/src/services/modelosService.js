import { getMarcas, getModelos, getModeloPorId } from './api.js'

export async function listarMarcas() {
  const { data } = await getMarcas()
  return data
}

export async function listarModelos(filtros = {}) {
  const params = {}
  if (filtros.marca) params.marca = filtros.marca
  if (filtros.combustivel) params.combustivel = filtros.combustivel
  if (filtros.q) params.q = filtros.q
  const { data } = await getModelos(params)
  return data
}

export async function obterModeloPorId(id) {
  const { data } = await getModeloPorId(id)
  return data
}
