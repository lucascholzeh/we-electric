import * as condutorRepo from '../repositories/condutorRepository.js'

export async function obterPerfil(userId) {
  const perfil = await condutorRepo.findByUserId(userId)
  if (!perfil) {
    const error = new Error('Perfil de condutor não encontrado')
    error.status = 404
    throw error
  }
  return perfil
}

export async function salvarPerfil(userId, dados) {
  return condutorRepo.upsert(userId, dados)
}

export async function atualizarParcial(userId, dados) {
  const existente = await condutorRepo.findByUserId(userId)
  if (!existente) {
    const error = new Error('Perfil de condutor não encontrado. Crie o perfil com PUT /me antes.')
    error.status = 404
    throw error
  }
  return condutorRepo.patch(userId, dados)
}
