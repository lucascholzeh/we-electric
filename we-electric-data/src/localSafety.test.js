import { describe, expect, it } from 'vitest';
import { assertLocalUrl, LOCAL_DATABASE_URL, LOCAL_SUPABASE_URL } from './localSafety.js';

describe('destinos locais literais', () => {
  it.each([
    LOCAL_DATABASE_URL,
    'postgres://postgres:postgres@[::1]:15422/postgres',
  ])('aceita PostgreSQL local: %s', (url) => {
    expect(assertLocalUrl(url, 'DATABASE_URL')).toBe(url);
  });

  it.each([
    LOCAL_SUPABASE_URL,
    'http://[::1]:15421/',
    'https://127.0.0.1:15421',
  ])('aceita Storage local: %s', (url) => {
    expect(assertLocalUrl(url, 'SUPABASE_URL')).toBe(url);
  });

  it.each([
    'postgresql://postgres:postgres@db.example.test:5432/postgres',
    'postgresql://postgres:postgres@localhost:15422/postgres',
    'postgresql://postgres:postgres@127.1:15422/postgres',
    'postgresql://postgres:postgres@127.0.0.1.example.test:15422/postgres',
    'postgresql://postgres:postgres@127.0.0.1:15422/postgres?host=remote.example.test',
    'postgresql://postgres:postgres@127.0.0.1:15422/postgres?hostaddr=192.0.2.1',
    'postgresql://postgres:postgres@127.0.0.1:15422/postgres?',
    'postgresql://postgres:postgres@127.0.0.1:15422/postgres#',
    'postgresql://postgres:postgres@127.0.0.1:65536/postgres',
    'postgresql://postgres:postgres@127.0.0.1:15422',
    'postgresql://postgres:postgres@127.0.0.1:15422/postgres\\extra',
    ` ${LOCAL_DATABASE_URL}`,
    '',
  ])('rejeita URL PostgreSQL ambígua/remota sem expô-la', (url) => {
    expect(() => assertLocalUrl(url, 'DATABASE_URL')).toThrow(/DATABASE_URL/);
    try { assertLocalUrl(url, 'DATABASE_URL'); } catch (error) {
      if (url) expect(error.message).not.toContain(url);
    }
  });

  it.each([
    'https://project.example.test',
    'http://localhost:15421',
    'http://127.1:15421',
    'http://2130706433:15421',
    'http://0x7f000001:15421',
    'http://%31%32%37.0.0.1:15421',
    'http://127.0.0.1:15421@remote.example.test',
    'http://user:password@127.0.0.1:15421',
    'http://127.0.0.1:15421/storage/v1',
    'http://127.0.0.1:15421?host=remote.example.test',
    'http://127.0.0.1:15421#',
    'file://127.0.0.1/',
  ])('rejeita Storage remoto, normalizado ou com overrides', (url) => {
    expect(() => assertLocalUrl(url, 'SUPABASE_URL')).toThrow(/SUPABASE_URL/);
  });
});
