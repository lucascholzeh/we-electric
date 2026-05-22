import * as combustionRepo from '../repositories/combustionRepository.js'
import * as autodata from './autodataService.js'

let _seedEmAndamento = null

/**
 * Garante que o catálogo de marcas foi populado, disparando o seed em background
 * apenas uma vez (debounce via promise compartilhada). Não bloqueia o caller.
 */
function garantirSeedEmBackground() {
  if (_seedEmAndamento) return
  _seedEmAndamento = seedMarcas()
    .catch((err) => {
      console.error('[combustionService] seed em background falhou:', err?.message ?? err)
    })
    .finally(() => {
      _seedEmAndamento = null
    })
}

/**
 * Lista marcas da tabela combustion_brands (populada via seedMarcas).
 * Se a tabela estiver vazia, dispara o seed em background (não bloqueante) e
 * cai no fallback de marcas distintas em combustion_vehicles para a resposta atual.
 */
export async function listarMarcas(filtro = '') {
  const total = await combustionRepo.contarMarcasBrand()
  if (total > 0) {
    return combustionRepo.listarMarcasDaBrand(filtro)
  }
  garantirSeedEmBackground()
  return combustionRepo.listarMarcas(filtro)
}

/**
 * Varre todo o catálogo AutoData, coleta todas as marcas e salva em combustion_brands.
 * Deve ser chamado uma única vez (ou para atualizar a lista).
 * Retorna { total, inseridas }.
 */
export async function seedMarcas() {
  const marcas = await autodata.listarTodasMarcasCompleto()
  const inseridas = await combustionRepo.salvarMarcasBrand(marcas)
  return { total: marcas.length, inseridas }
}

/**
 * Lista todos os modelos de uma marca existentes no banco (sem AutoData).
 * Usado para pré-popular o dropdown ao escolher a marca na calculadora.
 */
export async function listarModelosPorMarcaBanco(marca, limit = 50) {
  const modelos = await combustionRepo.listarModelosPorMarca(marca)
  return modelos.slice(0, limit)
}

/**
 * Busca modelos de uma marca que correspondam ao texto digitado.
 * Banco primeiro (filtra por marca + ILIKE no nome), complementa com AutoData.
 * Não salva ainda — só salva ao confirmar seleção em selecionarVeiculo().
 */
export async function buscarModelosPorMarca(marca, textoModelo) {
  const locais = await combustionRepo.buscarModelosPorMarcaETexto(marca, textoModelo)
  if (locais.length >= 5) return { fonte: 'banco', modelos: locais }

  try {
    const remotos = await autodata.buscarModelosPorMarca(marca, textoModelo)
    // Mistura: locais primeiro (já têm consumo), depois os da API não duplicados
    const idsLocais = new Set(locais.map((m) => m.autodata_id).filter(Boolean))
    const novos = remotos.filter((r) => !idsLocais.has(String(r.id)))
    return { fonte: remotos.length > 0 ? 'autodata' : 'banco', modelos: [...locais, ...novos] }
  } catch {
    return { fonte: 'banco', modelos: locais }
  }
}

/**
 * Confirma a seleção de um veículo pelo autodata_id:
 *  1. Verifica se já está no banco → retorna direto (sem chamada externa)
 *  2. Busca detalhe completo na AutoData (uma única chamada: veiculo + consumo)
 *  3. Normaliza e salva com upsert
 */
export async function selecionarVeiculo(autodataId) {
  const existente = await combustionRepo.buscarPorAutodataId(autodataId)
  if (existente) return existente

  const { veiculo, consumo } = await autodata.buscarDetalheCompleto(autodataId)
  if (!veiculo) {
    const err = new Error('Veículo não encontrado no catálogo AutoData.')
    err.status = 404
    throw err
  }

  const registro = autodata.normalizarRegistro(veiculo, consumo)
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
