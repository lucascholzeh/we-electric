import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { LOCAL_DATABASE_URL, LOCAL_SUPABASE_URL } from './localSafety.js';

const mocks = vi.hoisted(() => ({
  dotenv: vi.fn(() => ({ parsed: {} })),
  Pool: vi.fn(function Pool() {}),
  createClient: vi.fn(),
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

// Todos os testes impedem leitura dos .env reais e construção de clientes reais.
vi.mock('dotenv', () => ({ default: { config: mocks.dotenv } }));
vi.mock('pg', () => ({ default: { Pool: mocks.Pool } }));
vi.mock('@supabase/supabase-js', () => ({ createClient: mocks.createClient }));
vi.mock('pino', () => ({ default: vi.fn(() => mocks.logger) }));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  for (const field of ['DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY',
    'FIRECRAWL_API_KEY', 'BRAND_URL', 'MODEL_FILTER', 'VERSION_URLS', 'YEAR_FILTER', 'ONLY_ELECTRIFIED']) {
    vi.stubEnv(field, undefined);
  }
  vi.stubEnv('WE_ENV', 'local');
  vi.stubEnv('LOG_LEVEL', 'info');
});

afterEach(() => vi.unstubAllEnvs());

describe('configuração por operação', () => {
  it('recusa modo inválido antes de carregar dotenv ou clientes', async () => {
    vi.stubEnv('WE_ENV', 'LOCAL');
    await expect(import('./config.js')).rejects.toThrow('WE_ENV inválido');
    expect(mocks.dotenv).not.toHaveBeenCalled();
    expect(mocks.Pool).not.toHaveBeenCalled();
  });
  it('carrega exclusivamente o arquivo local ancorado no app sem sobrescrever o ambiente', async () => {
    const { config } = await import('./config.js');
    expect(mocks.dotenv).toHaveBeenCalledExactlyOnceWith({
      path: fileURLToPath(new URL('../.env.catalogo.local', import.meta.url)), override: false,
    });
    expect(config.DATABASE_URL).toBe(LOCAL_DATABASE_URL);
    expect(config.SUPABASE_URL).toBe(LOCAL_SUPABASE_URL);
  });

  it('preserva carregamento dotenv não local, sem exigir credenciais para importar', async () => {
    vi.stubEnv('WE_ENV', undefined);
    const { config, databaseOptions, storageOptions, firecrawlOptions } = await import('./config.js');
    expect(mocks.dotenv).toHaveBeenCalledExactlyOnceWith();
    expect(config.DATABASE_URL).toBeUndefined();
    expect(() => databaseOptions()).toThrow('DATABASE_URL ausente');
    expect(() => storageOptions()).toThrow('SUPABASE_URL ausente');
    expect(() => firecrawlOptions()).toThrow('FIRECRAWL_API_KEY ausente');
  });

  it('parsers, logger e conector são importáveis sem credenciais ou clientes', async () => {
    vi.stubEnv('WE_ENV', undefined);
    await import('./logger.js');
    await import('./fichacompleta/versionParser.js');
    await import('./inmetro/xlsxLoader.js');
    expect(mocks.Pool).not.toHaveBeenCalled();
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  it('recusa banco remoto herdado antes do construtor Pool', async () => {
    vi.stubEnv('DATABASE_URL', 'postgresql://user:password@db.example.test:5432/postgres');
    await expect(import('./db/pool.js')).rejects.toThrow(/DATABASE_URL.*loopback/);
    expect(mocks.Pool).not.toHaveBeenCalled();
  });

  it('não substitui URL herdada inválida por default local', async () => {
    vi.stubEnv('DATABASE_URL', '');
    await expect(import('./db/pool.js')).rejects.toThrow('DATABASE_URL ausente');
    expect(mocks.Pool).not.toHaveBeenCalled();
  });

  it('usa o default local validado no Pool', async () => {
    await import('./db/pool.js');
    expect(mocks.Pool).toHaveBeenCalledExactlyOnceWith({ connectionString: LOCAL_DATABASE_URL });
  });

  it('não exige Firecrawl para operações de banco', async () => {
    const { parseConfig, databaseOptions } = await import('./config.js');
    const legacy = parseConfig({ DATABASE_URL: 'postgresql://localhost/test' });
    expect(databaseOptions(legacy)).toEqual({ connectionString: 'postgresql://localhost/test' });
  });

  it('recusa Storage remoto herdado antes de createClient no script legado', async () => {
    vi.stubEnv('SUPABASE_URL', 'https://project.example.test');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test');
    await expect(import('./scripts/check_db.mjs')).rejects.toThrow(/SUPABASE_URL.*loopback/);
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  it('exige credencial de Storage somente nessa operação', async () => {
    const { storageOptions, config } = await import('./config.js');
    expect(config.SUPABASE_SERVICE_ROLE_KEY).toBeUndefined();
    expect(() => storageOptions()).toThrow('SUPABASE_SERVICE_ROLE_KEY ausente');
    expect(storageOptions({ ...config, SUPABASE_SERVICE_ROLE_KEY: 'test' }))
      .toEqual({ url: LOCAL_SUPABASE_URL, key: 'test' });
  });

  it.each([undefined, 'test'])('suspende Firecrawl local inclusive com chave', async (key) => {
    vi.stubEnv('FIRECRAWL_API_KEY', key);
    const { scrape } = await import('./firecrawl/client.js');
    await expect(scrape('https://example.test')).rejects.toMatchObject({ code: 'FIRECRAWL_AUTHORIZATION_REQUIRED' });
    expect(mocks.dotenv).not.toHaveBeenCalled();
  });

  it('bloqueia scraping legado também fora do modo local sem carregar credenciais', async () => {
    vi.stubEnv('WE_ENV', undefined);
    const { scrape } = await import('./firecrawl/client.js');
    await expect(scrape('https://example.test')).rejects.toMatchObject({ code: 'FIRECRAWL_AUTHORIZATION_REQUIRED' });
    expect(mocks.dotenv).not.toHaveBeenCalled();
  });

  it('erros de configuração não incluem valores fornecidos', async () => {
    const { parseConfig } = await import('./config.js');
    expect(() => parseConfig({ LOG_LEVEL: 'valor-privado' })).toThrow('Configuração inválida: LOG_LEVEL');
  });

  it('preserva defaults e transformações opcionais sem credenciais', async () => {
    const { parseConfig } = await import('./config.js');
    expect(parseConfig({})).toEqual({
      BRAND_URL: '', LOG_LEVEL: 'info', MODEL_FILTER: [], VERSION_URLS: [],
      YEAR_FILTER: [], ONLY_ELECTRIFIED: false,
    });
    expect(parseConfig({
      LOG_LEVEL: 'WARN', MODEL_FILTER: ' Dolphin, , SEAL ',
      VERSION_URLS: ' https://example.test/a, , https://example.test/b ',
      YEAR_FILTER: '2020, inválido, 2026', ONLY_ELECTRIFIED: ' SIM ',
      BRAND_URL: 'https://example.test/carros/',
    })).toMatchObject({
      LOG_LEVEL: 'warn', MODEL_FILTER: ['dolphin', 'seal'],
      VERSION_URLS: ['https://example.test/a', 'https://example.test/b'],
      YEAR_FILTER: [2020, 2026], ONLY_ELECTRIFIED: true, BRAND_URL: 'https://example.test/carros/',
    });
    expect(parseConfig({ BRAND_URL: '', ONLY_ELECTRIFIED: 'não' }).ONLY_ELECTRIFIED).toBe(false);
  });

  it.each([
    ['WE_ENV', 'LOCAL'], ['LOG_LEVEL', 'trace'], ['LOG_LEVEL', null],
    ['BRAND_URL', 'sem URL'], ['BRAND_URL', '/carros/'], ['BRAND_URL', null],
    ['MODEL_FILTER', null], ['VERSION_URLS', null], ['YEAR_FILTER', null],
    ['ONLY_ELECTRIFIED', null], ['DATABASE_URL', null], ['SUPABASE_URL', null],
    ['FIRECRAWL_API_KEY', null], ['SUPABASE_SERVICE_ROLE_KEY', null],
  ])('recusa %s inválido sem revelar o valor (%s)', async (field, value) => {
    const { parseConfig } = await import('./config.js');
    expect(() => parseConfig({ [field]: value })).toThrow(`Configuração inválida: ${field}`);
  });

  it('recusa URLs malformadas por operação fora do modo local', async () => {
    const { parseConfig, databaseOptions, storageOptions } = await import('./config.js');
    const invalid = parseConfig({
      WE_ENV: 'test', DATABASE_URL: 'valor-privado', SUPABASE_URL: '/storage',
      SUPABASE_SERVICE_ROLE_KEY: 'test',
    });
    expect(() => databaseOptions(invalid)).toThrow('DATABASE_URL inválida');
    expect(() => storageOptions(invalid)).toThrow('SUPABASE_URL inválida');
  });
});
