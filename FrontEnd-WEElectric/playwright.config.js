import { fileURLToPath } from 'node:url'

process.env.PLAYWRIGHT_BROWSERS_PATH = fileURLToPath(new URL('../.catalogo-local/playwright', import.meta.url))
const { defineConfig } = await import('@playwright/test')

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.e2e.js',
  outputDir: '../.catalogo-local/e2e/results',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  webServer: {
    command: 'node scripts/catalogo-e2e.mjs serve',
    url: 'http://127.0.0.1:5173',
    reuseExistingServer: false,
    timeout: 120_000,
  },
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['json', { outputFile: '../.catalogo-local/e2e/results.json' }]],
  use: {
    baseURL: 'http://127.0.0.1:5173',
    browserName: 'chromium',
    headless: true,
    trace: 'retain-on-failure',
    screenshot: 'off',
    video: 'off',
  },
  projects: [
    { name: 'mobile-375', use: { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true } },
    { name: 'desktop-1280', use: { viewport: { width: 1280, height: 800 } } },
  ],
})
