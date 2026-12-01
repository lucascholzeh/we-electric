import { test as base, expect } from '@playwright/test'

export const test = base.extend({
  page: async ({ page }, use) => {
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url())
      if (['http:', 'https:'].includes(url.protocol) && url.hostname !== '127.0.0.1') return route.abort('blockedbyclient')
      return route.continue()
    })
    await use(page)
    expect(errors, 'No uncaught client exceptions').toEqual([])
  },
})
export { expect }

export async function readableLayout(page) {
  await expect(page.locator('h1')).toBeVisible()
  const width = await page.evaluate(() => ({ document: document.documentElement.scrollWidth, viewport: window.innerWidth }))
  expect(width.document, 'No document horizontal overflow').toBeLessThanOrEqual(width.viewport + 1)
  await expect(page.locator('body')).not.toContainText(/Firecrawl|FichaCompleta|AutoData|Parallelum/i)
}
