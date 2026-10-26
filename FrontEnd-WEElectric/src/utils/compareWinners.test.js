import { describe, it, expect } from 'vitest'
import {
  CATEGORIAS,
  vencedorCategoria,
  todosVencedores,
  vencedorGeral,
  categoriasVencidas,
  insightComercial,
  custoMensalMaisBarato,
} from './compareWinners.js'
import { custoMensal } from './custos.js'

const categoria = (chave) => CATEGORIAS.find((c) => c.chave === chave)

// A vence autonomia, economia e porta-malas; B vence potência e aceleração.
const modeloA = {
  marca: 'BYD',
  modelo: 'Dolphin',
  combustivel: 'eletrico',
  specs: {
    autonomia_km: 430,
    consumo_cidade_eletrico: 8,
    consumo_estrada_eletrico: 7,
    potencia_eletrica_cv: 95,
    tempo_0_100: 10.9,
    porta_malas_l: 345,
  },
}
const modeloB = {
  marca: 'GWM',
  modelo: 'Ora 03',
  combustivel: 'eletrico',
  specs: {
    autonomia_km: 320,
    consumo_cidade_eletrico: 6,
    consumo_estrada_eletrico: 5,
    potencia_eletrica_cv: 171,
    tempo_0_100: 8.3,
    porta_malas_l: 228,
  },
}

describe('vencedorCategoria', () => {
  it('exige pelo menos 2 modelos', () => {
    expect(vencedorCategoria([modeloA], categoria('autonomia'))).toBeNull()
    expect(vencedorCategoria(null, categoria('autonomia'))).toBeNull()
  })

  it('maior é melhor para autonomia', () => {
    const r = vencedorCategoria([modeloB, modeloA], categoria('autonomia'))
    expect(r.vencedor).toBe(modeloA)
    expect(r.indiceVencedor).toBe(1)
    expect(r.diferenca).toBe(110)
  })

  it('menor é melhor para aceleração', () => {
    const r = vencedorCategoria([modeloA, modeloB], categoria('aceleracao'))
    expect(r.vencedor).toBe(modeloB)
    expect(r.diferenca).toBeCloseTo(2.6)
  })

  it('empate não tem vencedor', () => {
    const clone = { ...modeloB, specs: { ...modeloB.specs, autonomia_km: 430 } }
    expect(vencedorCategoria([modeloA, clone], categoria('autonomia'))).toBeNull()
  })

  it('ignora modelos sem dado e omite a categoria se sobrar só um', () => {
    const semDado = { ...modeloB, specs: { ...modeloB.specs, porta_malas_l: null } }
    expect(vencedorCategoria([modeloA, semDado], categoria('espaco'))).toBeNull()
  })
})

describe('vencedorGeral', () => {
  it('escolhe quem vence mais categorias', () => {
    const r = vencedorGeral([modeloA, modeloB])
    expect(r.modelo).toBe(modeloA)
    expect(r.vitorias).toBe(3)
    expect(r.totalCategorias).toBe(5)
    expect(todosVencedores([modeloA, modeloB])).toHaveLength(5)
  })

  it('desempata pela margem percentual acumulada', () => {
    // Cada um vence uma categoria; A vence por margem bem maior.
    const a = { specs: { autonomia_km: 600, porta_malas_l: 300 } }
    const b = { specs: { autonomia_km: 300, porta_malas_l: 310 } }
    const r = vencedorGeral([b, a])
    expect(r.vitorias).toBe(1)
    expect(r.modelo).toBe(a)
  })

  it('retorna null sem categorias decidíveis', () => {
    expect(vencedorGeral([{ specs: {} }, { specs: {} }])).toBeNull()
    expect(vencedorGeral([modeloA])).toBeNull()
  })

  it('lista as categorias vencidas por índice', () => {
    const chaves = categoriasVencidas(1, [modeloA, modeloB]).map((v) => v.categoria.chave)
    expect(chaves.sort()).toEqual(['aceleracao', 'potencia'])
  })
})

describe('insightComercial', () => {
  it('monta frase com economia anual e autonomia do vencedor', () => {
    const modelos = [modeloA, modeloB]
    const frase = insightComercial(vencedorGeral(modelos), modelos)
    expect(frase).toMatch(/^O BYD Dolphin economiza R\$\s?[\d.,]+\/ano em combustível e tem 110 km a mais de autonomia que o concorrente\.$/)
  })

  it('retorna null sem vencedor', () => {
    expect(insightComercial(null, [modeloA, modeloB])).toBeNull()
  })
})

describe('custoMensalMaisBarato', () => {
  it('pega a variante mais barata', () => {
    expect(custoMensalMaisBarato(modeloA)).toBeCloseTo(custoMensal(modeloA, 'residencial'))
  })

  it('retorna null sem consumo', () => {
    expect(custoMensalMaisBarato({ specs: {} })).toBeNull()
  })
})
