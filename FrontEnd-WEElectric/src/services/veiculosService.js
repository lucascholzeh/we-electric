import api from './api.js'

/**
 * Lista de elétricos e híbridos no formato flat — Calculadora.
 * Shape: { id, nome, marca, combustivel, consumo, consumoKwh, consumoL }
 */
export async function listarVeiculosCalculadora() {
  const { data } = await api.get('/v1/veiculos')
  return data?.data ?? []
}

/**
 * Lista de elétricos e híbridos com specs aninhadas — Match.
 * Shape: { id, marca, modelo, combustivel, specs: { autonomia_km, preco_base, ... } }
 */
export async function listarVeiculosMatch() {
  const { data } = await api.get('/v1/modelos/com-specs')
  return data?.data ?? []
}

/**
 * Busca on-demand de veículos a combustão via AutoData.
 * Verifica cache no banco antes de chamar a API externa.
 * Shape retornado: { id, nome, marca, combustivel, consumo, consumo_cidade, consumo_estrada, classificacao_inmetro, ano }
 */
export async function buscarCombustao(q) {
  const { data } = await api.get('/v1/combustion/buscar', { params: { q } })
  return data?.data ?? []
}

/** Lista marcas de veículos a combustão. Filtro opcional por prefixo. */
export async function listarMarcasCombustao(q = '') {
  const { data } = await api.get('/v1/combustion/marcas', { params: q ? { q } : {} })
  return data?.data ?? []
}

/** Busca modelos de uma marca pelo texto digitado. fonte: 'banco' | 'autodata' */
export async function buscarModelosCombustao(marca, modelo) {
  const { data } = await api.get('/v1/combustion/modelos', { params: { marca, modelo } })
  return { modelos: data?.data ?? [], fonte: data?.fonte ?? 'banco' }
}

/**
 * Lista modelos de uma marca apenas do banco (sem chamar AutoData).
 * Usado para pré-popular o dropdown ao escolher a marca.
 */
export async function listarModelosCombustaoBanco(marca, limit = 50) {
  const { data } = await api.get('/v1/combustion/modelos-banco', { params: { marca, limit } })
  return data?.data ?? []
}

/**
 * Seleciona um veículo pelo autodata_id.
 * Salva no banco se ainda não existir. Retorna registro completo com consumo.
 */
export async function selecionarVeiculoCombustao(autodataId) {
  const { data } = await api.post('/v1/combustion/selecionar', { autodata_id: autodataId })
  return data?.data ?? null
}
