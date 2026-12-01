import { operatingCost, powertrainOf } from './catalogoDomain.js'
export const PRECO_GASOLINA_LITRO = 6.50
export const PRECO_ENERGIA_RESIDENCIAL = 0.85
export const PRECO_ENERGIA_POSTO = 2.20
export const KM_MENSAL_PADRAO = 1500

// Paleta para distinguir até 3 modelos comparados em gráficos (radar, TCO, etc).
// Verde WE (marca) + dourado + ciano-poeirento — quente-frio com o primary protagonista, todos passando contraste 4.5:1 sobre #111.
export const MODELO_CORES = ['#A3E635', '#FCD34D', '#6FB5C9']

function num(v) {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? n : null
}

// `consumo_cidade`/`consumo_estrada` valem só para o motor a combustão
// (combustão pura ou modo combustão dos híbridos). EVs puros não preenchem
// esses campos — só `consumo_*_eletrico`.
export function consumoCidade(modelo) {
  if (modelo?.combustivel === 'eletrico') return null
  return num(modelo?.specs?.consumo_cidade)
}

export function consumoEstrada(modelo) {
  if (modelo?.combustivel === 'eletrico') return null
  return num(modelo?.specs?.consumo_estrada)
}

export function consumoMisto(modelo) {
  const c = consumoCidade(modelo)
  const e = consumoEstrada(modelo)
  const vals = [c, e].filter((v) => v != null)
  if (!vals.length) return null
  return vals.reduce((a, b) => a + b, 0) / vals.length
}

export function consumoCidadeEletrico(modelo) {
  return num(modelo?.specs?.consumo_cidade_eletrico)
}

export function consumoEstradaEletrico(modelo) {
  return num(modelo?.specs?.consumo_estrada_eletrico)
}

export function consumoEletricoMisto(modelo) {
  const c = consumoCidadeEletrico(modelo)
  const e = consumoEstradaEletrico(modelo)
  const vals = [c, e].filter((v) => v != null)
  if (!vals.length) return null
  return vals.reduce((a, b) => a + b, 0) / vals.length
}

// Resolve consumo por (variante × cenário). Cenário: 'cidade' | 'estrada' | 'misto'.
function consumoPara(modelo, variante, cenario) {
  const eletrica = variante === 'residencial' || variante === 'posto'
  if (eletrica) {
    if (cenario === 'cidade') return consumoCidadeEletrico(modelo)
    if (cenario === 'estrada') return consumoEstradaEletrico(modelo)
    return consumoEletricoMisto(modelo)
  }
  // gasolina (combustão direta ou modo combustão do híbrido)
  if (cenario === 'cidade') return consumoCidade(modelo)
  if (cenario === 'estrada') return consumoEstrada(modelo)
  return consumoMisto(modelo)
}

export function custoPor100Km(modelo, variante, cenario = 'misto') {
  if (modelo?.catalogo) {
    const pt = powertrainOf(modelo)
    if (variante === 'gasolina' && pt === 'BEV' || variante !== 'gasolina' && pt !== 'BEV') return null
    return operatingCost(modelo, { km: 100, scenario: cenario, fuelPrice: modelo.simulation?.fuelPrice ?? PRECO_GASOLINA_LITRO,
      energyPrice: modelo.simulation?.energyPrice ?? (variante === 'posto' ? PRECO_ENERGIA_POSTO : PRECO_ENERGIA_RESIDENCIAL),
      electricShare: modelo.simulation?.electricShare, fuel: modelo.simulation?.fuel }).value
  }
  const consumo = consumoPara(modelo, variante, cenario)
  if (!consumo) return null
  let preco = 0
  if (variante === 'gasolina') preco = PRECO_GASOLINA_LITRO
  else if (variante === 'residencial') preco = PRECO_ENERGIA_RESIDENCIAL
  else if (variante === 'posto') preco = PRECO_ENERGIA_POSTO
  else return null
  return (100 / consumo) * preco
}

export function custoMensal(modelo, variante, km = KM_MENSAL_PADRAO, cenario = 'misto') {
  const c = custoPor100Km(modelo, variante, cenario)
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

// HEV: tem motor elétrico (potência elétrica ou bateria) mas no banco está
// como `combustao` (não recarrega na tomada). Para o usuário tratamos como híbrido.
export function ehHEV(modelo) {
  if (modelo?.catalogo) return powertrainOf(modelo) === 'HEV'
  if (modelo?.combustivel !== 'combustao') return false
  const s = modelo?.specs || modelo || {}
  return (s.potencia_eletrica_cv != null && s.potencia_eletrica_cv > 0)
    || (s.capacidade_bateria_kwh != null && s.capacidade_bateria_kwh > 0)
}

// Categoria a ser exibida ao usuário ('eletrico' | 'hibrido' | 'combustao').
// HEV (combustao + motor elétrico) é mostrado como hibrido.
export function combustivelExibido(modelo) {
  if (ehHEV(modelo)) return 'hibrido'
  return modelo?.combustivel ?? null
}

const LABELS_COMBUSTIVEL = {
  eletrico: 'Elétrico',
  hibrido: 'Híbrido',
  combustao: 'Combustão',
}

export function combustivelLabel(modelo) {
  return LABELS_COMBUSTIVEL[combustivelExibido(modelo)] ?? '—'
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

/**
 * Retorna as linhas de consumo descritivas para exibição, variando por
 * tipo de combustível:
 *  - elétrico: 2 linhas elétricas (cidade + estrada)
 *  - híbrido: 4 linhas (combustão cidade/estrada + elétrico cidade/estrada)
 *  - combustão: 2 linhas a combustão
 *
 * Cada linha: { chave, label, valor (string), unidade, fonte }
 * - fonte: 'eletrico' | 'combustao' (para colorização/ícones)
 */
export function linhasConsumo(modelo) {
  const cat = combustivelExibido(modelo)
  const linhas = []

  const cidEle = consumoCidadeEletrico(modelo)
  const estEle = consumoEstradaEletrico(modelo)
  const cidGas = consumoCidade(modelo)
  const estGas = consumoEstrada(modelo)

  function fmt(v, un) {
    return v != null ? `${formatarNumero(v, 1)} ${un}` : '—'
  }

  if (cat === 'eletrico') {
    linhas.push({
      chave: 'cidade_eletrico',
      label: 'Consumo cidade (elétrico)',
      labelCurto: 'Cidade',
      valor: fmt(cidEle, 'km/kWh'),
      bruto: cidEle,
      unidade: 'km/kWh',
      fonte: 'eletrico',
    })
    linhas.push({
      chave: 'estrada_eletrico',
      label: 'Consumo estrada (elétrico)',
      labelCurto: 'Estrada',
      valor: fmt(estEle, 'km/kWh'),
      bruto: estEle,
      unidade: 'km/kWh',
      fonte: 'eletrico',
    })
    return linhas
  }

  if (cat === 'hibrido') {
    linhas.push({
      chave: 'cidade_combustao',
      label: 'Consumo cidade (combustão)',
      labelCurto: 'Cidade combustão',
      valor: fmt(cidGas, 'km/L'),
      bruto: cidGas,
      unidade: 'km/L',
      fonte: 'combustao',
    })
    linhas.push({
      chave: 'estrada_combustao',
      label: 'Consumo estrada (combustão)',
      labelCurto: 'Estrada combustão',
      valor: fmt(estGas, 'km/L'),
      bruto: estGas,
      unidade: 'km/L',
      fonte: 'combustao',
    })
    linhas.push({
      chave: 'cidade_eletrico',
      label: 'Consumo cidade (elétrico)',
      labelCurto: 'Cidade elétrico',
      valor: fmt(cidEle, 'km/kWh'),
      bruto: cidEle,
      unidade: 'km/kWh',
      fonte: 'eletrico',
    })
    linhas.push({
      chave: 'estrada_eletrico',
      label: 'Consumo estrada (elétrico)',
      labelCurto: 'Estrada elétrico',
      valor: fmt(estEle, 'km/kWh'),
      bruto: estEle,
      unidade: 'km/kWh',
      fonte: 'eletrico',
    })
    return linhas
  }

  // combustão pura
  linhas.push({
    chave: 'cidade_combustao',
    label: 'Consumo cidade (combustão)',
    labelCurto: 'Cidade',
    valor: fmt(cidGas, 'km/L'),
    bruto: cidGas,
    unidade: 'km/L',
    fonte: 'combustao',
  })
  linhas.push({
    chave: 'estrada_combustao',
    label: 'Consumo estrada (combustão)',
    labelCurto: 'Estrada',
    valor: fmt(estGas, 'km/L'),
    bruto: estGas,
    unidade: 'km/L',
    fonte: 'combustao',
  })
  return linhas
}
