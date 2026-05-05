import * as combustionRepo from '../repositories/combustionRepository.js'
import * as autodata from './autodataService.js'

/**
 * Busca veículos a combustão: primeiro no banco (cache), depois na AutoData.
 *
 * Fluxo:
 * 1. Consulta combustion_vehicles com similaridade pg_trgm
 * 2. Cache hit → retorna imediatamente
 * 3. Cache miss → busca no catálogo AutoData
 * 4. Para cada candidato: busca consumo e normaliza
 * 5. Salva no banco (cache para próximas buscas)
 * 6. Retorna resultados
 */
export async function buscarVeiculo(q) {
  const resultadosLocais = await combustionRepo.buscarPorTexto(q)
  if (resultadosLocais.length > 0) {
    return resultadosLocais
  }

  let candidatos
  try {
    candidatos = await autodata.buscarNoCatalogo(q)
  } catch (err) {
    // Repropaga preservando o status (503) quando o service de baixo
    // já marcou a falha — assim o controller responde 503 e o front
    // mostra erro real ao invés de "Nenhum veículo encontrado".
    if (err?.status) throw err
    const error = new Error('Serviço AutoData indisponível. Tente novamente em instantes.')
    error.status = 503
    throw error
  }

  if (!candidatos.length) {
    return []
  }

  const salvos = []
  await Promise.all(
    candidatos.map(async (item) => {
      const consumo = await autodata.buscarConsumo(item.id)
      const registro = autodata.normalizarRegistro(item, consumo)
      if (!registro) return
      const salvo = await combustionRepo.upsertVeiculo(registro)
      if (salvo) salvos.push(salvo)
    })
  )

  return salvos
}
