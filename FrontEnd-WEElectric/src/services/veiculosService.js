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
