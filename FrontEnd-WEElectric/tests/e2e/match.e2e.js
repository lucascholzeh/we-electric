import { test, expect, readableLayout } from './fixtures/test.js'
import { localProfile, syntheticCatalog, syntheticVehicle, uuid } from './fixtures/catalogo.js'

for (const count of [0, 1, 2]) {
  test(`SYNTHETIC Match: returns ${count} valid families without padding`, async ({ page }, info) => {
    info.annotations.push({ type: 'data', description: 'SYNTHETIC catalog + narrow local identity/profile fixtures; no writes' })
    const vehicles = Array.from({ length: count }, (_, index) => syntheticVehicle('BEV', index + 1))
    if (count) vehicles.push(syntheticVehicle('BEV', 90, { familyId: uuid(1), familyName: 'Ensaio 1', versionName: 'Variante da mesma família' }))
    // Incomplete candidate is visible to the strict eligibility check, never ranked.
    vehicles.push(syntheticVehicle('BEV', 99, { prices: [] }))
    await localProfile(page)
    await syntheticCatalog(page, vehicles)
    await page.goto('/match')
    await expect(page.getByLabel('Km por mês')).toHaveValue('1250')
    await page.getByRole('button', { name: 'Encontrar meu match' }).click()
    await expect(page.getByRole('button', { name: 'Recalcular match' })).toBeVisible()
    await expect(page.locator('article')).toHaveCount(count)
    if (count) await expect(page.locator('article').first()).toContainText('Sintética')
    else await expect(page.locator('body')).toContainText(/Nenhum.*(elegível|compatível|válido)/i)
    await expect(page.locator('body')).toContainText(/preço/i)
    await readableLayout(page)
  })
}
