// Gold facts remain the authority. Display aliases never confer eligibility.
export const confirmed = (fact) => fact?.state === 'confirmed' && fact.value !== null && fact.value !== undefined
export const positive = (value) => value !== '' && value !== null && value !== undefined && Number.isFinite(Number(value)) && Number(value) > 0
export const contextOf = (fact) => ({ ...fact?.context?.qualifiers, ...fact?.context })
export function uniqueFact(vehicle, field, predicate = () => true) {
  const facts = (vehicle?.facts || []).filter((fact) => fact.field === field && confirmed(fact) && predicate(contextOf(fact)))
  return facts.length === 1 ? facts[0] : null
}
export function numericFact(vehicle, field, unit) {
  const fact = uniqueFact(vehicle, field, (context) => unit === undefined || context.unit === unit)
  return fact && positive(fact.value) ? fact : null
}
export function powertrainOf(vehicle) {
  return confirmed(vehicle?.powertrain) ? vehicle.powertrain.value === 'combustion' ? 'ICE' : vehicle.powertrain.value : null
}
export function freshCommercial(fact, now = Date.now(), line = false) {
  if (!confirmed(fact)) return false
  const context = contextOf(fact), verified = Date.parse(context.verified_at)
  const from = Date.parse(context.valid_from), until = Date.parse(context.valid_until), expires = Date.parse(context.expires_at)
  if (Number.isFinite(from) && now < from || Number.isFinite(until) && now >= until || Number.isFinite(expires) && now >= expires) return false
  if (context.explicit_commercial !== true || !Number.isFinite(verified) || verified > now || now - verified >= 30 * 86400000) return false
  return line ? fact.value === true : Number.isFinite(until) && positive(fact.value)
}
export function currentPrice(vehicle, purchase = 'new', now = Date.now()) {
  const prices = (vehicle?.prices || vehicle?.facts || []).filter((fact) => {
    const c = contextOf(fact)
    if (!confirmed(fact) || !positive(fact.value) || c.purchase_condition !== purchase || c.currency !== 'BRL') return false
    if (purchase === 'new') return fact.field === 'suggested_price' && c.price_kind === 'suggested' && freshCommercial(fact, now)
    const [year, m] = [new Date(now).toLocaleString('en-US', { timeZone: 'America/Sao_Paulo', year: 'numeric' }), new Date(now).toLocaleString('en-US', { timeZone: 'America/Sao_Paulo', month: '2-digit' })]
    return fact.field === 'fipe_reference' && c.price_kind === 'fipe' && c.identity_match === true && c.fipe_code
      && c.reference_month === `${year}-${m}-01` && Number(c.model_year) === Number(vehicle.modelYear)
      && confirmed(vehicle.fuel) && c.fuel === vehicle.fuel.value
      && (!c.valid_from || Date.parse(c.valid_from) <= now)
      && (!c.verified_at || Date.parse(c.verified_at) <= now)
      && (!c.expires_at || Date.parse(c.expires_at) > now)
      && (!c.valid_until || Date.parse(c.valid_until) > now)
  })
  return prices.length === 1 ? prices[0] : null
}
function compatible(a, b) {
  return a.cycle && a.cycle === b.cycle && a.fuel === b.fuel && a.mode === b.mode
}
function consumptionFact(vehicle, electric, scenario, fuel) {
  const pt = powertrainOf(vehicle)
  const candidates = (vehicle?.facts || []).filter((fact) => {
    if (!confirmed(fact) || !positive(fact.value)) return false
    const c = contextOf(fact)
    if (c.scenario !== scenario || !c.cycle) return false
    if (electric) return ['electric_consumption', 'energy_consumption'].includes(fact.field)
      && c.fuel === 'electricity' && c.mode === 'electric' && ['km/kWh', 'kWh/100km', 'kWh/km', 'MJ/km'].includes(c.unit)
    return fact.field === 'fuel_consumption' && c.fuel === fuel && c.unit?.toLowerCase() === 'km/l'
      && (pt === 'PHEV' ? ['fuel', 'combustion', 'charge_sustaining'].includes(c.mode) : c.mode == null || ['fuel', 'combustion', 'charge_sustaining'].includes(c.mode))
  })
  if (candidates.length !== 1) return null
  const fact = candidates[0], c = contextOf(fact), value = Number(fact.value)
  const quantity = !electric || c.unit === 'km/kWh' ? 1 / value : c.unit === 'kWh/100km' ? value / 100 : c.unit === 'MJ/km' ? value / 3.6 : value
  return { quantity, ...c, fact }
}
export function consumptionPerKm(vehicle, electric, scenario = 'misto', fuel) {
  if (scenario !== 'misto') return consumptionFact(vehicle, electric, scenario === 'cidade' ? 'city' : scenario === 'estrada' ? 'highway' : scenario, fuel)
  const combined = consumptionFact(vehicle, electric, 'combined', fuel)
  if (combined) return combined
  const city = consumptionFact(vehicle, electric, 'city', fuel), highway = consumptionFact(vehicle, electric, 'highway', fuel)
  if (!city || !highway || !compatible(city, highway)) return null
  return { ...city, quantity: city.quantity * 0.5 + highway.quantity * 0.5, hypothesis: '50% cidade / 50% estrada' }
}
export function operatingCost(vehicle, { km, fuelPrice, energyPrice, electricShare, scenario = 'misto', fuel } = {}) {
  const reasons = [], pt = powertrainOf(vehicle)
  const fail = (reason) => { reasons.push(reason) }
  if (!positive(km)) fail('Informe a distância válida.')
  if (!['ICE', 'BEV', 'HEV', 'MHEV', 'PHEV'].includes(pt)) fail('Motorização não confirmada.')
  let share = pt === 'BEV' ? 1 : 0
  if (pt === 'PHEV') {
    if (electricShare === '' || electricShare == null || !Number.isFinite(Number(electricShare)) || Number(electricShare) < 0 || Number(electricShare) > 100) fail('Informe o percentual elétrico de 0 a 100%.')
    else share = Number(electricShare) / 100
  }
  const declaredFuel = confirmed(vehicle?.fuel) ? vehicle.fuel.value : null
  const selectedFuel = fuel || (declaredFuel !== 'flex' ? declaredFuel : null)
  if (share < 1 && (!selectedFuel || !['gasoline', 'ethanol', 'diesel'].includes(selectedFuel) || declaredFuel !== selectedFuel && declaredFuel !== 'flex')) fail('Combustível compatível não confirmado ou não selecionado.')
  const liquid = share < 1 ? consumptionPerKm(vehicle, false, scenario, selectedFuel) : null
  const energy = share > 0 ? consumptionPerKm(vehicle, true, scenario) : null
  if (share < 1 && (!liquid || !positive(fuelPrice))) fail('Consumo de combustível compatível ou hipótese de preço ausente.')
  if (share > 0 && (!energy || !positive(energyPrice))) fail('Consumo elétrico compatível ou hipótese de tarifa ausente.')
  if (liquid && energy && liquid.cycle !== energy.cycle) fail('Ciclos dos modos incompatíveis.')
  if (reasons.length) return { value: null, reasons }
  return { value: Number(km) * ((liquid?.quantity || 0) * (1 - share) * Number(fuelPrice || 0) + (energy?.quantity || 0) * share * Number(energyPrice || 0)),
    reasons, cycle: liquid?.cycle || energy?.cycle, hypothesis: liquid?.hypothesis || energy?.hypothesis || null }
}
export function costComparison(current, next) {
  if (current.value == null || next.value == null || !current.cycle || current.cycle !== next.cycle) return null
  return { monthly: current.value - next.value, annual: (current.value - next.value) * 12 }
}
export function matchEligibility(vehicle, profile, options = {}) {
  const reasons = [], pt = powertrainOf(vehicle), now = options.now ?? Date.now()
  const require = (ok, reason) => { if (!ok) reasons.push(reason) }
  require(['BEV', 'HEV', 'PHEV', 'MHEV'].includes(pt), 'Motorização elétrica/híbrida não confirmada.')
  require(vehicle.familyId, 'Família canônica ausente.')
  require(options.history || freshCommercial(vehicle.currentLine, now, true), 'Linha atual não confirmada ou vencida.')
  require(currentPrice(vehicle, options.purchase || 'new', now), 'Preço vigente indisponível neste contexto de compra.')
  const seats = uniqueFact(vehicle, 'seating_capacity', (c) => c.unit == null)
  require(seats && positive(seats.value) && Number.isInteger(Number(seats.value)) && Number(seats.value) >= Number(profile.passageiros_frequentes), 'Lugares confirmados insuficientes ou ausentes.')
  require(numericFact(vehicle, 'boot_capacity', 'l'), 'Porta-malas confirmado ausente.')
  require(declaredRange(vehicle), 'Autonomia declarada apropriada e ciclo ausentes.')
  // All scoring dimensions use urban/highway efficiency and mixed operating spend.
  for (const scenario of ['cidade', 'estrada', 'misto']) {
    const cost = operatingCost(vehicle, { km: 100, fuelPrice: options.fuelPrice ?? 6.5, energyPrice: options.energyPrice ?? 0.85,
      scenario, electricShare: options.electricShare, fuel: options.fuel })
    require(cost.value !== null, `${scenario}: ${cost.reasons.join(' ')}`)
  }
  const needsPower = profile.prioridade === 'performance' || ['ate_10_mes', 'mais_10_mes'].includes(profile.frequencia_viagens_longas) && ['performance', 'equilibrado'].includes(profile.foco_viagem)
  if (needsPower) require(principalPower(vehicle), 'Potência declarada ausente.')
  if (profile.prioridade === 'performance' || profile.foco_viagem === 'performance') require(accelerationFact(vehicle), 'Aceleração confirmada ausente.')
  return { eligible: reasons.length === 0, reasons }
}
export function principalPower(vehicle) {
  const pt = powertrainOf(vehicle)
  const field = pt === 'BEV' ? 'electric_power' : pt === 'ICE' ? 'thermal_power' : 'combined_power'
  const fact = numericFact(vehicle, field, 'cv'), component = contextOf(fact).component
  return fact && contextCompatible(vehicle, fact, pt === 'BEV' ? ['electric'] : pt === 'ICE' ? ['fuel', 'combustion', 'thermal'] : ['combined', 'total'])
    && (component == null || component === (pt === 'BEV' ? 'electric' : pt === 'ICE' ? 'thermal' : 'combined')) ? fact : null
}
export function declaredRange(vehicle) {
  const pt = powertrainOf(vehicle), fact = numericFact(vehicle, pt === 'BEV' ? 'electric_range' : 'total_range', 'km')
  return fact && contextOf(fact).cycle && contextCompatible(vehicle, fact, pt === 'BEV' ? ['electric'] : ['combined', 'total'])
    && (pt !== 'BEV' || contextOf(fact).mode === 'electric') ? fact : null
}
export function accelerationFact(vehicle) {
  const fact = numericFact(vehicle, 'acceleration_0_100', 's'), pt = powertrainOf(vehicle)
  return fact && contextCompatible(vehicle, fact, pt === 'BEV' ? ['electric'] : pt === 'ICE' ? ['fuel', 'combustion', 'thermal'] : ['combined', 'total']) ? fact : null
}
function contextCompatible(vehicle, fact, modes) {
  const c = contextOf(fact), declared = confirmed(vehicle.fuel) ? vehicle.fuel.value : null
  return (c.fuel == null || c.fuel === declared || declared === 'flex' && ['gasoline', 'ethanol'].includes(c.fuel)) && (c.mode == null || modes.includes(c.mode))
}
export function adaptVehicle(vehicle, meta, purchase = 'new', now = Date.now()) {
  const pt = powertrainOf(vehicle), fuel = confirmed(vehicle.fuel) ? vehicle.fuel.value : null
  const scalar = (field, unit) => { const fact = numericFact(vehicle, field, unit); return fact ? Number(fact.value) : null }
  const efficiency = (electric, scenario) => { const c = consumptionPerKm(vehicle, electric, scenario, fuel); return c ? 1 / c.quantity : null }
  return { ...vehicle, catalogo: true, snapshot: meta, purchaseCondition: purchase, marca: vehicle.brandName || '',
    modelo: [vehicle.familyName, vehicle.versionName].filter(Boolean).join(' '),
    nome: [vehicle.brandName, vehicle.familyName, vehicle.versionName].filter(Boolean).join(' '), ano: vehicle.modelYear,
    combustivel: pt === 'BEV' ? 'eletrico' : ['HEV', 'PHEV', 'MHEV'].includes(pt) ? 'hibrido' : pt === 'ICE' ? 'combustao' : null,
    consumoL: efficiency(false, 'misto'), consumoKwh: efficiency(true, 'misto'),
    specs: { consumo_cidade: efficiency(false, 'cidade'), consumo_estrada: efficiency(false, 'estrada'),
      consumo_cidade_eletrico: pt === 'BEV' || pt === 'PHEV' ? efficiency(true, 'cidade') : null,
      consumo_estrada_eletrico: pt === 'BEV' || pt === 'PHEV' ? efficiency(true, 'estrada') : null,
      autonomia_km: declaredRange(vehicle) ? Number(declaredRange(vehicle).value) : null, porta_malas_l: scalar('boot_capacity', 'l'),
      numero_lugares: scalar('seating_capacity'), preco_base: currentPrice(vehicle, purchase, now)?.value ?? null,
      potencia_eletrica_cv: pt === 'BEV' && principalPower(vehicle) ? Number(principalPower(vehicle).value) : null,
      potencia_combustao_cv: pt === 'ICE' && principalPower(vehicle) ? Number(principalPower(vehicle).value) : null,
      potencia_combinada_cv: ['HEV', 'MHEV', 'PHEV'].includes(pt) && principalPower(vehicle) ? Number(principalPower(vehicle).value) : null,
      tempo_0_100: accelerationFact(vehicle) ? Number(accelerationFact(vehicle).value) : null,
      capacidade_tanque_l: scalar('fuel_tank_capacity', 'l'), capacidade_bateria_kwh: scalar('battery_capacity', 'kWh') } }
}

