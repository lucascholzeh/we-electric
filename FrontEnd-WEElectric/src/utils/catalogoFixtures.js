// Explicitly synthetic, complete product facts. Never substitutes published data.
export const NOW = Date.parse('2026-11-25T12:00:00Z')
export const fact = (field, value, context = {}) => ({ field, value, state: 'confirmed', context })
export function completeVehicle(powertrain = 'BEV', id = 'synthetic-1') {
  const electric = ['BEV', 'PHEV'].includes(powertrain)
  const vehicle = { id, familyId: id, brandName: 'Sintética', familyName: 'Ensaio', versionName: powertrain, modelYear: 2026,
    powertrain: fact('powertrain', powertrain), fuel: fact('fuel', powertrain === 'BEV' ? 'electricity' : 'gasoline'),
    currentLine: fact('current_line', true, { explicit_commercial: true, verified_at: '2026-11-20T00:00:00Z' }), facts: [] }
  vehicle.facts = [fact('boot_capacity', 450, { unit: 'l' }), fact('seating_capacity', 5),
    fact(powertrain === 'BEV' ? 'electric_range' : 'total_range', 450, { unit: 'km', cycle: 'PBEV', mode: powertrain === 'BEV' ? 'electric' : 'combined' }),
    fact(powertrain === 'BEV' ? 'electric_power' : powertrain === 'ICE' ? 'thermal_power' : 'combined_power', 200, { unit: 'cv' }),
    fact('acceleration_0_100', 9, { unit: 's' }),
    ...['city', 'highway'].flatMap((scenario) => [
      ...(powertrain !== 'BEV' ? [fact('fuel_consumption', scenario === 'city' ? 10 : 20,
        { unit: 'km/l', fuel: 'gasoline', scenario, cycle: 'PBEV', mode: powertrain === 'PHEV' ? 'fuel' : null })] : []),
      ...(electric ? [fact('electric_consumption', 6, { unit: 'km/kWh', fuel: 'electricity', mode: 'electric', scenario, cycle: 'PBEV' })] : []),
    ])]
  vehicle.prices = [fact('suggested_price', 150000, { currency: 'BRL', purchase_condition: 'new', price_kind: 'suggested', explicit_commercial: true,
    verified_at: '2026-11-20T00:00:00Z', valid_until: '2026-12-10T00:00:00Z' })]
  return vehicle
}
export const profile = { uso_principal: 'familia', perfil_deslocamento: 'cidade_curta', km_mensal_medio: 1250,
  frequencia_viagens_longas: 'nunca', passageiros_frequentes: 4, prioridade: 'economia', faixa_investimento: '80k_150k' }
