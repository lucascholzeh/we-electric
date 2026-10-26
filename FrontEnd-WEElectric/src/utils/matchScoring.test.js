import { describe, it, expect } from 'vitest'
import { calcularMatchScore, familiaModelo, rankearVeiculos, LABELS_DIMENSAO } from './matchScoring.js'

const perfilBase = {
  km_mensal_medio: 1200,
  perfil_deslocamento: 'cidade_longa',
  frequencia_viagens_longas: 'nunca',
  faixa_investimento: '150k_250k',
  passageiros_frequentes: 2,
  prioridade: 'conforto',
  uso_principal: 'trabalho',
  foco_viagem: null,
}

const ev = (marca, modelo, specs = {}, extra = {}) => ({
  marca,
  modelo,
  combustivel: 'eletrico',
  specs: {
    autonomia_km: 400,
    preco_base: 180000,
    consumo_cidade_eletrico: 7,
    consumo_estrada_eletrico: 6,
    porta_malas_l: 350,
    potencia_eletrica_cv: 150,
    tempo_0_100: 9,
    ...specs,
  },
  ...extra,
})

describe('calcularMatchScore', () => {
  it('pesos somam 1 em todas as combinações de perfil', () => {
    for (const uso_principal of ['trabalho', 'lazer', 'familia', 'misto']) {
      for (const frequencia_viagens_longas of ['nunca', 'ate_3_mes', 'ate_10_mes', 'mais_10_mes']) {
        for (const prioridade of ['economia', 'conforto', 'performance', 'sustentabilidade']) {
          const { pesos } = calcularMatchScore({ ...perfilBase, uso_principal, frequencia_viagens_longas, prioridade }, ev('A', 'X'))
          const soma = Object.values(pesos).reduce((a, b) => a + b, 0)
          expect(soma).toBeCloseTo(1, 6)
          expect(Object.values(pesos).every((p) => p >= 0)).toBe(true)
        }
      }
    }
  })

  it('total é inteiro entre 0 e 100 e todas as dimensões ficam em 0..100', () => {
    const { total, dimensoes } = calcularMatchScore(perfilBase, ev('A', 'X'))
    expect(Number.isInteger(total)).toBe(true)
    expect(total).toBeGreaterThanOrEqual(0)
    expect(total).toBeLessThanOrEqual(100)
    for (const v of Object.values(dimensoes)) {
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThanOrEqual(100)
    }
  })

  it('só inclui foco de viagem para quem viaja com frequência', () => {
    expect(calcularMatchScore(perfilBase, ev('A', 'X')).dimensoes.focoViagem).toBeUndefined()
    const viajante = { ...perfilBase, frequencia_viagens_longas: 'mais_10_mes', foco_viagem: 'performance' }
    expect(calcularMatchScore(viajante, ev('A', 'X')).dimensoes.focoViagem).toBeTypeOf('number')
  })

  it('preço dentro da faixa vale 100; faixa indefinida é neutra (80)', () => {
    expect(calcularMatchScore(perfilBase, ev('A', 'X')).dimensoes.preco).toBe(100)
    const semFaixa = { ...perfilBase, faixa_investimento: 'nao_definido' }
    expect(calcularMatchScore(semFaixa, ev('A', 'X')).dimensoes.preco).toBe(80)
  })

  it('preço acima da faixa é penalizado', () => {
    const caro = ev('A', 'X', { preco_base: 300000 })
    expect(calcularMatchScore(perfilBase, caro).dimensoes.preco).toBeLessThan(100)
  })

  it('não quebra com veículo sem specs', () => {
    const { total } = calcularMatchScore(perfilBase, { marca: 'A', modelo: 'X', combustivel: 'eletrico' })
    expect(Number.isFinite(total)).toBe(true)
  })
})

describe('familiaModelo', () => {
  it('agrupa por marca + primeira palavra do modelo', () => {
    expect(familiaModelo({ marca: 'BYD', modelo: 'Dolphin Mini' })).toBe('byd|dolphin')
    expect(familiaModelo({ marca: ' byd ', modelo: 'DOLPHIN' })).toBe('byd|dolphin')
    expect(familiaModelo(null)).toBe('|')
  })
})

describe('rankearVeiculos', () => {
  it('retorna no máximo 3, ordenado por score', () => {
    const veiculos = [
      ev('BYD', 'Dolphin', { autonomia_km: 300 }),
      ev('BYD', 'Seal', { autonomia_km: 500 }),
      ev('GWM', 'Ora', { autonomia_km: 350 }),
      ev('Volvo', 'EX30', { autonomia_km: 450 }),
    ]
    const top = rankearVeiculos(perfilBase, veiculos)
    expect(top).toHaveLength(3)
    const totais = top.map((t) => t.score.total)
    expect([...totais].sort((a, b) => b - a)).toEqual(totais)
  })

  it('deduplica variantes da mesma família mantendo a melhor', () => {
    const fraca = ev('BYD', 'Dolphin', { autonomia_km: 200 }, { ano: 2025 })
    const forte = ev('BYD', 'Dolphin Plus', { autonomia_km: 600 }, { ano: 2024 })
    const top = rankearVeiculos(perfilBase, [fraca, forte])
    expect(top).toHaveLength(1)
    expect(top[0].veiculo).toBe(forte)
    // Variantes ordenadas por ano decrescente
    expect(top[0].variantes.map((v) => v.veiculo.ano)).toEqual([2025, 2024])
  })

  it('gera justificativa e dimensão de destaque válidas para cada item', () => {
    const top = rankearVeiculos(perfilBase, [ev('BYD', 'Seal'), ev('GWM', 'Ora', { porta_malas_l: 500 })])
    for (const item of top) {
      expect(item.score.justificativa).toBeTypeOf('string')
      expect(item.score.justificativa.length).toBeGreaterThan(0)
      expect(Object.keys(LABELS_DIMENSAO)).toContain(item.score.dimensaoDestaque)
    }
  })

  it('lista vazia retorna vazio', () => {
    expect(rankearVeiculos(perfilBase, [])).toEqual([])
  })
})
