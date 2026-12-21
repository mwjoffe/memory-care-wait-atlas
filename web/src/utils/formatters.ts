import type { ConfidenceGrade, MapLayer } from '../types/atlas'

export interface LegendBucket {
  label: string
  color: string
  min?: number
  max?: number
}

// Perceptually ordered editorial cartographic pigment ramp (mineral sage-stone -> warm sand -> ochre -> terracotta -> sienna -> oxblood)
export const WAIT_BUCKETS: LegendBucket[] = [
  { label: '<30d', color: '#E4E8DF', min: 0, max: 30 },
  { label: '30–60', color: '#EFE2C6', min: 30, max: 60 },
  { label: '60–90', color: '#E4BE82', min: 60, max: 90 },
  { label: '90–150', color: '#D48856', min: 90, max: 150 },
  { label: '150–210', color: '#B04E35', min: 150, max: 210 },
  { label: '>210d', color: '#6E221D', min: 210, max: Infinity },
]

// Archival mineral-celadon to deep Prussian slate ramp for travel burden
export const DISTANCE_BUCKETS: LegendBucket[] = [
  { label: '<15 mi', color: '#EAE7DF', min: 0, max: 15 },
  { label: '15–30', color: '#CFDAD3', min: 15, max: 30 },
  { label: '30–60', color: '#9FB6B2', min: 30, max: 60 },
  { label: '60–90', color: '#6B8990', min: 60, max: 90 },
  { label: '90–150', color: '#3E5A6C', min: 90, max: 150 },
  { label: '>150 mi', color: '#1F3140', min: 150, max: Infinity },
]

// Botanical sage-to-forest-ink ramp for DMT diagnostic infrastructure readiness
export const DMT_BUCKETS: LegendBucket[] = [
  { label: '0', color: '#EAE6DD', min: 0, max: 1 },
  { label: '1–25', color: '#D3DDD2', min: 1, max: 26 },
  { label: '26–50', color: '#A5BCA7', min: 26, max: 51 },
  { label: '51–75', color: '#6A8E72', min: 51, max: 76 },
  { label: '76–100', color: '#2F523B', min: 76, max: 101 },
]

export function getWaitColor(days: number): string {
  if (days < 30) return WAIT_BUCKETS[0].color
  if (days < 60) return WAIT_BUCKETS[1].color
  if (days < 90) return WAIT_BUCKETS[2].color
  if (days < 150) return WAIT_BUCKETS[3].color
  if (days < 210) return WAIT_BUCKETS[4].color
  return WAIT_BUCKETS[5].color
}

export function getDistanceColor(miles: number): string {
  if (miles < 15) return DISTANCE_BUCKETS[0].color
  if (miles < 30) return DISTANCE_BUCKETS[1].color
  if (miles < 60) return DISTANCE_BUCKETS[2].color
  if (miles < 90) return DISTANCE_BUCKETS[3].color
  if (miles < 150) return DISTANCE_BUCKETS[4].color
  return DISTANCE_BUCKETS[5].color
}

export function getDmtColor(score: number): string {
  if (score <= 0) return DMT_BUCKETS[0].color
  if (score <= 25) return DMT_BUCKETS[1].color
  if (score <= 50) return DMT_BUCKETS[2].color
  if (score <= 75) return DMT_BUCKETS[3].color
  return DMT_BUCKETS[4].color
}

export function getLayerBuckets(layer: MapLayer): LegendBucket[] {
  if (layer === 'distance') return DISTANCE_BUCKETS
  if (layer === 'dmt') return DMT_BUCKETS
  return WAIT_BUCKETS
}

export const NCHS_LABELS: Record<number, string> = {
  1: 'Large Central Metro',
  2: 'Large Fringe Metro',
  3: 'Medium Metro',
  4: 'Small Metro',
  5: 'Micropolitan',
  6: 'Non-Core Rural',
}

export const STATE_NAMES: Record<string, string> = {
  AL: 'Alabama',
  AK: 'Alaska',
  AZ: 'Arizona',
  AR: 'Arkansas',
  CA: 'California',
  CO: 'Colorado',
  CT: 'Connecticut',
  DE: 'Delaware',
  DC: 'District of Columbia',
  FL: 'Florida',
  GA: 'Georgia',
  HI: 'Hawaii',
  ID: 'Idaho',
  IL: 'Illinois',
  IN: 'Indiana',
  IA: 'Iowa',
  KS: 'Kansas',
  KY: 'Kentucky',
  LA: 'Louisiana',
  ME: 'Maine',
  MD: 'Maryland',
  MA: 'Massachusetts',
  MI: 'Michigan',
  MN: 'Minnesota',
  MS: 'Mississippi',
  MO: 'Missouri',
  MT: 'Montana',
  NE: 'Nebraska',
  NV: 'Nevada',
  NH: 'New Hampshire',
  NJ: 'New Jersey',
  NM: 'New Mexico',
  NY: 'New York',
  NC: 'North Carolina',
  ND: 'North Dakota',
  OH: 'Ohio',
  OK: 'Oklahoma',
  OR: 'Oregon',
  PA: 'Pennsylvania',
  RI: 'Rhode Island',
  SC: 'South Carolina',
  SD: 'South Dakota',
  TN: 'Tennessee',
  TX: 'Texas',
  UT: 'Utah',
  VT: 'Vermont',
  VA: 'Virginia',
  WA: 'Washington',
  WV: 'West Virginia',
  WI: 'Wisconsin',
  WY: 'Wyoming',
  PR: 'Puerto Rico',
}

export function formatCountyTitle(rawName: string, st: string): string {
  const suffix = `, ${st}`
  if (rawName.endsWith(suffix)) {
    return rawName.slice(0, -suffix.length)
  }
  return rawName.replace(/,\s*[A-Z]{2}$/, '')
}

export const CONFIDENCE_META: Record<
  ConfidenceGrade,
  { label: string; shortLabel: string; dotColor: string }
> = {
  A: {
    label: 'Grade A · High confidence',
    shortLabel: 'Grade A',
    dotColor: '#3F5E48',
  },
  B: {
    label: 'Grade B · Moderate confidence',
    shortLabel: 'Grade B',
    dotColor: '#8B7355',
  },
  C: {
    label: 'Grade C · Modeled catchment',
    shortLabel: 'Grade C',
    dotColor: '#B8783A',
  },
  D: {
    label: 'Grade D · Access desert',
    shortLabel: 'Grade D',
    dotColor: '#8E3324',
  },
}

export function formatConfidenceDetail(
  reason: string,
  maPct: number,
  nearestSpecMi: number,
): string {
  const maStr = `${Math.round(maPct * 100)}%`
  switch (reason) {
    case 'verified_local':
      return `verified local specialists (${maStr} MA share)`
    case 'high_ma':
      return `${maStr} Medicare Advantage share`
    case 'cross_county':
      return `routed across regional hubs (${Math.round(nearestSpecMi)} mi)`
    case 'access_desert':
      return `nearest specialist ${Math.round(nearestSpecMi)} mi away`
    default:
      return `${maStr} Medicare Advantage share`
  }
}

export function fmtNumber(n: number): string {
  return Math.round(n).toLocaleString('en-US')
}

export function fmtCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`
  if (n >= 10_000) return `${Math.round(n / 1_000)}k`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`
  return Math.round(n).toLocaleString('en-US')
}

export function fmtPct(ratio: number, digits = 0): string {
  return `${(ratio * 100).toFixed(digits)}%`
}

export function haversineMiles(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (d: number) => (d * Math.PI) / 180
  const R = 3958.7613
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}
