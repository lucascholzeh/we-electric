import { test, expect, readableLayout } from './fixtures/test.js'
import { syntheticCatalog, syntheticVehicle, uuid } from './fixtures/catalogo.js'

async function selectPair(page, next = 2) {
  await page.getByRole('combobox', { name: 'Veículo atual', exact: true }).selectOption(uuid(1))
  await page.getByRole('combobox', { name: 'Marca do novo veículo', exact: true }).selectOption('Sintética')
  await page.getByRole('combobox', { name: 'Novo veículo', exact: true }).selectOption(uuid(next))
  await page.locator('#atual-preco-comb').fill('6')
  await page.locator('#elet-preco').fill('1')
  await page.locator('#km-mensal').fill('15000')
}

test('SYNTHETIC Calculator: mixed distance costs ICE 6750 and BEV 2500', async ({ page }, info) => {
  info.annotations.push({ type: 'data', description: 'SYNTHETIC complete v2 DTO; no Gold publication' })
  const requests = await syntheticCatalog(page, [syntheticVehicle('ICE', 1), syntheticVehicle('BEV', 2)])
  await page.goto('/calculadora')
  await selectPair(page)
  await expect(page.locator('body')).toContainText(/50%.*cidade.*50%.*estrada/)
  await page.getByRole('button', { name: 'Calcular economia' }).click()
  await expect(page.getByRole('heading', { name: 'Economia estimada' })).toBeVisible()
  await expect(page.locator('body')).toContainText(/6\.750,00/)
  await expect(page.locator('body')).toContainText(/2\.500,00/)
  await expect(page.locator('body')).toContainText(/4\.250,00/)
  expect(requests.some((url) => url.includes(`/veiculos/${uuid(1)}/precos`))).toBe(true)
  await readableLayout(page)
  await page.locator('#km-mensal').fill('1000')
  await expect(page.getByRole('heading', { name: 'Economia estimada' })).toHaveCount(0)
})

test('SYNTHETIC Calculator: PHEV requires explicit share and computes 50% as 4625', async ({ page }, info) => {
  info.annotations.push({ type: 'data', description: 'SYNTHETIC PHEV modes with compatible PBEV city/highway facts' })
  await syntheticCatalog(page, [syntheticVehicle('ICE', 1), syntheticVehicle('PHEV', 2)])
  await page.goto('/calculadora')
  await page.getByRole('button', { name: 'Híbrido', exact: true }).click()
  await selectPair(page)
  await page.locator('#hib-preco').fill('6')
  await page.getByRole('button', { name: 'Calcular economia' }).click()
  await expect(page.locator('body')).toContainText(/Informe o percentual elétrico de 0 a 100/)
  await expect(page.getByRole('heading', { name: 'Economia estimada' })).toHaveCount(0)
  await page.locator('#hib-pct').fill('50')
  await page.getByRole('button', { name: 'Calcular economia' }).click()
  await expect(page.getByRole('heading', { name: 'Economia estimada' })).toBeVisible()
  await expect(page.locator('body')).toContainText(/4\.625,00/)
  await expect(page.locator('body')).toContainText(/2\.125,00/)
  await readableLayout(page)
})
