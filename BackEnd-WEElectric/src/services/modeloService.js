import * as modeloRepo from '../repositories/modeloRepository.js'

export async function listarMarcas() {
  return modeloRepo.listarMarcas()
}

export async function listarModelos(filtros = {}) {
  const normalizados = {
    marca: filtros.marca ? String(filtros.marca).trim() : undefined,
    combustivel: filtros.combustivel
      ? String(filtros.combustivel).trim().toLowerCase()
      : undefined,
    q: filtros.q ? String(filtros.q).trim() : undefined,
  }
  return modeloRepo.listarModelos(normalizados)
}

// Modelos elétricos e híbridos com specs aninhadas — usado pelo Match
export async function listarModelosComSpecs(filtros = {}) {
  return modeloRepo.listarModelosComSpecs(filtros)
}

// Todos os veículos no formato flat — usado pela Calculadora
export async function listarVeiculosCalculadora() {
  return modeloRepo.listarVeiculosCalculadora()
}

export async function obterModeloPorId(id) {
  const modelo = await modeloRepo.obterModeloPorId(id)
  if (!modelo) {
    const error = new Error('Modelo não encontrado')
    error.status = 404
    throw error
  }
  return modelo
}

export async function obterHistoricoPrecos(carId) {
  return modeloRepo.obterHistoricoPrecos(carId)
}
