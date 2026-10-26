import { describe, it, expect } from 'vitest';
import { parseFloatPtBr, parseIntPtBr } from './parsers.js';

describe('parseFloatPtBr', () => {
  it.each([
    ['1.150,5', 1150.5],
    ['12,3 km/l', 12.3],
    ['-5,5', -5.5],
    ['1.150', 1150],
    ['108.8', 108.8],
    ['Potência: 204 cv', 204],
    [42, 42],
  ])('%j → %d', (entrada, esperado) => {
    expect(parseFloatPtBr(entrada)).toBe(esperado);
  });

  it.each([null, undefined, '', 'sem número', '—'])('%j → null', (entrada) => {
    expect(parseFloatPtBr(entrada)).toBeNull();
  });
});

describe('parseIntPtBr', () => {
  it('trunca a parte decimal', () => {
    expect(parseIntPtBr('1.150,9')).toBe(1150);
    expect(parseIntPtBr('-2,7')).toBe(-2);
  });

  it('propaga null', () => {
    expect(parseIntPtBr(null)).toBeNull();
    expect(parseIntPtBr('n/d')).toBeNull();
  });
});
