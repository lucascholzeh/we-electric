export const PRECO_GASOLINA_LITRO = 6.50
export const PRECO_ENERGIA_RESIDENCIAL = 0.85
export const PRECO_ENERGIA_POSTO = 2.20
export const KM_MENSAL_PADRAO = 1500

function num(v) {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? n : null
}

export function consumoCidade(modelo) {
  return num(modelo?.specs?.consumo_cidade)
}

export function consumoEstrada(modelo) {
  return num(modelo?.specs?.consumo_estrada)
}

export function consumoMisto(modelo) {
  const c = consumoCidade(modelo)
  const e = consumoEstrada(modelo)
  const vals = [c, e].filter((v) => v != null)
  if (!vals.length) return null
  return vals.reduce((a, b) => a + b, 0) / vals.length
}

export function consumoEletricoMisto(modelo) {
  if (modelo?.combustivel === 'eletrico') return consumoMisto(modelo)
  return num(modelo?.specs?.consumo_eletrico)
}

export function consumoGasolinaMisto(modelo) {
  const c = modelo?.combustivel
  if (c === 'combustao' || c === 'hibrido') return consumoMisto(modelo)
  return null
}

export function custoPor100Km(modelo, variante) {
  let consumo = null
  let preco = 0
  if (variante === 'gasolina') {
    consumo = consumoGasolinaMisto(modelo)
    preco = PRECO_GASOLINA_LITRO
  } else if (variante === 'residencial') {
    consumo = consumoEletricoMisto(modelo)
    preco = PRECO_ENERGIA_RESIDENCIAL
  } else if (variante === 'posto') {
    consumo = consumoEletricoMisto(modelo)
    preco = PRECO_ENERGIA_POSTO
  }
  if (!consumo) return null
  return (100 / consumo) * preco
}

export function custoMensal(modelo, variante, km = KM_MENSAL_PADRAO) {
  const c = custoPor100Km(modelo, variante)
  if (c == null) return null
  return c * (km / 100)
}

export function custoEncherTanque(modelo) {
  const litros = num(modelo?.specs?.capacidade_tanque_l)
  if (!litros) return null
  return litros * PRECO_GASOLINA_LITRO
}

export function custoCarregarBateria(modelo, variante) {
  const kwh = num(modelo?.specs?.capacidade_bateria_kwh)
  if (!kwh) return null
  const preco = variante === 'posto' ? PRECO_ENERGIA_POSTO : PRECO_ENERGIA_RESIDENCIAL
  return kwh * preco
}

export function custoMaisBaratoPor100Km(modelo) {
  const variantes = ['gasolina', 'residencial', 'posto']
  const values = variantes
    .map((v) => ({ variante: v, valor: custoPor100Km(modelo, v) }))
    .filter((o) => o.valor != null)
  if (!values.length) return null
  return values.reduce((a, b) => (a.valor <= b.valor ? a : b))
}

export function formatarMoeda(valor) {
  if (valor == null) return '—'
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 2,
  }).format(valor)
}

export function formatarNumero(valor, casas = 2) {
  if (valor == null) return '—'
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: casas,
    maximumFractionDigits: casas,
  }).format(valor)
}
