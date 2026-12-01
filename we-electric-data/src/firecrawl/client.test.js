import { expect, it, vi } from 'vitest';

vi.mock('../config.js', () => { throw new Error('Legacy configuration must not be imported'); });
vi.mock('../logger.js', () => { throw new Error('Legacy logger must not be imported'); });
vi.mock('@mendable/firecrawl-js', () => { throw new Error('Legacy SDK must not be imported'); });

it('fails closed for legacy scraping without loading configuration, keys, SDK or network', async () => {
  const network = vi.spyOn(globalThis, 'fetch');
  const { scrape } = await import('./client.js');
  await expect(scrape('https://manufacturer.example/a', { retries: 10 })).rejects.toMatchObject({ code: 'FIRECRAWL_AUTHORIZATION_REQUIRED' });
  expect(network).not.toHaveBeenCalled();
  network.mockRestore();
});
