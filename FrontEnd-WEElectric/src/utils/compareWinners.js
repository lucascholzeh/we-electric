import {
  custoMaisBaratoPor100Km,
  custoMensal,
  formatarMoeda,
  formatarNumero,
  KM_MENSAL_PADRAO,
} from './custos.js'
import { accelerationFact, contextOf, declaredRange, numericFact, operatingCost, principalPower } from './catalogoDomain.js'

function num(v) {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? n : null
}

function potenciaPrincipal(modelo) {
  if (modelo?.catalogo) return num(principalPower(modelo)?.value)
  const s = modelo?.specs || {}
  return num(s.potencia_combinada_cv) ?? num(s.potencia_eletrica_cv) ?? num(s.potencia_combustao_cv)
}

export const CATEGORIAS = [
  {
    chave: 'autonomia',
    label: 'Mais autonomia',
    icone: 'estrada',
    unidade: 'km',
    menorMelhor: false,
    getter: (m) => num(m?.specs?.autonomia_km),
    formatarValor: (v) => `${Math.round(v).toLocaleString('pt-BR')} km`,
    formatarDiff: (d) => `+${Math.round(d).toLocaleString('pt-BR')} km de autonomia`,
  },
  {
    chave: 'economia',
    label: 'Mais econômico',
    icone: 'raio',
    unidade: 'R$/100km',
    menorMelhor: true,
    getter: (m) => custoMaisBaratoPor100Km(m)?.valor ?? null,
    formatarValor: (v) => `${formatarMoeda(v)} / 100 km`,
    formatarDiff: (d) => `${formatarMoeda(d)} mais barato a cada 100 km`,
  },
  {
    chave: 'potencia',
    label: 'Mais potente',
    icone: 'raio-cheio',
    unidade: 'cv',
    menorMelhor: false,
    getter: potenciaPrincipal,
    formatarValor: (v) => `${Math.round(v)} cv`,
    formatarDiff: (d) => `+${Math.round(d)} cv de potência`,
  },
  {
    chave: 'aceleracao',
    label: 'Acelera mais rápido',
    icone: 'foguete',
    unidade: 's',
    menorMelhor: true,
    getter: (m) => num(m?.specs?.tempo_0_100),
    formatarValor: (v) => `${formatarNumero(v, 1)} s (0–100)`,
    formatarDiff: (d) => `${formatarNumero(d, 1)} s mais rápido no 0–100`,
  },
  {
    chave: 'espaco',
    label: 'Mais porta-malas',
    icone: 'caixa',
    unidade: 'L',
    menorMelhor: false,
    getter: (m) => num(m?.specs?.porta_malas_l),
    formatarValor: (v) => `${Math.round(v)} L`,
    formatarDiff: (d) => `+${Math.round(d)} L de porta-malas`,
  },
]

function valoresValidos(modelos, categoria) {
  const valid = modelos
    .map((m, i) => ({ i, modelo: m, valor: categoria.getter(m) }))
    .filter((o) => o.valor != null)
  const catalog = valid.filter((v) => v.modelo.catalogo)
  if (!catalog.length) return valid
  if (catalog.length !== valid.length) return []
  const signature = (vehicle) => {
    let fact
    switch (categoria.chave) {
      case 'potencia': fact = principalPower(vehicle); break
      case 'aceleracao': fact = accelerationFact(vehicle); break
      case 'espaco': fact = numericFact(vehicle, 'boot_capacity', 'l'); break
      case 'autonomia': fact = declaredRange(vehicle); break
      case 'economia': {
        const cost = operatingCost(vehicle, { km: 100, fuelPrice: 6.5, energyPrice: 0.85 })
        return cost.value == null ? null : `BRL/100km|misto|${cost.cycle}`
      }
      default: return null
    }
    if (!fact) return null
    const c = contextOf(fact)
    return JSON.stringify([fact.field, c.unit, c.cycle, c.mode, c.fuel, c.measurement, c.capacityCondition, c.protocolLabel])
  }
  const first = signature(catalog[0].modelo)
  return first && catalog.every((v) => signature(v.modelo) === first) ? valid : []
}
export function categoriaComparavel(modelos, categoria) {
  return valoresValidos(modelos, categoria).length >= 2
}

// Retorna { categoria, vencedor, valor, segundoColocado, valorSegundo, diferenca }
// ou null se não houver pelo menos 2 modelos com dado válido (categoria omitida).
export function vencedorCategoria(modelos, categoria) {
  if (!Array.isArray(modelos) || modelos.length < 2) return null
  const validos = valoresValidos(modelos, categoria)
  if (validos.length < 2) return null

  const ordenados = [...validos].sort((a, b) =>
    categoria.menorMelhor ? a.valor - b.valor : b.valor - a.valor,
  )
  const top = ordenados[0]
  const segundo = ordenados[1]
  if (top.valor === segundo.valor) return null // empate técnico — sem vencedor

  return {
    categoria,
    vencedor: top.modelo,
    indiceVencedor: top.i,
    valor: top.valor,
    segundoColocado: segundo.modelo,
    valorSegundo: segundo.valor,
    diferenca: Math.abs(top.valor - segundo.valor),
  }
}

// Retorna array completo de vencedores por categoria (omite categorias sem ganhador).
export function todosVencedores(modelos) {
  return CATEGORIAS.map((cat) => vencedorCategoria(modelos, cat)).filter(Boolean)
}

// Retorna { modelo, indice, vitorias, margem, totalCategorias } do vencedor geral.
// Em empate de vitórias, prefere quem tem maior soma de margem percentual.
export function vencedorGeral(modelos) {
  if (!Array.isArray(modelos) || modelos.length < 2) return null
  const vencedores = todosVencedores(modelos)
  if (!vencedores.length) return null

  const contagem = modelos.map(() => ({ vitorias: 0, margemAcumulada: 0 }))
  for (const v of vencedores) {
    const idx = v.indiceVencedor
    contagem[idx].vitorias++
    const denom = v.categoria.menorMelhor ? v.valorSegundo : v.valor
    if (denom > 0) contagem[idx].margemAcumulada += v.diferenca / denom
  }

  const max = Math.max(...contagem.map((c) => c.vitorias))
  if (max === 0) return null

  const candidatos = contagem
    .map((c, i) => ({ ...c, indice: i }))
    .filter((c) => c.vitorias === max)
  candidatos.sort((a, b) => b.margemAcumulada - a.margemAcumulada)

  const ganhador = candidatos[0]
  return {
    modelo: modelos[ganhador.indice],
    indice: ganhador.indice,
    vitorias: ganhador.vitorias,
    margem: ganhador.margemAcumulada,
    totalCategorias: vencedores.length,
  }
}

// Retorna as categorias em que `modelo` (no índice `indice`) bate todos os outros.
export function categoriasVencidas(indice, modelos) {
  return todosVencedores(modelos).filter((v) => v.indiceVencedor === indice)
}

// Insight comercial em frase única.
// Prioriza economia anual e autonomia (categorias mais "vendáveis").
export function insightComercial(vencedorGeralResult, modelos) {
  if (!vencedorGeralResult) return null
  const { indice } = vencedorGeralResult
  const venceu = categoriasVencidas(indice, modelos)
  if (!venceu.length) return null

  const partes = []
  const economia = venceu.find((v) => v.categoria.chave === 'economia')
  if (economia) {
    const economiaMensal =
      (economia.valorSegundo - economia.valor) * (KM_MENSAL_PADRAO / 100)
    const economiaAnual = economiaMensal * 12
    if (economiaAnual >= 100) {
      partes.push(`economiza ${formatarMoeda(economiaAnual)}/ano em combustível`)
    }
  }
  const autonomia = venceu.find((v) => v.categoria.chave === 'autonomia')
  if (autonomia) {
    partes.push(`tem ${Math.round(autonomia.diferenca)} km a mais de autonomia`)
  }
  const aceleracao = venceu.find((v) => v.categoria.chave === 'aceleracao')
  if (aceleracao && partes.length < 2) {
    partes.push(`acelera ${formatarNumero(aceleracao.diferenca, 1)} s mais rápido`)
  }
  const potencia = venceu.find((v) => v.categoria.chave === 'potencia')
  if (potencia && partes.length < 2) {
    partes.push(`entrega ${Math.round(potencia.diferenca)} cv a mais`)
  }

  if (!partes.length) return null
  const nome = `${modelos[indice].marca} ${modelos[indice].modelo}`
  if (partes.length === 1) return `O ${nome} ${partes[0]} que o concorrente.`
  return `O ${nome} ${partes[0]} e ${partes[1]} que o concorrente.`
}

// Custo mensal mais barato (qualquer variante) — usado pra ranking de economia.
export function custoMensalMaisBarato(modelo, km = KM_MENSAL_PADRAO) {
  const variantes = ['gasolina', 'residencial', 'posto']
  const valores = variantes
    .map((v) => custoMensal(modelo, v, km))
    .filter((v) => v != null)
  if (!valores.length) return null
  return Math.min(...valores)
}
