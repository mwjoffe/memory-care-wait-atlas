import type {
  ComputedCountyWait,
  CountyMetric,
  NationalKpis,
  ScenarioCoefficients,
  ScenarioState,
  TravelRadius,
} from '../types/atlas'

function radiusKey(radius: TravelRadius): 'r30' | 'r60' | 'r90' | 'r120' {
  switch (radius) {
    case 30:
      return 'r30'
    case 60:
      return 'r60'
    case 120:
      return 'r120'
    default:
      return 'r90'
  }
}

/**
 * Evaluates the closed-form calibrated queuing curve for a single county.
 * Matches the exact specification in `scenario_coefficients.json`.
 */
export function computeCountyWait(
  county: CountyMetric,
  scenario: ScenarioState,
  coeff: ScenarioCoefficients,
): ComputedCountyWait {
  const q = coeff.queuing
  const tier = coeff.tiers[scenario.tier]
  const payer = coeff.payers[scenario.payer]
  const dmt = coeff.dmt_scenarios[scenario.dmtScenario]
  const guide = coeff.mitigations.guide_navigation
  const tele = coeff.mitigations.tele_neurology

  const rKey = radiusKey(scenario.radius)
  const rhoIdx = tier.rho_index
  let rhoBase = county.rho[rKey]?.[rhoIdx] ?? county.rho.r90[rhoIdx] ?? 1.0

  const isRural = county.u >= tele.rural_u_min
  if (scenario.teleNeurology && isRural) {
    const rho120 = county.rho.r120?.[rhoIdx] ?? rhoBase
    rhoBase = rhoBase * (1 - tele.rural_rho_blend) + rho120 * tele.rural_rho_blend
  }

  let demandMult = payer.demand_mult * dmt.demand_mult
  let supplyMult = payer.supply_mult

  if (scenario.guideMitigation) {
    demandMult *= guide.demand_mult
    supplyMult *= guide.supply_mult
  }

  const rhoEff = Math.max(0.05, rhoBase * (demandMult / Math.max(0.1, supplyMult)))
  const wMin = tier.w_min_override ?? q.w_min
  const capDays = Math.min(q.max_wait_days, dmt.cap_days)

  const excess = Math.max(0, rhoEff - q.rho_sat)
  const core =
    (q.alpha * Math.pow(rhoEff, q.kappa)) /
    (1 + q.lam * Math.pow(excess, q.eta))

  const crossMult = scenario.teleNeurology && isRural ? tele.out_of_mkt_mult : 1
  const cross = q.delta_cross_days * county.dist.out_of_mkt * crossMult

  const rawClinic = (wMin + tier.tau * core) * payer.wait_mult
  const rawTotal = (wMin + tier.tau * core + cross) * payer.wait_mult

  const p50 = Math.round(Math.min(capDays, Math.max(wMin, rawTotal)))
  const clinicDays = Math.round(Math.min(capDays, Math.max(wMin, rawClinic)))
  const crossDays = Math.max(0, Math.round(cross * payer.wait_mult))

  const iqrRatio = county.wait_base.iqr_ratio ?? 0.25
  const p25 = Math.round(Math.max(wMin * 0.7, p50 * (1 - iqrRatio)))
  const p75 = Math.round(Math.min(capDays, Math.max(p50, p50 * (1 + iqrRatio))))

  const isDesert = county.dist.nearest_spec_mi > scenario.radius

  return {
    p25,
    p50,
    p75,
    rhoBase,
    rhoEff,
    crossDays,
    clinicDays,
    isDesert,
    deltaFromBase: p50 - county.wait_base.p50,
  }
}

/**
 * Recomputes projected wait times and national KPIs across all ~3,144 US counties.
 * Designed to execute in <5 ms in the browser.
 */
export function computeAllCounties(
  counties: Record<string, CountyMetric>,
  fipsList: string[],
  scenario: ScenarioState,
  coeff: ScenarioCoefficients,
): {
  results: Record<string, ComputedCountyWait>
  kpis: NationalKpis
} {
  const t0 = performance.now()
  const results: Record<string, ComputedCountyWait> = {}

  let totalPop65 = 0
  let weightedSum = 0
  let countiesOver180 = 0
  let pop65Over180 = 0
  let desertCounties = 0
  let desertPop65 = 0

  // For population-weighted median: collect (p50, p65) pairs
  const pairs: Array<[number, number]> = new Array(fipsList.length)

  for (let i = 0; i < fipsList.length; i++) {
    const fips = fipsList[i]
    const c = counties[fips]
    const res = computeCountyWait(c, scenario, coeff)
    results[fips] = res

    const pop = c.p65 > 0 ? c.p65 : 0
    totalPop65 += pop
    weightedSum += res.p50 * pop
    pairs[i] = [res.p50, pop]

    if (res.p50 > 180) {
      countiesOver180++
      pop65Over180 += pop
    }
    if (res.isDesert) {
      desertCounties++
      desertPop65 += pop
    }
  }

  // Sort by p50 ascending to compute exact 65+ population-weighted median
  pairs.sort((a, b) => a[0] - b[0])
  const halfPop = totalPop65 * 0.5
  let cumPop = 0
  let weightedMedianWait = 0
  for (let i = 0; i < pairs.length; i++) {
    cumPop += pairs[i][1]
    if (cumPop >= halfPop) {
      weightedMedianWait = pairs[i][0]
      break
    }
  }

  const totalCounties = fipsList.length
  const computeMs = performance.now() - t0

  return {
    results,
    kpis: {
      weightedMedianWait,
      weightedMeanWait: totalPop65 > 0 ? Math.round(weightedSum / totalPop65) : 0,
      countiesOver180,
      countiesOver180Pct: totalCounties > 0 ? (countiesOver180 / totalCounties) * 100 : 0,
      pop65Over180,
      desertCounties,
      desertCountiesPct: totalCounties > 0 ? (desertCounties / totalCounties) * 100 : 0,
      desertPop65,
      desertPop65Pct: totalPop65 > 0 ? (desertPop65 / totalPop65) * 100 : 0,
      totalCounties,
      totalPop65,
      computeMs,
    },
  }
}

export function isDefaultScenario(s: ScenarioState): boolean {
  return (
    s.tier === 'memory_plus_neuro' &&
    s.radius === 90 &&
    s.payer === 'medicare_ffs' &&
    s.dmtScenario === 'baseline' &&
    !s.guideMitigation &&
    !s.teleNeurology
  )
}
