import { test, expect, readableLayout } from './fixtures/test.js'
import { syntheticCatalog, syntheticVehicle, uuid } from './fixtures/catalogo.js'

test('SYNTHETIC Comparison: compatible boot capacity; incompatible cycles and expired values cannot win', async ({ page }, info) => {
  info.annotations.push({ type: 'data', description: 'SYNTHETIC v2 comparison: boot450/600 l; PBEV versus WLTP; expired power' })
  const first = syntheticVehicle('BEV', 1)
  const second = syntheticVehicle('BEV', 2)
  second.facts = second.facts.map((fact) => {
    if (fact.field === 'boot_capacity') return { ...fact, value: 600 }
    if (fact.field === 'electric_range') return { ...fact, value: 900, context: { ...fact.context, cycle: 'WLTP' } }
    if (fact.field === 'electric_consumption') return { ...fact, value: 12, context: { ...fact.context, cycle: 'WLTP' } }
    if (fact.field === 'electric_power') return { ...fact, value: null, historicalValue: 999, state: 'expired' }
    if (fact.field === 'acceleration_0_100') return { ...fact, value: 4000, context: { unit: 'ms' } }
    return fact
  })
  await syntheticCatalog(page, [first, second])
  await page.goto('/compare-modelos')
  await page.getByRole('combobox', { name: 'Veículo para comparar 1', exact: true }).selectOption(uuid(1))
  await page.getByRole('combobox', { name: 'Veículo para comparar 2', exact: true }).selectOption(uuid(2))
  await page.getByRole('button', { name: 'Comparar', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Recomeçar', exact: true })).toBeVisible()
  const highlights = page.getByRole('region', { name: 'Destaques por categoria' })
  const boot = highlights.locator('article').filter({ hasText: 'Mais porta-malas' })
  await expect(boot).toContainText('600 L')
  await expect(boot).toContainText('450 L')
  await expect(boot).toContainText('+150 L de porta-malas')
  await expect(highlights).not.toContainText('Mais autonomia')
  await expect(highlights).not.toContainText('Mais econômico')
  await expect(highlights).not.toContainText('Mais potente')
  await expect(highlights).not.toContainText('Acelera mais rápido')
  await page.getByText('Dados publicados e estados', { exact: true }).nth(1).click()
  await expect(page.locator('article').nth(1)).toContainText(/Potência elétrica: Não informado.*vencido/)
  await readableLayout(page)
})
