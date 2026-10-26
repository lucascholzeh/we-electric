import { describe, it, expect } from 'vitest'
import {
  PRECO_GASOLINA_LITRO,
  PRECO_ENERGIA_RESIDENCIAL,
  PRECO_ENERGIA_POSTO,
  KM_MENSAL_PADRAO,
  consumoCidade,
  consumoMisto,
  consumoEletricoMisto,
  custoPor100Km,
  custoMensal,
  custoEncherTanque,
  custoCarregarBateria,
  custoMaisBaratoPor100Km,
  ehHEV,
  combustivelExibido,
  combustivelLabel,
  formatarMoeda,
  formatarNumero,
  linhasConsumo,
} from './custos.js'

// Intl usa espaço não separável entre "R$" e o valor.
const semNbsp = (s) => s.replace(/\s/g, ' ')

const combustao = { combustivel: 'combustao', specs: { consumo_cidade: 10, consumo_estrada: 14, capacidade_tanque_l: 50 } }
const eletrico = { combustivel: 'eletrico', specs: { consumo_cidade_eletrico: 8, consumo_estrada_eletrico: 6, capacidade_bateria_kwh: 60 } }
const hibrido = {
  combustivel: 'hibrido',
  specs: { consumo_cidade: 20, consumo_estrada: 18, consumo_cidade_eletrico: 5, consumo_estrada_eletrico: 5 },
}

describe('consumo', () => {
  it('ignora valores nulos, vazios, não numéricos e não positivos', () => {
    for (const v of [null, undefined, '', 'abc', 0, -3]) {
      expect(consumoCidade({ combustivel: 'combustao', specs: { consumo_cidade: v } })).toBeNull()
    }
  })

  it('aceita número em string', () => {
    expect(consumoCidade({ combustivel: 'combustao', specs: { consumo_cidade: '12.5' } })).toBe(12.5)
  })

  it('não lê consumo a combustão de EV puro', () => {
    expect(consumoCidade({ combustivel: 'eletrico', specs: { consumo_cidade: 10 } })).toBeNull()
  })

  it('consumo misto é a média dos cenários disponíveis', () => {
    expect(consumoMisto(combustao)).toBe(12)
    expect(consumoMisto({ combustivel: 'combustao', specs: { consumo_estrada: 9 } })).toBe(9)
    expect(consumoMisto({ combustivel: 'combustao', specs: {} })).toBeNull()
    expect(consumoEletricoMisto(eletrico)).toBe(7)
  })

  it('tolera modelo ausente', () => {
    expect(consumoMisto(undefined)).toBeNull()
    expect(custoPor100Km(null, 'gasolina')).toBeNull()
  })
})

describe('custoPor100Km / custoMensal', () => {
  it('calcula gasolina pelo consumo misto', () => {
    expect(custoPor100Km(combustao, 'gasolina')).toBeCloseTo((100 / 12) * PRECO_GASOLINA_LITRO)
  })

  it('respeita o cenário cidade/estrada', () => {
    expect(custoPor100Km(combustao, 'gasolina', 'cidade')).toBeCloseTo(10 * PRECO_GASOLINA_LITRO)
    expect(custoPor100Km(eletrico, 'residencial', 'estrada')).toBeCloseTo((100 / 6) * PRECO_ENERGIA_RESIDENCIAL)
  })

  it('usa a tarifa correta por variante elétrica', () => {
    expect(custoPor100Km(eletrico, 'residencial')).toBeCloseTo((100 / 7) * PRECO_ENERGIA_RESIDENCIAL)
    expect(custoPor100Km(eletrico, 'posto')).toBeCloseTo((100 / 7) * PRECO_ENERGIA_POSTO)
  })

  it('retorna null para variante desconhecida ou sem consumo', () => {
    expect(custoPor100Km(combustao, 'diesel')).toBeNull()
    expect(custoPor100Km(eletrico, 'gasolina')).toBeNull()
  })

  it('custo mensal escala com a quilometragem', () => {
    const c100 = custoPor100Km(combustao, 'gasolina')
    expect(custoMensal(combustao, 'gasolina')).toBeCloseTo(c100 * (KM_MENSAL_PADRAO / 100))
    expect(custoMensal(combustao, 'gasolina', 200)).toBeCloseTo(c100 * 2)
    expect(custoMensal(eletrico, 'gasolina')).toBeNull()
  })
})

describe('custo de tanque e bateria', () => {
  it('enche o tanque ao preço da gasolina', () => {
    expect(custoEncherTanque(combustao)).toBeCloseTo(50 * PRECO_GASOLINA_LITRO)
    expect(custoEncherTanque(eletrico)).toBeNull()
  })

  it('carrega a bateria em casa por padrão e no posto quando pedido', () => {
    expect(custoCarregarBateria(eletrico)).toBeCloseTo(60 * PRECO_ENERGIA_RESIDENCIAL)
    expect(custoCarregarBateria(eletrico, 'posto')).toBeCloseTo(60 * PRECO_ENERGIA_POSTO)
    expect(custoCarregarBateria(combustao)).toBeNull()
  })

  it('escolhe a variante mais barata disponível', () => {
    expect(custoMaisBaratoPor100Km(hibrido).variante).toBe('residencial')
    expect(custoMaisBaratoPor100Km(combustao).variante).toBe('gasolina')
    expect(custoMaisBaratoPor100Km({ combustivel: 'combustao', specs: {} })).toBeNull()
  })
})

describe('classificação de combustível', () => {
  it('trata combustão com motor elétrico como HEV/híbrido', () => {
    const hev = { combustivel: 'combustao', specs: { potencia_eletrica_cv: 70 } }
    expect(ehHEV(hev)).toBe(true)
    expect(ehHEV({ combustivel: 'combustao', capacidade_bateria_kwh: 1.3 })).toBe(true)
    expect(combustivelExibido(hev)).toBe('hibrido')
    expect(combustivelLabel(hev)).toBe('Híbrido')
  })

  it('não marca EV puro nem combustão pura como HEV', () => {
    expect(ehHEV(eletrico)).toBe(false)
    expect(ehHEV(combustao)).toBe(false)
    expect(combustivelLabel(combustao)).toBe('Combustão')
  })

  it('usa travessão quando a categoria é desconhecida', () => {
    expect(combustivelExibido(null)).toBeNull()
    expect(combustivelLabel(null)).toBe('—')
  })
})

describe('formatação pt-BR', () => {
  it('formata moeda em BRL', () => {
    expect(semNbsp(formatarMoeda(1234.5))).toBe('R$ 1.234,50')
    expect(formatarMoeda(null)).toBe('—')
    expect(formatarMoeda(undefined)).toBe('—')
  })

  it('formata número com casas fixas', () => {
    expect(formatarNumero(1234.567)).toBe('1.234,57')
    expect(formatarNumero(7, 1)).toBe('7,0')
    expect(formatarNumero(null)).toBe('—')
  })
})

describe('linhasConsumo', () => {
  it('mostra 2 linhas elétricas para EV', () => {
    const linhas = linhasConsumo(eletrico)
    expect(linhas.map((l) => l.chave)).toEqual(['cidade_eletrico', 'estrada_eletrico'])
    expect(linhas.every((l) => l.fonte === 'eletrico')).toBe(true)
    expect(linhas[0].valor).toBe('8,0 km/kWh')
  })

  it('mostra 4 linhas para híbrido', () => {
    expect(linhasConsumo(hibrido).map((l) => l.chave)).toEqual([
      'cidade_combustao',
      'estrada_combustao',
      'cidade_eletrico',
      'estrada_eletrico',
    ])
  })

  it('mostra 2 linhas a combustão e travessão quando falta dado', () => {
    const linhas = linhasConsumo({ combustivel: 'combustao', specs: { consumo_cidade: 11 } })
    expect(linhas.map((l) => l.fonte)).toEqual(['combustao', 'combustao'])
    expect(linhas[0].valor).toBe('11,0 km/L')
    expect(linhas[1].valor).toBe('—')
    expect(linhas[1].bruto).toBeNull()
  })
})
