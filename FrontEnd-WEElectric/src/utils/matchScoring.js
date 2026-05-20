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
} from './custos.js'

// ── Mapeamentos ──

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

// ── Helpers ──

function clamp(val, min = 0, max = 100) {
  return Math.max(min, Math.min(max, val))
}

function lerp(val, min, max) {
  if (max === min) return 100
  return clamp(((val - min) / (max - min)) * 100)
}

function consumoMisto(specs) {
  const c = specs?.consumo_cidade
  const e = specs?.consumo_estrada
  if (c && e) return (c + e) / 2
  return c || e || null
}

// Consumo cidade/estrada relevante ao "uso" do veículo: para EVs vale o
// consumo elétrico (km/kWh); para combustão/híbrido vale o consumo a
// combustível (km/L).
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

// ── Dimensões de scoring ──

function scoreAutonomia(perfil, veiculo) {
  const kmDiario = KM_DIARIO_POR_DESLOCAMENTO[perfil.perfil_deslocamento] || 50
  const necessidade = kmDiario * 1.3 // fator de segurança
  const autonomia = autonomiaEfetiva(veiculo)

  // Score base: 100 se autonomia >= 2× necessidade, linear até 0
  let score = lerp(autonomia, necessidade * 0.5, necessidade * 2)

  // Penalidade para viagens longas se autonomia insuficiente
  const minViagem = AUTONOMIA_MIN_VIAGEM_LONGA[perfil.frequencia_viagens_longas] || 0
  if (minViagem > 0 && autonomia < minViagem) {
    const penalidade = lerp(autonomia, minViagem * 0.6, minViagem)
    score = score * (penalidade / 100)
  }

  // Híbridos (PHEV e HEV) têm bônus de autonomia total (combustível + elétrico)
  if (combustivelExibido(veiculo) === 'hibrido' && autonomia >= 800) {
    score = Math.min(100, score + 10)
  }

  return clamp(score)
}

function scorePreco(perfil, veiculo) {
  const faixa = FAIXA_INVESTIMENTO[perfil.faixa_investimento]
  const preco = veiculo.specs?.preco_base

  if (!faixa || !preco) return 80 // neutro se não definido

  const [min, max] = faixa

  // Dentro da faixa = 100
  if (preco >= min && preco <= max) return 100

  // Abaixo da faixa (pode indicar que é inferior ao esperado)
  if (preco < min) {
    const diff = (min - preco) / min
    return clamp(100 - diff * 40)
  }

  // Acima da faixa — penalidade mais forte
  if (max === Infinity) return 100 // sem teto
  const excesso = (preco - max) / max
  return clamp(100 - excesso * 300)
}

function scorePrioridade(perfil, veiculo) {
  const specs = veiculo.specs
  if (!specs) return 50

  switch (perfil.prioridade) {
    case 'economia': {
      // Menor custo por 100km = melhor
      const custoRes = custoPor100Km(veiculo, 'residencial')
      const custoGas = custoPor100Km(veiculo, 'gasolina')
      const melhorCusto = Math.min(
        custoRes ?? Infinity,
        custoGas ?? Infinity,
      )
      if (!Number.isFinite(melhorCusto)) return 50
      // R$5/100km = 100, R$20/100km = 0
      return clamp(lerp(20 - melhorCusto, 0, 15))
    }

    case 'conforto': {
      // Porta-malas + autonomia indicam conforto
      const portaMalas = specs.porta_malas_l || 0
      const autonomia = specs.autonomia_km || 0
      const scorePM = lerp(portaMalas, 200, 550)
      const scoreAut = lerp(autonomia, 200, 600)
      return clamp(scorePM * 0.5 + scoreAut * 0.5)
    }

    case 'performance': {
      // Potência combinada tem prioridade; se nula, usa elétrica; se nula, pula score de potência
      const potencia =
        specs.potencia_combinada_cv ??
        specs.potencia_eletrica_cv ??
        null
      const tempo = specs.tempo_0_100 || 15
      const scorePot = potencia != null ? lerp(potencia, 60, 400) : 50
      // Tempo menor = melhor → inverter escala
      const scoreTempo = lerp(15 - tempo, 0, 10)
      return clamp(scorePot * 0.5 + scoreTempo * 0.5)
    }

    case 'sustentabilidade': {
      // Elétrico puro = máximo, híbrido (PHEV) = parcial, HEV = média entre híbrido e combustão.
      if (veiculo.combustivel === 'eletrico') return 100
      if (veiculo.combustivel === 'hibrido') {
        // Quanto maior a eficiência elétrica (cidade), mais sustentável
        const eletrico = specs.consumo_cidade_eletrico || 0
        return clamp(55 + lerp(eletrico, 3, 6) * 0.15)
      }
      // HEV: combustão no banco mas tem motor elétrico → média entre híbrido (55) e combustão (20).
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

  // Necessidade de espaço baseada em passageiros
  let portaMalasIdeal
  if (passageiros >= 6) {
    portaMalasIdeal = 500
  } else if (passageiros >= 4) {
    portaMalasIdeal = 400
  } else if (passageiros >= 3 || usoFamilia) {
    portaMalasIdeal = 350
  } else {
    portaMalasIdeal = 200
  }

  let score = lerp(portaMalas, portaMalasIdeal * 0.5, portaMalasIdeal * 1.2)

  // Bônus extra para uso família com porta-malas grande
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

  if (ehCidade) {
    // Favorecer consumo cidade (maior km/kWh = melhor)
    let score = lerp(consumoC, 4, 10)
    // EVs puros têm vantagem na cidade (freio regenerativo)
    if (veiculo.combustivel === 'eletrico') {
      score = Math.min(100, score + 8)
    }
    return clamp(score)
  } else {
    // Perfil estrada — favorecer consumo estrada + autonomia
    const scoreConsumo = lerp(consumoE, 4, 10)
    const scoreAut = lerp(autonomiaEfetiva(veiculo), 300, 800)
    // Híbridos (PHEV e HEV) têm vantagem na estrada
    let score = scoreConsumo * 0.6 + scoreAut * 0.4
    if (combustivelExibido(veiculo) === 'hibrido') {
      score = Math.min(100, score + 8)
    }
    return clamp(score)
  }
}

// ── Score total ──

const PESOS = {
  autonomia: 0.25,
  preco: 0.25,
  prioridade: 0.20,
  passageiros: 0.15,
  usoPadrao: 0.15,
}

export function calcularMatchScore(perfil, veiculo) {
  const dimensoes = {
    autonomia: scoreAutonomia(perfil, veiculo),
    preco: scorePreco(perfil, veiculo),
    prioridade: scorePrioridade(perfil, veiculo),
    passageiros: scorePassageiros(perfil, veiculo),
    usoPadrao: scoreUsoPadrao(perfil, veiculo),
  }

  const total = Math.round(
    dimensoes.autonomia * PESOS.autonomia +
    dimensoes.preco * PESOS.preco +
    dimensoes.prioridade * PESOS.prioridade +
    dimensoes.passageiros * PESOS.passageiros +
    dimensoes.usoPadrao * PESOS.usoPadrao,
  )

  const justificativa = gerarJustificativa(perfil, veiculo, dimensoes)

  return { total: clamp(total), dimensoes, justificativa }
}

// Chave de "família" do modelo: marca + primeira palavra do modelo
// (ex: BYD Dolphin, BYD Dolphin Diamond e BYD Dolphin EV → "byd|dolphin").
// Permite deduplicar o ranking para que o mesmo modelo (em variantes/anos
// diferentes) não apareça mais de uma vez.
export function familiaModelo(veiculo) {
  const marca = (veiculo?.marca || '').trim().toLowerCase()
  const modelo = (veiculo?.modelo || '').trim().toLowerCase()
  const base = modelo.split(/\s+/)[0] || modelo
  return `${marca}|${base}`
}

export function rankearVeiculos(perfil, veiculos) {
  const pontuados = veiculos.map((veiculo) => ({
    veiculo,
    score: calcularMatchScore(perfil, veiculo),
  }))

  // Agrupa por família e mantém apenas a melhor variante por família no topo,
  // mas expõe todas as variantes (ordenadas por ano desc, depois score) para
  // permitir troca no card.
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

  return Array.from(grupos.values())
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
}

// ── Justificativas ──

const LABELS_DIMENSAO = {
  autonomia: 'Autonomia',
  preco: 'Preço',
  prioridade: 'Prioridade',
  passageiros: 'Espaço',
  usoPadrao: 'Uso diário',
}

function gerarJustificativa(perfil, veiculo, dimensoes) {
  // Encontrar a dimensão com maior score
  const melhor = Object.entries(dimensoes).sort((a, b) => b[1] - a[1])[0]
  const [dim] = melhor
  const specs = veiculo.specs
  const tipo = combustivelExibido(veiculo) === 'eletrico' ? 'elétrico' : 'híbrido'

  const frases = {
    autonomia: specs.autonomia_km >= 500
      ? `Autonomia de ${specs.autonomia_km}km ideal para seus trajetos mais longos.`
      : specs.autonomia_km >= 350
        ? `Autonomia de ${specs.autonomia_km}km atende bem ao seu perfil de deslocamento.`
        : `Autonomia de ${specs.autonomia_km}km suficiente para seu uso urbano diário.`,

    preco: `Preço alinhado com sua faixa de investimento, com ótimo custo-benefício ${tipo}.`,

    prioridade: {
      economia: `Excelente economia operacional — um dos menores custos por km da categoria.`,
      conforto: `Combinação de espaço interno e autonomia proporcionam conforto no dia a dia.`,
      performance: (() => {
        const pot = specs.potencia_combinada_cv ?? specs.potencia_eletrica_cv ?? null
        if (specs.tempo_0_100 && pot != null)
          return `Performance de destaque: 0-100 km/h em ${specs.tempo_0_100}s com ${pot}cv.`
        if (pot != null)
          return `Motor de ${pot}cv entrega performance acima da média.`
        if (specs.tempo_0_100)
          return `Performance de destaque: 0-100 km/h em ${specs.tempo_0_100}s.`
        return `Veículo com bom desempenho para seu perfil.`
      })(),
      sustentabilidade: (() => {
        const cat = combustivelExibido(veiculo)
        if (cat === 'eletrico') return `100% elétrico — zero emissões diretas, máxima sustentabilidade.`
        if (veiculo.combustivel === 'hibrido') return `Modo elétrico reduz significativamente as emissões no uso urbano.`
        return `Tecnologia híbrida reduz o consumo e as emissões em relação a um motor tradicional.`
      })(),
    },

    passageiros: specs.porta_malas_l >= 450
      ? `Porta-malas de ${specs.porta_malas_l}L ideal para a família.`
      : `Espaço interno adequado para ${perfil.passageiros_frequentes} ocupantes.`,

    usoPadrao: perfil.perfil_deslocamento?.startsWith('cidade')
      ? `Veículo ${tipo} com excelente eficiência para uso urbano.`
      : `Boa eficiência em estrada com autonomia para viagens longas.`,
  }

  let frase = frases[dim]
  if (dim === 'prioridade' && typeof frase === 'object') {
    frase = frase[perfil.prioridade] || frase.economia
  }

  return frase
}
