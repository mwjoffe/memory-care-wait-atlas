import type { Topology, GeometryCollection } from 'topojson-specification'
import type {
  CountyMetric,
  MemoryCenter,
  MetadataManifest,
  ScenarioCoefficients,
} from '../types/atlas'

export interface CountyTopoProperties {
  GEOID?: string
  NAME?: string
  STUSPS?: string
}

export type UsCountiesTopology = Topology<{
  counties: GeometryCollection<CountyTopoProperties>
  states?: GeometryCollection
}>

export interface AtlasDataset {
  topology: UsCountiesTopology
  counties: Record<string, CountyMetric>
  fipsList: string[]
  centers: MemoryCenter[]
  coefficients: ScenarioCoefficients
  manifest: MetadataManifest
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url)
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: HTTP ${res.status}`)
  }
  return (await res.json()) as T
}

export async function loadAtlasData(): Promise<AtlasDataset> {
  const base = import.meta.env.BASE_URL || './'
  const prefix = base.endsWith('/') ? `${base}data/` : `${base}/data/`

  const [topology, counties, centers, coefficients, manifest] = await Promise.all([
    fetchJson<UsCountiesTopology>(`${prefix}us_counties_2024.topojson`),
    fetchJson<Record<string, CountyMetric>>(`${prefix}county_metrics.json`),
    fetchJson<MemoryCenter[]>(`${prefix}memory_centers.json`),
    fetchJson<ScenarioCoefficients>(`${prefix}scenario_coefficients.json`),
    fetchJson<MetadataManifest>(`${prefix}metadata_manifest.json`),
  ])

  const fipsList = Object.keys(counties)
  return {
    topology,
    counties,
    fipsList,
    centers,
    coefficients,
    manifest,
  }
}
