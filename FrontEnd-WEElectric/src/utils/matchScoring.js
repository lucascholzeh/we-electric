/**
 * Lógica de scoring para o Match de veículos.
 * Funções puras — sem dependência de Vue/framework.
 */

import {
  custoPor100Km,
  combustivelExibido,
  consumoCidade,
  consumoEstrada,
  consumoCidadeEletrico,
  consumoEstradaEletrico,
  formatarMoeda,
} from './custos.js'
import { consumptionPerKm, confirmed, matchEligibility, operatingCost, powertrainOf, principalPower } from './catalogoDomain.js'
const declaredPower = (v) => v.catalogo ? Number(principalPower(v)?.value) : v.specs?.potencia_combinada_cv ?? v.specs?.potencia_eletrica_cv ?? null

function efficiencyScore(vehicle, scenario, min, max, liquidMin = min, liquidMax = max) {
  const pt = powertrainOf(vehicle), simulation = vehicle.simulation || {}
  const share = pt === 'BEV' ? 1 : pt === 'PHEV' ? Number(simulation.electricShare) / 100 : 0
  const fuel = simulation.fuel || (confirmed(vehicle.fuel) ? vehicle.fuel.value : null)
  const electric = share > 0 ? consumptionPerKm(vehicle, true, scenario) : null
  const liquid = share < 1 ? consumptionPerKm(vehicle, false, scenario, fuel) : null
  return (electric ? lerp(1 / electric.quantity, min, max) * share : 0)
    + (liquid ? lerp(1 / liquid.quantity, liquidMin, liquidMax) * (1 - share) : 0)
}

// ── Mapeamentos ──

// Indicador secundário de tipo de uso (cidade vs. estrada). Não é mais a fonte
// principal de km/dia — para isso usamos `km_mensal_medio` direto.
const KM_DIARIO_POR_DESLOCAMENTO = {
  cidade_curta: 20,
  cidade_longa: 70,
  estrada_curta: 60,
  estrada_longa: 100,
}

const FAIXA_INVESTIMENTO = {
  ate_80k: [0, 80000],
  '80k_150k': [80000, 150000],
  '150k_250k': [150000, 250000],
  '250k_mais': [250000, Infinity],
  nao_definido: null,
}

const AUTONOMIA_MIN_VIAGEM_LONGA = {
  nunca: 0,
  ate_3_mes: 300,
  ate_10_mes: 350,
  mais_10_mes: 400,
}

const FREQUENCIAS_COM_FOCO = ['ate_10_mes', 'mais_10_mes']

// ── Helpers ──

function clamp(val, min = 0, max = 100) {
  return Math.max(min, Math.min(max, val))
}

function lerp(val, min, max) {
  if (max === min) return 100
  return clamp(((val - min) / (max - min)) * 100)
}

function consumoCidadeUso(veiculo) {
  if (veiculo?.combustivel === 'eletrico') return consumoCidadeEletrico(veiculo)
  return consumoCidade(veiculo)
}

function consumoEstradaUso(veiculo) {
  if (veiculo?.combustivel === 'eletrico') return consumoEstradaEletrico(veiculo)
  return consumoEstrada(veiculo)
}

function autonomiaEfetiva(veiculo) {
  return veiculo.specs?.autonomia_km || 0
}

function necessidadeAutonomia(perfil) {
  const kmMes = perfil.km_mensal_medio || 0
  const kmDiarioReal = kmMes / 22
  const fallback = KM_DIARIO_POR_DESLOCAMENTO[perfil.perfil_deslocamento] || 50
  // Se o usuário declarou km/mês, usa ele (com folga de 40%). Senão cai no
  // estimado pelo perfil de deslocamento.
  const base = kmMes > 0 ? kmDiarioReal * 1.4 : fallback * 1.3
  // Garante autonomia mínima para viagens longas
  return Math.max(base, AUTONOMIA_MIN_VIAGEM_LONGA[perfil.frequencia_viagens_longas] || 0)
}

function custoMensalEstimado(perfil, veiculo) {
  const kmMes = perfil.km_mensal_medio || 0
  if (!kmMes) return null
  if (veiculo.catalogo) return operatingCost(veiculo, { km: kmMes, fuelPrice: veiculo.simulation?.fuelPrice ?? 6.5,
    energyPrice: veiculo.simulation?.energyPrice ?? 0.85, electricShare: veiculo.simulation?.electricShare, fuel: veiculo.simulation?.fuel }).value
  const custo100 = custoPor100Km(veiculo, 'residencial') ?? custoPor100Km(veiculo, 'gasolina')
  if (!custo100) return null
  return (custo100 * kmMes) / 100
}

// ── Dimensões de scoring ──

function scoreAutonomia(perfil, veiculo) {
  const necessidade = necessidadeAutonomia(perfil)
  const autonomia = autonomiaEfetiva(veiculo)
  if (!autonomia) return 30

  // Zona de conforto: 100 quando autonomia >= 1.8× necessidade, escala linear
  // a partir de 0.8× necessidade.
  let score = lerp(autonomia, necessidade * 0.8, necessidade * 1.8)

  // Penalidade adicional se a autonomia ficar abaixo do mínimo de viagem longa
  const minViagem = AUTONOMIA_MIN_VIAGEM_LONGA[perfil.frequencia_viagens_longas] || 0
  if (minViagem > 0 && autonomia < minViagem) {
    const fator = lerp(autonomia, minViagem * 0.6, minViagem) / 100
    score = score * fator
  }

  // Bônus para híbridos com tanque generoso (autonomia combinada real, não HEV pequeno)
  if (
    combustivelExibido(veiculo) === 'hibrido' &&
    autonomia >= 800 &&
    (veiculo.specs?.capacidade_tanque_l || 0) > 30
  ) {
    score = Math.min(100, score + 10)
  }

  return clamp(score)
}

function scorePreco(perfil, veiculo) {
  const faixa = FAIXA_INVESTIMENTO[perfil.faixa_investimento]
  const preco = veiculo.specs?.preco_base

  if (!faixa || !preco) return 80 // neutro se não definido

  const [min, max] = faixa

  if (preco >= min && preco <= max) return 100

  if (preco < min) {
    const diff = (min - preco) / min
    return clamp(100 - diff * 40)
  }

  if (max === Infinity) return 100
  // Penalidade menos agressiva (antes era *300 — derrubava 30pts a 10% acima)
  const excesso = (preco - max) / max
  return clamp(100 - excesso * 120)
}

function scorePrioridade(perfil, veiculo) {
  const specs = veiculo.specs
  if (!specs) return 50

  switch (perfil.prioridade) {
    case 'economia': {
      if (veiculo.catalogo) return efficiencyScore(veiculo, 'misto', 4, 12, 6, 16)
      // Eficiência abstrata (consumo misto). O custo real mensal já entra em
      // `economiaReal` — aqui evitamos dupla contagem.
      const cMisto = veiculo.catalogo
        ? (veiculo.combustivel === 'eletrico' ? veiculo.consumoKwh : veiculo.consumoL)
        :
        specs.consumo_cidade_eletrico && specs.consumo_estrada_eletrico
          ? (specs.consumo_cidade_eletrico + specs.consumo_estrada_eletrico) / 2
          : specs.consumo_cidade && specs.consumo_estrada
            ? (specs.consumo_cidade + specs.consumo_estrada) / 2
            : null
      if (!cMisto) return 50
      // EV: ~6 km/kWh = 50, ~12 km/kWh = 100. Combustão: 8 km/L = 50, 16 km/L = 100.
      const ehEletrico = veiculo.catalogo ? veiculo.combustivel === 'eletrico' : veiculo.combustivel === 'eletrico' || specs.consumo_cidade_eletrico
      return ehEletrico ? lerp(cMisto, 4, 12) : lerp(cMisto, 6, 16)
    }

    case 'conforto': {
      const portaMalas = specs.porta_malas_l || 0
      const autonomia = specs.autonomia_km || 0
      const scorePM = lerp(portaMalas, 200, 550)
      const scoreAut = lerp(autonomia, 200, 600)
      return clamp(scorePM * 0.5 + scoreAut * 0.5)
    }

    case 'performance': {
      const potencia = declaredPower(veiculo)
      const tempo = specs.tempo_0_100 || 15
      const scorePot = potencia != null ? lerp(potencia, 60, 400) : 50
      const scoreTempo = lerp(15 - tempo, 0, 10)
      return clamp(scorePot * 0.5 + scoreTempo * 0.5)
    }

    case 'sustentabilidade': {
      if (veiculo.catalogo) return ({ BEV: 100, PHEV: 55, HEV: 37.5, MHEV: 37.5 })[powertrainOf(veiculo)] ?? 20
      if (veiculo.combustivel === 'eletrico') return 100
      if (veiculo.combustivel === 'hibrido') {
        const eletrico = specs.consumo_cidade_eletrico || 0
        return clamp(55 + lerp(eletrico, 3, 6) * 0.15)
      }
      const ehHev = specs.potencia_eletrica_cv > 0 || specs.capacidade_bateria_kwh > 0
      if (ehHev) return 37.5
      return 20
    }

    default:
      return 70
  }
}

function scorePassageiros(perfil, veiculo) {
  const passageiros = perfil.passageiros_frequentes || 1
  const portaMalas = veiculo.specs?.porta_malas_l || 0
  const usoFamilia = perfil.uso_principal === 'familia'

  let portaMalasIdeal
  if (passageiros >= 6) portaMalasIdeal = 500
  else if (passageiros >= 4) portaMalasIdeal = 400
  else if (passageiros >= 3 || usoFamilia) portaMalasIdeal = 350
  else portaMalasIdeal = 200

  let score = lerp(portaMalas, portaMalasIdeal * 0.5, portaMalasIdeal * 1.2)

  if (usoFamilia && portaMalas >= 450) {
    score = Math.min(100, score + 10)
  }

  return clamp(score)
}

function scoreUsoPadrao(perfil, veiculo) {
  const specs = veiculo.specs
  if (!specs) return 50

  const deslocamento = perfil.perfil_deslocamento || ''
  const ehCidade = deslocamento.startsWith('cidade')
  const consumoC = consumoCidadeUso(veiculo) || 0
  const consumoE = consumoEstradaUso(veiculo) || 0
  const uso = perfil.uso_principal

  let score
  if (ehCidade) {
    score = veiculo.catalogo ? efficiencyScore(veiculo, 'cidade', 4, 10) : lerp(consumoC, 4, 10)
    if (veiculo.combustivel === 'eletrico') score += 8
    // Trabalho na cidade: bônus extra para EV (baixa manutenção + paradas curtas)
    if (uso === 'trabalho' && veiculo.combustivel === 'eletrico') score += 4
  } else {
    const scoreConsumo = veiculo.catalogo ? efficiencyScore(veiculo, 'estrada', 4, 10) : lerp(consumoE, 4, 10)
    const scoreAut = lerp(autonomiaEfetiva(veiculo), 300, 800)
    score = scoreConsumo * 0.6 + scoreAut * 0.4
    if (combustivelExibido(veiculo) === 'hibrido') score += 8
    // Lazer em estrada favorece autonomia
    if (uso === 'lazer') score += 5
  }

  return clamp(score)
}

function scoreEconomiaReal(perfil, veiculo) {
  const custoMensal = custoMensalEstimado(perfil, veiculo)
  if (custoMensal == null) {
    // Sem km/mês ou sem consumo conhecido → neutro (não diferencia)
    return perfil.km_mensal_medio ? 50 : 60
  }
  // R$50/mês = 100, R$500/mês = 0 (clampado). Escala em R$ absolutos para que
  // perfis de alta rodagem realmente penalizem combustão cara.
  return clamp(lerp(500 - custoMensal, 0, 450))
}

function scoreFocoViagem(perfil, veiculo) {
  if (!FREQUENCIAS_COM_FOCO.includes(perfil.frequencia_viagens_longas)) return null

  const specs = veiculo.specs || {}
  const foco = perfil.foco_viagem

  if (foco === 'performance') {
    const pot = declaredPower(veiculo)
    const tempo = specs.tempo_0_100 || 15
    return clamp(lerp(pot, 100, 350) * 0.5 + lerp(15 - tempo, 0, 10) * 0.5)
  }
  if (foco === 'conforto_economia') {
    const consumoE = consumoEstradaUso(veiculo) || 0
    const aut = autonomiaEfetiva(veiculo)
    return clamp((veiculo.catalogo ? efficiencyScore(veiculo, 'estrada', 4, 12) : lerp(consumoE, 4, 12)) * 0.5 + lerp(aut, 400, 800) * 0.5)
  }
  // equilibrado (ou foco_viagem ausente quando frequência exigia — fallback neutro)
  return clamp(
    lerp(autonomiaEfetiva(veiculo), 400, 700) * 0.4 +
    (veiculo.catalogo ? efficiencyScore(veiculo, 'estrada', 4, 12) : lerp(consumoEstradaUso(veiculo) || 0, 4, 12)) * 0.3 +
    lerp(declaredPower(veiculo), 100, 300) * 0.3,
  )
}

// ── Pesos dinâmicos ──

function calcularPesos(perfil) {
  const viaja = FREQUENCIAS_COM_FOCO.includes(perfil.frequencia_viagens_longas)
  const usoFamilia = perfil.uso_principal === 'familia'

  const pesos = {
    autonomia: 0.18,
    preco: 0.22,
    prioridade: 0.18,
    passageiros: 0.12,
    usoPadrao: 0.12,
    economiaReal: 0.18,
    focoViagem: 0,
  }

  if (usoFamilia) {
    pesos.passageiros += 0.06
    pesos.prioridade -= 0.06
  }

  if (viaja) {
    pesos.autonomia += 0.04
    pesos.focoViagem = 0.10
    pesos.usoPadrao -= 0.07
    pesos.passageiros -= 0.04
    pesos.economiaReal -= 0.03
  }

  if (perfil.prioridade === 'economia') {
    pesos.economiaReal += 0.05
    pesos.prioridade -= 0.05
  }

  // Garantia de sanidade — total deve fechar 1.0
  if (typeof console !== 'undefined' && console.assert) {
    const soma = Object.values(pesos).reduce((a, b) => a + b, 0)
    console.assert(Math.abs(soma - 1) < 1e-6, `Pesos do match não somam 1: ${soma}`)
  }

  return pesos
}

// ── Score total ──

export function calcularMatchScore(perfil, veiculo) {
  const pesos = calcularPesos(perfil)

  const dimensoes = {
    autonomia: scoreAutonomia(perfil, veiculo),
    preco: scorePreco(perfil, veiculo),
    prioridade: scorePrioridade(perfil, veiculo),
    passageiros: scorePassageiros(perfil, veiculo),
    usoPadrao: scoreUsoPadrao(perfil, veiculo),
    economiaReal: scoreEconomiaReal(perfil, veiculo),
  }

  const fv = scoreFocoViagem(perfil, veiculo)
  if (fv !== null) dimensoes.focoViagem = fv

  // Soma ponderada usando apenas as dimensões ativas
  let total = 0
  for (const [key, valor] of Object.entries(dimensoes)) {
    total += valor * (pesos[key] || 0)
  }
  total = Math.round(total)

  return { total: clamp(total), dimensoes, pesos }
}

// Chave de "família" do modelo: marca + primeira palavra do modelo
// (ex: BYD Dolphin, BYD Dolphin Diamond e BYD Dolphin EV → "byd|dolphin").
export function familiaModelo(veiculo) {
  if (veiculo?.catalogo) return veiculo.familyId || `unknown:${veiculo.id}`
  const marca = (veiculo?.marca || '').trim().toLowerCase()
  const modelo = (veiculo?.modelo || '').trim().toLowerCase()
  const base = modelo.split(/\s+/)[0] || modelo
  return `${marca}|${base}`
}

export function rankearVeiculos(perfil, veiculos, options = {}) {
  const pontuados = veiculos.filter((v) => !v.catalogo || matchEligibility(v, perfil, options).eligible).map((veiculo) => ({
    veiculo,
    score: calcularMatchScore(perfil, veiculo),
  }))

  // Deduplica por família, mantendo a melhor variante no topo
  const grupos = new Map()
  for (const item of pontuados) {
    const chave = familiaModelo(item.veiculo)
    const atual = grupos.get(chave)
    if (!atual || item.score.total > atual.melhor.score.total) {
      grupos.set(chave, {
        melhor: atual ? (item.score.total > atual.melhor.score.total ? item : atual.melhor) : item,
        variantes: atual ? [...atual.variantes, item] : [item],
      })
    } else {
      atual.variantes.push(item)
    }
  }

  const top = Array.from(grupos.values())
    .map(({ melhor, variantes }) => ({
      ...melhor,
      variantes: variantes
        .slice()
        .sort((a, b) => {
          const anoA = a.veiculo.ano || 0
          const anoB = b.veiculo.ano || 0
          if (anoB !== anoA) return anoB - anoA
          return b.score.total - a.score.total
        })
        .map((v) => ({ veiculo: v.veiculo, score: v.score })),
    }))
    .sort((a, b) => b.score.total - a.score.total)
    .slice(0, 3)

  // Justificativas dependem do top 3 — calcula DEPOIS de selecionar
  if (top.length > 0) {
    const medias = calcularMediasTop(top)
    top.forEach((item, idx) => {
      const dimEscolhida = escolherDimensaoDiferencial(item.score.dimensoes, medias, item.score.pesos)
      item.score.justificativa = gerarFrase(perfil, item.veiculo, dimEscolhida, item.score.dimensoes, idx)
      item.score.dimensaoDestaque = dimEscolhida

      // Propaga justificativa para as variantes (mesmo modelo, anos/versões diferentes)
      for (const variante of item.variantes) {
        if (variante.score === item.score) continue
        const dim = escolherDimensaoDiferencial(variante.score.dimensoes, medias, variante.score.pesos)
        variante.score.justificativa = gerarFrase(perfil, variante.veiculo, dim, variante.score.dimensoes, idx)
        variante.score.dimensaoDestaque = dim
      }
    })
  }

  return top
}

// ── Justificativa por diferencial vs. média do top 3 ──

function calcularMediasTop(top) {
  const medias = {}
  const contagens = {}
  for (const item of top) {
    for (const [dim, valor] of Object.entries(item.score.dimensoes)) {
      medias[dim] = (medias[dim] || 0) + valor
      contagens[dim] = (contagens[dim] || 0) + 1
    }
  }
  for (const dim of Object.keys(medias)) {
    medias[dim] = medias[dim] / contagens[dim]
  }
  return medias
}

function escolherDimensaoDiferencial(dimensoes, medias, pesos) {
  let melhor = null
  let melhorDiferencial = -Infinity

  for (const [dim, valor] of Object.entries(dimensoes)) {
    const peso = pesos?.[dim] || 0
    if (peso <= 0) continue
    const diferencial = valor - (medias[dim] ?? valor)
    if (diferencial > melhorDiferencial) {
      melhorDiferencial = diferencial
      melhor = dim
    }
  }

  // Sem diferencial positivo (todos os modelos iguais nessa dimensão): fallback
  // para a maior dimensão absoluta com peso > 0.
  if (melhorDiferencial <= 0) {
    let maior = -Infinity
    for (const [dim, valor] of Object.entries(dimensoes)) {
      const peso = pesos?.[dim] || 0
      if (peso <= 0) continue
      if (valor > maior) {
        maior = valor
        melhor = dim
      }
    }
  }

  return melhor || 'preco'
}

// ── Frases ──

const LABELS_DIMENSAO = {
  autonomia: 'Autonomia',
  preco: 'Preço',
  prioridade: 'Prioridade',
  passageiros: 'Espaço',
  usoPadrao: 'Uso diário',
  economiaReal: 'Custo mensal',
  focoViagem: 'Viagens',
}

function frasesAutonomia(perfil, veiculo) {
  const aut = veiculo.specs?.autonomia_km || 0
  const kmMes = perfil.km_mensal_medio || 0
  return [
    aut >= 500
      ? `Autonomia de ${aut} km cobre com folga seus ${kmMes ? `${kmMes} km/mês` : 'trajetos'}, inclusive viagens.`
      : aut >= 350
        ? `Autonomia de ${aut} km atende bem o perfil traçado, com margem para imprevistos.`
        : `Autonomia de ${aut} km dá conta do uso urbano sem dor de cabeça.`,
    `Bateria/tanque com fôlego para ${aut} km — entre as maiores opções dessa seleção.`,
    `Os ${aut} km de alcance ficam acima da média do top 3 para este perfil.`,
  ]
}

function frasesPreco(perfil, veiculo) {
  const preco = veiculo.specs?.preco_base
  const tipo = combustivelExibido(veiculo) === 'eletrico' ? 'elétrico' : 'híbrido'
  return [
    `Preço de ${formatarMoeda(preco)} alinhado à sua faixa, com bom custo-benefício ${tipo}.`,
    `Entre os modelos do top 3, é o que melhor se encaixa no seu orçamento.`,
    `Investimento ${formatarMoeda(preco)} entrega muito por valor — destaque na relação preço/proposta.`,
  ]
}

function frasesPrioridade(perfil, veiculo) {
  const specs = veiculo.specs || {}
  switch (perfil.prioridade) {
    case 'economia':
      return [
        `Eficiência energética entre as melhores da seleção — combina com a busca por economia.`,
        `Tecnologia ajustada ao consumo: rende mais com menos.`,
      ]
    case 'conforto':
      return [
        `Combinação de espaço interno e autonomia entrega o conforto que você busca.`,
        `Ergonomia e silêncio do ${combustivelExibido(veiculo) === 'eletrico' ? 'elétrico' : 'híbrido'} elevam o nível de conforto no dia a dia.`,
      ]
    case 'performance': {
      const pot = specs.potencia_combinada_cv ?? specs.potencia_eletrica_cv ?? null
      if (specs.tempo_0_100 && pot != null)
        return [`Performance de destaque: 0–100 km/h em ${specs.tempo_0_100}s com ${pot} cv.`]
      if (pot != null) return [`Motor de ${pot} cv entrega performance acima da média do top 3.`]
      if (specs.tempo_0_100) return [`0–100 km/h em ${specs.tempo_0_100}s — performance forte no comparativo.`]
      return [`Desempenho consistente para quem prioriza performance.`]
    }
    case 'sustentabilidade': {
      const cat = combustivelExibido(veiculo)
      if (cat === 'eletrico') return [`100% elétrico — zero emissões diretas, máxima sustentabilidade do top 3.`]
      if (veiculo.combustivel === 'hibrido')
        return [`Modo elétrico reduz emissões no uso urbano sem abrir mão da praticidade.`]
      return [`Tecnologia híbrida corta consumo e emissões frente a um motor convencional.`]
    }
    default:
      return [`Atende bem à prioridade definida no perfil.`]
  }
}

function frasesPassageiros(perfil, veiculo) {
  const pm = veiculo.specs?.porta_malas_l || 0
  const pass = perfil.passageiros_frequentes || 1
  return [
    pm >= 450
      ? `Porta-malas de ${pm} L acomoda família e bagagem com sobra.`
      : `Espaço interno bem dimensionado para ${pass} ocupante${pass > 1 ? 's' : ''}.`,
    `Capacidade de carga acima da média do top 3 — destaque para uso familiar.`,
  ]
}

function frasesUsoPadrao(perfil, veiculo) {
  const tipo = combustivelExibido(veiculo) === 'eletrico' ? 'elétrico' : 'híbrido'
  const cidade = (perfil.perfil_deslocamento || '').startsWith('cidade')
  return [
    cidade
      ? `Veículo ${tipo} com excelente eficiência para o uso urbano que você descreveu.`
      : `Boa eficiência em estrada com autonomia para as distâncias do seu perfil.`,
    cidade
      ? `Curva de eficiência cidade entre as melhores do top 3 — combina com o uso diário.`
      : `Equilíbrio entre consumo de estrada e autonomia funciona bem para longas distâncias.`,
  ]
}

function frasesEconomiaReal(perfil, veiculo) {
  const custoMensal = custoMensalEstimado(perfil, veiculo)
  const kmMes = perfil.km_mensal_medio || 0
  if (custoMensal != null && kmMes) {
    return [
      `Custo operacional estimado em ${formatarMoeda(custoMensal)}/mês para seus ${kmMes} km — entre os menores do top 3.`,
      `Rodar ${kmMes} km/mês fica em torno de ${formatarMoeda(custoMensal)}, ajudando a justificar o investimento.`,
    ]
  }
  return [
    `Custo por quilômetro entre os mais competitivos da seleção.`,
    `Operação econômica no longo prazo, em linha com seu volume de uso.`,
  ]
}

function frasesFocoViagem(perfil, veiculo) {
  const specs = veiculo.specs || {}
  switch (perfil.foco_viagem) {
    case 'performance': {
      const pot = specs.potencia_combinada_cv ?? specs.potencia_eletrica_cv ?? null
      if (pot && specs.tempo_0_100)
        return [`Para as viagens: ${pot} cv e 0–100 em ${specs.tempo_0_100}s — performance para ultrapassagens com segurança.`]
      if (pot) return [`Motor de ${pot} cv entrega a performance que você busca nas viagens longas.`]
      return [`Desempenho forte para sustentar ritmo em rodovia.`]
    }
    case 'conforto_economia':
      return [
        `Combinação de consumo de estrada e autonomia rende viagens longas com menos paradas e gasto.`,
        `Para o conforto/economia que você priorizou em viagens, o equilíbrio aqui se destaca.`,
      ]
    default:
      return [`Pacote equilibrado entre autonomia, eficiência e potência para viajar bem.`]
  }
}

const FRASES_POR_DIM = {
  autonomia: frasesAutonomia,
  preco: frasesPreco,
  prioridade: frasesPrioridade,
  passageiros: frasesPassageiros,
  usoPadrao: frasesUsoPadrao,
  economiaReal: frasesEconomiaReal,
  focoViagem: frasesFocoViagem,
}

function gerarFrase(perfil, veiculo, dim, _dimensoes, ranking = 0) {
  if (veiculo.catalogo) {
    const s = veiculo.specs
    if (dim === 'preco') return `Preço vigente neste contexto: ${formatarMoeda(s.preco_base)}.`
    if (dim === 'passageiros') return `${s.numero_lugares} lugares confirmados; porta-malas de ${s.porta_malas_l} L.`
    if (dim === 'economiaReal') return `Hipóteses de tarifa informadas: custo estimado de ${formatarMoeda(custoMensalEstimado(perfil, veiculo))}/mês.`
    return `Autonomia declarada de ${s.autonomia_km} km; ${s.numero_lugares} lugares confirmados.`
  }
  const fn = FRASES_POR_DIM[dim]
  if (!fn) return 'Bom encaixe geral com o perfil traçado.'
  const opcoes = fn(perfil, veiculo)
  if (!opcoes.length) return 'Bom encaixe geral com o perfil traçado.'
  // Rotaciona entre variações conforme posição no ranking para evitar repetição visual
  return opcoes[ranking % opcoes.length]
}

export { LABELS_DIMENSAO }
