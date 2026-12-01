// SYNTHETIC complete DTOs for UI acceptance. These are never published to Gold.
export const revision = '00000000-0000-4000-8000-000000000700'
export const uuid = (index) => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`
const fact = (field, value, context = {}) => ({ field, value, state: 'confirmed', context })
export function syntheticVehicle(powertrain, index, extra = {}) {
  const electric = ['BEV', 'PHEV'].includes(powertrain)
  const vehicle = { id: uuid(index), familyId: uuid(index), brandName: 'Sintética', familyName: `Ensaio ${index}`, versionName: powertrain,
    modelYear: 2026, powertrain: fact('powertrain', powertrain),
    fuel: fact('fuel', powertrain === 'BEV' ? 'electricity' : 'gasoline'),
    currentLine: fact('current_line', true, { explicit_commercial: true, verified_at: '2026-11-20T00:00:00Z' }),
    facts: [fact('boot_capacity', 450, { unit: 'l' }), fact('seating_capacity', 5),
      fact(powertrain === 'BEV' ? 'electric_range' : 'total_range', 450, { unit: 'km', cycle: 'PBEV', mode: powertrain === 'BEV' ? 'electric' : 'combined' }),
      fact(powertrain === 'BEV' ? 'electric_power' : powertrain === 'ICE' ? 'thermal_power' : 'combined_power', 200, { unit: 'cv' }),
      fact('acceleration_0_100', 9, { unit: 's' }),
      ...['city', 'highway'].flatMap((scenario) => [
        ...(powertrain !== 'BEV' ? [fact('fuel_consumption', scenario === 'city' ? 10 : 20,
          { unit: 'km/l', fuel: 'gasoline', scenario, cycle: 'PBEV', mode: powertrain === 'PHEV' ? 'fuel' : null })] : []),
        ...(electric ? [fact('electric_consumption', 6,
          { unit: 'km/kWh', fuel: 'electricity', mode: 'electric', scenario, cycle: 'PBEV' })] : []),
      ])],
    prices: [fact('suggested_price', 150000, { currency: 'BRL', purchase_condition: 'new', price_kind: 'suggested', explicit_commercial: true,
      verified_at: '2026-11-20T00:00:00Z', valid_until: '2026-12-10T00:00:00Z' })], ...extra }
  vehicle.price = vehicle.prices[0]
  return vehicle
}

export async function syntheticCatalog(page, vehicles) {
  await page.clock.setFixedTime(new Date('2026-11-25T12:00:00Z'))
  const requested = []
  await page.route('**/api/v2/catalogo/**', async (route) => {
    const url = new URL(route.request().url())
    if (route.request().method() !== 'GET') throw new Error('Synthetic catalog only accepts reads')
    requested.push(url.pathname + url.search)
    const meta = { revision, evaluatedAt: '2026-11-25T12:00:00Z', expiresAt: '2026-11-25T12:15:00Z', cursor: null }
    const tail = url.pathname.split('/catalogo/')[1]
    const allowedQuery = tail === 'veiculos'
      ? new Set(['marca', 'nome', 'anoMin', 'anoMax', 'motorizacao', 'combustivel', 'compra', 'linha', 'revisao', 'limit', 'cursor'])
      : new Set(['revisao'])
    if ([...url.searchParams.keys()].some((key) => !allowedQuery.has(key))) {
      return route.fulfill({ status: 400, json: { success: false, error: 'SYNTHETIC_STRICT_PUBLIC_QUERY_CONTRACT' } })
    }
    let data
    if (tail === 'revisao') data = { revision }
    else if (tail === 'filtros') data = { marcas: ['Sintética'], anos: [2026], motorizacoes: [...new Set(vehicles.map((v) => v.powertrain.value))], combustiveis: ['electricity', 'gasoline'] }
    else if (tail === 'veiculos') {
      data = vehicles.filter((v) => (!url.searchParams.get('marca') || v.brandName === url.searchParams.get('marca'))
        && (!url.searchParams.get('nome') || `${v.familyName} ${v.versionName}`.toLowerCase().includes(url.searchParams.get('nome').toLowerCase()))
        && (!url.searchParams.get('motorizacao') || v.powertrain.value === url.searchParams.get('motorizacao'))
        && (!url.searchParams.get('combustivel') || v.fuel.value === url.searchParams.get('combustivel'))
        && (url.searchParams.get('linha') !== 'current' || v.currentLine.value === true))
    } else {
      const [, id, operation] = tail.split('/')
      const vehicle = vehicles.find((v) => v.id === id)
      if (!vehicle) return route.fulfill({ status: 404, json: { success: false, error: 'VEHICLE_NOT_FOUND' } })
      data = operation === 'precos' ? { prices: vehicle.prices, price: vehicle.price } : vehicle
    }
    await route.fulfill({ json: { success: true, data, meta } })
  })
  return requested
}

export async function localProfile(page) {
  const user = { id: 'e2e-local-profile', nome_completo: 'Ensaio Local', email: 'e2e@example.invalid' }
  await page.addInitScript((value) => {
    localStorage.setItem('we_electric_token', 'synthetic-local-identity')
    localStorage.setItem('we_electric_user', JSON.stringify(value))
  }, user)
  const profile = { uso_principal: 'familia', possui_carro: 'sim', perfil_deslocamento: 'cidade_curta', km_mensal_medio: 1250,
    frequencia_viagens_longas: 'nunca', passageiros_frequentes: 4, prioridade: 'economia', faixa_investimento: '80k_150k' }
  await page.route('**/api/v1/condutores/me', (route) => {
    if (route.request().method() !== 'GET') return route.abort('blockedbyclient')
    return route.fulfill({ json: { success: true, data: profile } })
  })
  await page.route('**/api/v1/auth/me', (route) => route.fulfill({ json: { success: true, data: user } }))
}
