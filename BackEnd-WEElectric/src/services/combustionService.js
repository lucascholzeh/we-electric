import * as combustionRepo from '../repositories/combustionRepository.js'
import * as autodata from './autodataService.js'

/**
 * Lista marcas: banco primeiro, complementa com AutoData se resultado escasso.
 */
export async function listarMarcas(filtro = '') {
  const locais = await combustionRepo.listarMarcas(filtro)
  if (locais.length >= 5) return locais

  try {
    const remotas = await autodata.listarMarcas(filtro)
    const todas = [...new Set([...locais, ...remotas])].sort()
    return todas
  } catch {
    return locais
  }
}

/**
 * Lista modelos de uma marca: banco primeiro.
 * Se banco vazio, busca na AutoData (não salva ainda — só salva ao selecionar).
 */
export async function listarModelosPorMarca(marca) {
  const locais = await combustionRepo.listarModelosPorMarca(marca)
  if (locais.length > 0) return { fonte: 'banco', modelos: locais }

  try {
    const remotos = await autodata.listarModelosPorMarca(marca)
    return { fonte: 'autodata', modelos: remotos }
  } catch (err) {
    const error = new Error('Serviço AutoData indisponível.')
    error.status = 503
    throw error
  }
}

/**
 * Seleciona um veículo pelo autodata_id:
 *  1. Verifica se já está no banco → retorna direto
 *  2. Busca consumo na AutoData → normaliza → salva no banco
 */
export async function selecionarVeiculo(autodataId) {
  const existente = await combustionRepo.buscarPorAutodataId(autodataId)
  if (existente) return existente

  const catalogBody = await autodata.buscarItemCatalogo(autodataId)
  if (!catalogBody) {
    const err = new Error('Veículo não encontrado no catálogo AutoData.')
    err.status = 404
    throw err
  }

  const consumo = await autodata.buscarConsumo(autodataId)
  const registro = autodata.normalizarRegistro(catalogBody, consumo)
  if (!registro) {
    const err = new Error('Dados de consumo indisponíveis para este veículo.')
    err.status = 422
    throw err
  }

  return combustionRepo.upsertVeiculo(registro)
}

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
