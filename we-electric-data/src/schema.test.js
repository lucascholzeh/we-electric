import { describe, expect, it } from 'vitest';
import { EVRecord } from './schema.js';

const minimalRecord = {
  marca: 'Marca de teste', modelo: 'Modelo de teste', ano: 2026, combustivel: 'eletrico',
};
const nullableFields = [
  'autonomia_km', 'potencia_eletrica_cv', 'potencia_combustao_cv', 'potencia_combinada_cv',
  'capacidade_bateria_kwh', 'capacidade_tanque_l', 'tempo_0_100', 'velocidade_maxima_kmh',
  'numero_lugares', 'porta_malas_l', 'preco_base', 'imagem_url', 'descricao',
  'consumo_cidade', 'consumo_estrada', 'consumo_cidade_eletrico', 'consumo_estrada_eletrico',
  'classificacao_inmetro', 'version_url',
];

describe('compatibilidade do registro legado com Zod', () => {
  it('aplica defaults sem preencher medições ausentes e descarta campos desconhecidos', () => {
    expect(EVRecord.parse({ ...minimalRecord, campo_desconhecido: 'ignorado' })).toEqual({
      ...minimalRecord, fonte_dados: 'fichacompleta', confiabilidade: 85,
    });
  });

  it('preserva null explícito em todos os campos opcionais anuláveis', () => {
    const missing = Object.fromEntries(nullableFields.map((field) => [field, null]));
    expect(EVRecord.parse({ ...minimalRecord, ...missing })).toEqual({
      ...minimalRecord, ...missing, fonte_dados: 'fichacompleta', confiabilidade: 85,
    });
  });

  it('preserva valores explícitos nos campos com default', () => {
    expect(EVRecord.parse({ ...minimalRecord, fonte_dados: 'inmetro', confiabilidade: 0 }))
      .toMatchObject({ fonte_dados: 'inmetro', confiabilidade: 0 });
  });

  it.each([
    ['marca', ''], ['modelo', ''], ['marca', null], ['ano', '2026'],
    ['ano', 2014], ['ano', 2031], ['ano', 2026.5], ['combustivel', 'diesel'],
    ['autonomia_km', 0], ['potencia_eletrica_cv', -1], ['potencia_combustao_cv', 1.5],
    ['potencia_combinada_cv', '200'], ['capacidade_bateria_kwh', -0.1],
    ['capacidade_tanque_l', 0], ['tempo_0_100', Number.NaN], ['velocidade_maxima_kmh', Infinity],
    ['numero_lugares', 1], ['numero_lugares', 10], ['porta_malas_l', -1], ['preco_base', 0],
    ['consumo_cidade', -1], ['consumo_estrada', 0], ['consumo_cidade_eletrico', '15'],
    ['consumo_estrada_eletrico', -1], ['classificacao_inmetro', 'ABCDEFGHIJK'],
    ['fonte_dados', null], ['confiabilidade', null], ['confiabilidade', -1],
    ['confiabilidade', 101], ['confiabilidade', 85.5],
  ])('recusa %s inválido (%s), com localizador de campo', (field, value) => {
    const result = EVRecord.safeParse({ ...minimalRecord, [field]: value });
    expect(result.success).toBe(false);
    expect(result.error.issues.map((issue) => issue.path)).toContainEqual([field]);
  });

  it.each(['imagem_url', 'version_url'])('valida URL em %s', (field) => {
    const url = 'https://example.test/veiculos/modelo?ano=2026';
    expect(EVRecord.parse({ ...minimalRecord, [field]: url })[field]).toBe(url);
    for (const invalid of ['', '/veiculos/modelo', 'sem URL']) {
      expect(EVRecord.safeParse({ ...minimalRecord, [field]: invalid }).success).toBe(false);
    }
  });

  it.each([null, undefined, {}, []])('recusa registro incompleto (%s)', (input) => {
    expect(EVRecord.safeParse(input).success).toBe(false);
  });

  it('mantém limites e enums do contrato legado sem antecipar normalização da etapa 4', () => {
    for (const combustivel of ['eletrico', 'hibrido', 'combustao']) {
      expect(EVRecord.parse({ ...minimalRecord, ano: 2015, combustivel, numero_lugares: 2 }))
        .toMatchObject({ ano: 2015, combustivel, numero_lugares: 2 });
    }
    expect(EVRecord.parse({ ...minimalRecord, ano: 2030, numero_lugares: 9, confiabilidade: 100 }))
      .toMatchObject({ ano: 2030, numero_lugares: 9, confiabilidade: 100 });
  });
});
