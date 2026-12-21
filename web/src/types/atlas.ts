export type ConfidenceGrade = 'A' | 'B' | 'C' | 'D'

export type SpecialistTierKey = 'memory_only' | 'memory_plus_neuro' | 'all_dementia_capable'
export type TravelRadius = 30 | 60 | 90 | 120
export type PayerKey = 'medicare_ffs' | 'medicare_ma' | 'commercial' | 'veteran'
export type DmtScenarioKey = 'baseline' | 'dmt_surge' | 'bbbm_triage'

export type MapLayer = 'wait' | 'distance' | 'dmt'

export interface OverlayVisibility {
  adrc: boolean
  guide: boolean
  grecc: boolean
}

export interface ScenarioState {
  tier: SpecialistTierKey
  radius: TravelRadius
  payer: PayerKey
  dmtScenario: DmtScenarioKey
  guideMitigation: boolean
  teleNeurology: boolean
}

export const DEFAULT_SCENARIO: ScenarioState = {
  tier: 'memory_plus_neuro',
  radius: 90,
  payer: 'medicare_ffs',
  dmtScenario: 'baseline',
  guideMitigation: false,
  teleNeurology: false,
}

export interface CountySupply {
  t1: number
  t2a: number
  t2b: number
  t3: number
  np_psy: number
  slots?: number
}

export interface CountyInfra {
  adrc: number
  guide: number
  grecc: number
  mri: number
  pet: number
  dmt_sites: number
  dmt_ready: number
}

export interface CountyDist {
  nearest_spec_mi: number
  nearest_adrc_mi: number
  drive_min: number
  out_of_mkt: number
}

export interface CountyRho {
  r30: [number, number, number]
  r60: [number, number, number]
  r90: [number, number, number]
  r120: [number, number, number]
}

export interface CountyWaitBase {
  p25: number
  p50: number
  p75: number
  iqr_ratio: number
}

export interface CountyPlaces {
  cog: number | null
  indep: number | null
  lone: number | null
  trpt: number | null
}

export interface CountyMetric {
  n: string
  st: string
  u: number
  lat: number
  lon: number
  p65: number
  d_prev: number
  d_inc_eval: number
  phi: number
  ma_pct: number
  sup: CountySupply
  catch_sup: Omit<CountySupply, 'slots'>
  infra: CountyInfra
  dist: CountyDist
  rho: CountyRho
  wait_base: CountyWaitBase
  conf: ConfidenceGrade
  conf_reason: string
  hpsa_mh: number
  hpsa_pc: number
  places: CountyPlaces
  nearest_centers: number[]
}

export interface MemoryCenter {
  id: string | number
  name: string
  type: 'ADRC' | 'GUIDE' | 'GRECC'
  sub_type?: 'P30' | 'P20' | null
  city: string
  state: string
  fips: string
  lat: number
  lon: number
  telehealth: boolean
}

export interface ScenarioCoefficients {
  queuing: {
    w_min: number
    alpha: number
    kappa: number
    rho_sat: number
    lam: number
    eta: number
    delta_cross_days: number
    max_wait_days: number
  }
  tiers: Record<
    SpecialistTierKey,
    {
      rho_index: 0 | 1 | 2
      tau: number
      w_min_override?: number | null
      label: string
      anchor_note: string
    }
  >
  payers: Record<
    PayerKey,
    {
      demand_mult: number
      supply_mult: number
      wait_mult: number
      label: string
      note: string
    }
  >
  dmt_scenarios: Record<
    DmtScenarioKey,
    {
      demand_mult: number
      cap_days: number
      label: string
      note: string
    }
  >
  mitigations: {
    guide_navigation: {
      demand_mult: number
      supply_mult: number
      label: string
      note: string
    }
    tele_neurology: {
      rural_rho_blend: number
      out_of_mkt_mult: number
      rural_u_min: number
      label: string
      note: string
    }
  }
  benchmarks: {
    knox_overall_mean: number
    knox_memory_center_mean: number
    knox_community_neuro_mean: number
    lin_medicare_neuro_median: number
    lin_out_of_hrr_penalty: number
    laffargue_commercial_mean: number
    laffargue_commercial_median: number
    statutory_timely_access_days: number
  }
}

export interface ManifestSource {
  name: string
  vintage: string
  url: string
  record_count: number | string
}

export interface MetadataManifest {
  generated_at: string
  model_version: string
  county_count: number
  calibration_summary: {
    knox_weighted_mean: number
    adrc_hub_mean: number
    community_neuro_mean: number
    lin_general_neuro_median: number
    commercial_neuro_mean: number
    commercial_neuro_median: number
    amn_metro_dispersion: number
    desert_county_count: number
    desert_pop65: number
  }
  sources: ManifestSource[]
  files: Record<string, { bytes: number; gzip_bytes: number; sha256: string }>
}

export interface ComputedCountyWait {
  p25: number
  p50: number
  p75: number
  rhoBase: number
  rhoEff: number
  crossDays: number
  clinicDays: number
  isDesert: boolean
  deltaFromBase: number
}

export interface NationalKpis {
  weightedMedianWait: number
  weightedMeanWait: number
  countiesOver180: number
  countiesOver180Pct: number
  pop65Over180: number
  desertCounties: number
  desertCountiesPct: number
  desertPop65: number
  desertPop65Pct: number
  totalCounties: number
  totalPop65: number
  computeMs: number
}
