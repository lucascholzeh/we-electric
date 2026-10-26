import { describe, it, expect, vi } from 'vitest';

// O logger real carrega config.js, que exige variáveis de ambiente do pipeline.
vi.mock('./logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

const { resolveAlias } = await import('./merge.js');

describe('resolveAlias', () => {
  const entrada = { 2023: 'DOLPHIN GS', 2025: 'DOLPHIN GS 2025', nota: 'ignorar' };

  it('usa o alias do próprio ano quando existe', () => {
    expect(resolveAlias(entrada, 2025)).toEqual({ alias: 'DOLPHIN GS 2025', herdadoDe: null });
  });

  it('herda do ano anterior mais próximo', () => {
    expect(resolveAlias(entrada, 2024)).toEqual({ alias: 'DOLPHIN GS', herdadoDe: 2023 });
    expect(resolveAlias(entrada, 2027)).toEqual({ alias: 'DOLPHIN GS 2025', herdadoDe: 2025 });
  });

  it('nunca herda de ano posterior', () => {
    expect(resolveAlias(entrada, 2022)).toEqual({ alias: null, herdadoDe: null });
  });

  it('pula anos com alias vazio', () => {
    expect(resolveAlias({ 2022: 'A', 2023: '' }, 2024)).toEqual({ alias: 'A', herdadoDe: 2022 });
  });

  it('entrada vazia não encontra alias', () => {
    expect(resolveAlias({}, 2024)).toEqual({ alias: null, herdadoDe: null });
  });
});
