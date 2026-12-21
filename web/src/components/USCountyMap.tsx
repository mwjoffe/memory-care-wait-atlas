import { useEffect, useMemo, useRef, useState } from 'react'
import { geoAlbersUsa, geoPath } from 'd3-geo'
import { zoom, zoomIdentity, type ZoomBehavior, type ZoomTransform } from 'd3-zoom'
import { select } from 'd3-selection'
import { feature, mesh } from 'topojson-client'
import type { Feature, Geometry } from 'geojson'
import type {
  ComputedCountyWait,
  CountyMetric,
  MapLayer,
  MemoryCenter,
  OverlayVisibility,
  ScenarioCoefficients,
  TravelRadius,
} from '../types/atlas'
import type { CountyTopoProperties, UsCountiesTopology } from '../data/loadAtlasData'
import {
  STATE_NAMES,
  formatCountyTitle,
  getDistanceColor,
  getDmtColor,
  getLayerBuckets,
  getWaitColor,
} from '../utils/formatters'

interface USCountyMapProps {
  topology: UsCountiesTopology
  counties: Record<string, CountyMetric>
  results: Record<string, ComputedCountyWait>
  centers: MemoryCenter[]
  benchmarks: ScenarioCoefficients['benchmarks']
  activeRadius: TravelRadius
  layer: MapLayer
  overlays: OverlayVisibility
  selectedFips: string | null
  onLayerChange: (layer: MapLayer) => void
  onOverlaysChange: (next: OverlayVisibility) => void
  onSelectCounty: (fips: string) => void
}

const VIEW_W = 975
const VIEW_H = 610

// Distinguished editorial cartographic pin pigments
const PIN_ADRC = '#1D3557'
const PIN_ADRC_P20 = '#3B5B85'
const PIN_GUIDE = '#2A6F68'
const PIN_GRECC = '#5E4368'

interface HoverState {
  fips: string
  x: number
  y: number
}

interface CenterHoverState {
  center: MemoryCenter
  x: number
  y: number
}

export function USCountyMap({
  topology,
  counties,
  results,
  centers,
  benchmarks,
  activeRadius,
  layer,
  overlays,
  selectedFips,
  onLayerChange,
  onOverlaysChange,
  onSelectCounty,
}: USCountyMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const zoomBehaviorRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null)
  const [transform, setTransform] = useState<ZoomTransform>(zoomIdentity)
  const [hover, setHover] = useState<HoverState | null>(null)
  const [centerHover, setCenterHover] = useState<CenterHoverState | null>(null)

  const { countyPaths, stateBorderPath, nationBorderPath, projectedCenters, centerCounts } =
    useMemo(() => {
      const countyGeo = feature(
        topology,
        topology.objects.counties,
      ) as unknown as GeoJSON.FeatureCollection<Geometry, CountyTopoProperties>

      const projection = geoAlbersUsa().fitExtent(
        [
          [22, 26],
          [VIEW_W - 22, VIEW_H - 26],
        ],
        countyGeo,
      )
      const pathGen = geoPath(projection)

      const paths: Array<{ fips: string; d: string; name: string }> = []
      for (const f of countyGeo.features as Array<
        Feature<Geometry, CountyTopoProperties>
      >) {
        const rawId = f.id ?? f.properties?.GEOID
        if (rawId == null) continue
        const fips = String(rawId).padStart(5, '0')
        const d = pathGen(f)
        if (!d) continue
        paths.push({
          fips,
          d,
          name: f.properties?.NAME || fips,
        })
      }

      const stateMesh = mesh(
        topology,
        topology.objects.counties,
        (a, b) => {
          const propsA = a.properties as CountyTopoProperties | undefined
          const propsB = b.properties as CountyTopoProperties | undefined
          const idA = String(a.id ?? propsA?.GEOID ?? '').padStart(5, '0')
          const idB = String(b.id ?? propsB?.GEOID ?? '').padStart(5, '0')
          return idA.slice(0, 2) !== idB.slice(0, 2)
        },
      )
      const outerMesh = mesh(topology, topology.objects.counties, (a, b) => a === b)

      const counts = { adrc: 0, guide: 0, grecc: 0 }
      const projCenters: Array<{ center: MemoryCenter; x: number; y: number }> = []
      for (const c of centers) {
        if (c.type === 'ADRC') counts.adrc++
        else if (c.type === 'GUIDE') counts.guide++
        else if (c.type === 'GRECC') counts.grecc++

        if (typeof c.lon !== 'number' || typeof c.lat !== 'number') continue
        const pt = projection([c.lon, c.lat])
        if (!pt) continue
        projCenters.push({ center: c, x: pt[0], y: pt[1] })
      }

      return {
        countyPaths: paths,
        stateBorderPath: pathGen(stateMesh) || '',
        nationBorderPath: pathGen(outerMesh) || '',
        projectedCenters: projCenters,
        centerCounts: counts,
      }
    }, [topology, centers])

  useEffect(() => {
    const svgEl = svgRef.current
    if (!svgEl) return
    const behavior = zoom<SVGSVGElement, unknown>()
      .scaleExtent([1, 10])
      .translateExtent([
        [-140, -90],
        [VIEW_W + 140, VIEW_H + 90],
      ])
      .on('zoom', (event) => {
        setTransform(event.transform)
      })
    zoomBehaviorRef.current = behavior
    const sel = select(svgEl)
    sel.call(behavior)
    return () => {
      sel.on('.zoom', null)
    }
  }, [])

  const handleZoomBy = (factor: number) => {
    const svgEl = svgRef.current
    const behavior = zoomBehaviorRef.current
    if (!svgEl || !behavior) return
    select(svgEl).call(behavior.scaleBy, factor)
  }

  const handleZoomReset = () => {
    const svgEl = svgRef.current
    const behavior = zoomBehaviorRef.current
    if (!svgEl || !behavior) return
    select(svgEl).call(behavior.transform, zoomIdentity)
  }

  const handlePointerMove = (e: React.MouseEvent, fips: string) => {
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect) return
    setCenterHover(null)
    setHover({
      fips,
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    })
  }

  const handleCenterMove = (e: React.MouseEvent, center: MemoryCenter) => {
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect) return
    setHover(null)
    setCenterHover({
      center,
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    })
  }

  const selectedPath = useMemo(() => {
    if (!selectedFips) return null
    return countyPaths.find((p) => p.fips === selectedFips) ?? null
  }, [countyPaths, selectedFips])

  // Responds dynamically to activeRadius via scenarioEngine's isDesert flag
  const desertPaths = useMemo(() => {
    if (layer !== 'wait') return []
    return countyPaths.filter((p) => Boolean(results[p.fips]?.isDesert))
  }, [countyPaths, results, layer])

  const buckets = getLayerBuckets(layer)
  const hoveredCounty = hover ? counties[hover.fips] : null
  const hoveredWait = hover ? results[hover.fips] : null

  const invScale = 1 / Math.sqrt(transform.k)
  const isZoomed =
    transform.k > 1.02 || Math.abs(transform.x) > 2 || Math.abs(transform.y) > 2

  return (
    <div
      ref={containerRef}
      className="relative flex-1 bg-[var(--bg-canvas)] overflow-hidden flex flex-col select-none min-h-[460px]"
    >
      {/* Top Floating Cartographic Controls (shifts cleanly left when dossier sheet is open) */}
      <div
        className={`absolute top-3 left-3 z-20 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 pointer-events-none transition-[right] duration-200 ${
          selectedFips
            ? 'right-3 lg:right-[386px] min-[1400px]:right-[410px]'
            : 'right-3'
        }`}
      >
        {/* Top-Left: Layer Segmented Pill */}
        <div className="pointer-events-auto inline-flex items-center bg-[var(--bg-panel)]/95 backdrop-blur-xs border border-[var(--border-strong)]/85 rounded-[6px] p-0.5 shadow-[0_1px_3px_rgba(22,21,20,0.06)] shrink-0">
          {(
            [
              { id: 'wait', label: 'Wait Time' },
              { id: 'distance', label: 'Travel Distance' },
              { id: 'dmt', label: 'DMT Readiness' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onLayerChange(tab.id)}
              className={`px-2 min-[1400px]:px-2.5 py-1 rounded-[4px] text-[11px] min-[1400px]:text-[11.5px] leading-tight whitespace-nowrap transition cursor-pointer ${
                layer === tab.id
                  ? 'bg-[var(--ink-primary)] text-[var(--ink-on-dark)] font-medium'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Top-Right: Dot-Only Overlay Toggles + Minimal Zoom */}
        <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
          <div className="inline-flex items-center bg-[var(--bg-panel)]/95 backdrop-blur-xs border border-[var(--border-strong)]/85 rounded-[6px] p-0.5 shadow-[0_1px_3px_rgba(22,21,20,0.06)] gap-0.5 text-[11px] whitespace-nowrap">
            <button
              type="button"
              onClick={() =>
                onOverlaysChange({ ...overlays, adrc: !overlays.adrc })
              }
              title="NIA Alzheimer’s Disease Research Centers (P30 & P20)"
              className={`inline-flex items-center gap-1.5 px-1.5 min-[1400px]:px-2 py-1 rounded-[4px] transition cursor-pointer ${
                overlays.adrc
                  ? 'bg-[var(--bg-subtle)] text-[var(--ink-primary)] font-medium'
                  : 'text-[var(--ink-tertiary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full inline-block transition-opacity ${
                  overlays.adrc ? 'opacity-100' : 'opacity-40'
                }`}
                style={{ backgroundColor: PIN_ADRC }}
              />
              <span>ADRCs</span>
              <span className="font-mono text-[10px] text-[var(--ink-tertiary)] font-tabular">
                {centerCounts.adrc}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                onOverlaysChange({ ...overlays, guide: !overlays.guide })
              }
              title="CMS GUIDE Model Participant Locations"
              className={`inline-flex items-center gap-1.5 px-1.5 min-[1400px]:px-2 py-1 rounded-[4px] transition cursor-pointer ${
                overlays.guide
                  ? 'bg-[var(--bg-subtle)] text-[var(--ink-primary)] font-medium'
                  : 'text-[var(--ink-tertiary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full inline-block transition-opacity ${
                  overlays.guide ? 'opacity-100' : 'opacity-40'
                }`}
                style={{ backgroundColor: PIN_GUIDE }}
              />
              <span>GUIDE</span>
              <span className="font-mono text-[10px] text-[var(--ink-tertiary)] font-tabular">
                {centerCounts.guide}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                onOverlaysChange({ ...overlays, grecc: !overlays.grecc })
              }
              title="VA Geriatric Research, Education & Clinical Centers (Veteran-only)"
              className={`inline-flex items-center gap-1.5 px-1.5 min-[1400px]:px-2 py-1 rounded-[4px] transition cursor-pointer ${
                overlays.grecc
                  ? 'bg-[var(--bg-subtle)] text-[var(--ink-primary)] font-medium'
                  : 'text-[var(--ink-tertiary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <span
                className={`w-[7px] h-[7px] rotate-45 inline-block transition-opacity ${
                  overlays.grecc ? 'opacity-100' : 'opacity-40'
                }`}
                style={{ backgroundColor: PIN_GRECC }}
              />
              <span>
                <span className="hidden min-[1400px]:inline">VA </span>GRECCs
              </span>
              <span className="font-mono text-[10px] text-[var(--ink-tertiary)] font-tabular">
                {centerCounts.grecc}
              </span>
            </button>
          </div>

          {/* Minimal + / − / Reset Zoom */}
          <div className="inline-flex items-center bg-[var(--bg-panel)]/95 backdrop-blur-xs border border-[var(--border-strong)]/85 rounded-[6px] p-0.5 shadow-[0_1px_3px_rgba(22,21,20,0.06)] font-mono text-xs">
            <button
              type="button"
              onClick={() => handleZoomBy(1.5)}
              className="w-6 h-6 flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] rounded-[4px] transition cursor-pointer"
              title="Zoom in"
              aria-label="Zoom in"
            >
              +
            </button>
            <button
              type="button"
              onClick={() => handleZoomBy(1 / 1.5)}
              className="w-6 h-6 flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] rounded-[4px] transition cursor-pointer"
              title="Zoom out"
              aria-label="Zoom out"
            >
              −
            </button>
            {isZoomed && (
              <button
                type="button"
                onClick={handleZoomReset}
                className="px-2 h-6 flex items-center justify-center font-sans text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] rounded-[4px] border-l border-[var(--border-hairline)] ml-0.5 transition cursor-pointer"
                title="Reset map zoom"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main SVG Choropleth */}
      <svg
        ref={svgRef}
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        className="w-full h-full flex-1 cursor-grab active:cursor-grabbing"
        onMouseLeave={() => {
          setHover(null)
          setCenterHover(null)
        }}
      >
        <defs>
          {/* Dual-thread intaglio hatching for Access Deserts (legible on both pale sand and deep oxblood) */}
          <pattern
            id="desert-hatch"
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="6"
              stroke="#161514"
              strokeWidth="0.95"
              strokeOpacity="0.24"
            />
            <line
              x1="1.15"
              y1="0"
              x2="1.15"
              y2="6"
              stroke="#FCFBF8"
              strokeWidth="0.85"
              strokeOpacity="0.36"
            />
          </pattern>
        </defs>

        <g transform={transform.toString()}>
          {/* County Polygons */}
          <g>
            {countyPaths.map(({ fips, d }) => {
              const c = counties[fips]
              const r = results[fips]
              let fill = '#EAE6DD'
              if (c && r) {
                if (layer === 'wait') {
                  fill = getWaitColor(r.p50)
                } else if (layer === 'distance') {
                  fill = getDistanceColor(c.dist.nearest_spec_mi)
                } else {
                  fill = getDmtColor(c.infra.dmt_ready)
                }
              }
              return (
                <path
                  key={fips}
                  d={d}
                  fill={fill}
                  stroke="#FCFBF8"
                  strokeWidth={0.34 * invScale}
                  strokeLinejoin="round"
                  className="transition-colors duration-150 cursor-pointer"
                  onMouseMove={(e) => handlePointerMove(e, fips)}
                  onClick={() => {
                    if (counties[fips]) onSelectCounty(fips)
                  }}
                />
              )
            })}
          </g>

          {/* Engraved Access Desert Hatching Layer */}
          {layer === 'wait' && desertPaths.length > 0 && (
            <g pointerEvents="none">
              {desertPaths.map(({ fips, d }) => (
                <path
                  key={`hatch-${fips}`}
                  d={d}
                  fill="url(#desert-hatch)"
                  stroke="none"
                />
              ))}
            </g>
          )}

          {/* Interior State & National Borders */}
          <path
            d={stateBorderPath}
            fill="none"
            stroke="#645E55"
            strokeWidth={0.85 * invScale}
            strokeOpacity={0.62}
            pointerEvents="none"
          />
          <path
            d={nationBorderPath}
            fill="none"
            stroke="#5C5852"
            strokeWidth={0.85 * invScale}
            strokeOpacity={0.72}
            pointerEvents="none"
          />

          {/* Selected County Dual-Pass Casing Highlight (ivory halo + charcoal ink) */}
          {selectedPath && (
            <g pointerEvents="none">
              <path
                d={selectedPath.d}
                fill="none"
                stroke="#FCFBF8"
                strokeWidth={3.4 * invScale}
                strokeLinejoin="round"
              />
              <path
                d={selectedPath.d}
                fill="none"
                stroke="#161514"
                strokeWidth={1.9 * invScale}
                strokeLinejoin="round"
              />
            </g>
          )}

          {/* Hovered County Outline */}
          {hover &&
            hover.fips !== selectedFips &&
            (() => {
              const hp = countyPaths.find((p) => p.fips === hover.fips)
              if (!hp) return null
              return (
                <g pointerEvents="none">
                  <path
                    d={hp.d}
                    fill="none"
                    stroke="#FCFBF8"
                    strokeWidth={2.2 * invScale}
                    strokeOpacity={0.85}
                    strokeLinejoin="round"
                  />
                  <path
                    d={hp.d}
                    fill="none"
                    stroke="#161514"
                    strokeWidth={1.15 * invScale}
                    strokeOpacity={0.9}
                    strokeLinejoin="round"
                  />
                </g>
              )
            })()}

          {/* CMS GUIDE Sites Overlay */}
          {overlays.guide && (
            <g>
              {projectedCenters
                .filter((p) => p.center.type === 'GUIDE')
                .map(({ center, x, y }) => (
                  <circle
                    key={`guide-${center.id}`}
                    cx={x}
                    cy={y}
                    r={2.35 * invScale}
                    fill={PIN_GUIDE}
                    fillOpacity={0.82}
                    stroke="#FCFBF8"
                    strokeWidth={0.65 * invScale}
                    className="cursor-pointer"
                    onMouseMove={(e) => handleCenterMove(e, center)}
                    onClick={() => {
                      if (center.fips && counties[center.fips]) {
                        onSelectCounty(center.fips)
                      }
                    }}
                  />
                ))}
            </g>
          )}

          {/* VA GRECCs Overlay */}
          {overlays.grecc && (
            <g>
              {projectedCenters
                .filter((p) => p.center.type === 'GRECC')
                .map(({ center, x, y }) => {
                  const s = 4.1 * invScale
                  return (
                    <rect
                      key={`grecc-${center.id}`}
                      x={x - s / 2}
                      y={y - s / 2}
                      width={s}
                      height={s}
                      transform={`rotate(45 ${x} ${y})`}
                      fill={PIN_GRECC}
                      stroke="#FCFBF8"
                      strokeWidth={0.9 * invScale}
                      className="cursor-pointer"
                      onMouseMove={(e) => handleCenterMove(e, center)}
                      onClick={() => {
                        if (center.fips && counties[center.fips]) {
                          onSelectCounty(center.fips)
                        }
                      }}
                    />
                  )
                })}
            </g>
          )}

          {/* NIA ADRCs Overlay */}
          {overlays.adrc && (
            <g>
              {projectedCenters
                .filter((p) => p.center.type === 'ADRC')
                .map(({ center, x, y }) => (
                  <circle
                    key={`adrc-${center.id}`}
                    cx={x}
                    cy={y}
                    r={(center.sub_type === 'P20' ? 3.6 : 4.4) * invScale}
                    fill={center.sub_type === 'P20' ? PIN_ADRC_P20 : PIN_ADRC}
                    stroke="#FCFBF8"
                    strokeWidth={1.2 * invScale}
                    className="cursor-pointer"
                    onMouseMove={(e) => handleCenterMove(e, center)}
                    onClick={() => {
                      if (center.fips && counties[center.fips]) {
                        onSelectCounty(center.fips)
                      }
                    }}
                  />
                ))}
            </g>
          )}
        </g>
      </svg>

      {/* Bottom-Left Refined Cartographic Legend Bar */}
      <div className="absolute bottom-3 left-3 z-20 pointer-events-none">
        <div className="pointer-events-auto bg-[var(--bg-panel)]/95 backdrop-blur-xs border border-[var(--border-strong)]/85 rounded-[6px] px-3.5 py-2.5 shadow-[0_1px_4px_rgba(22,21,20,0.06)]">
          <div className="flex flex-wrap items-baseline justify-between gap-4 mb-2">
            <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[var(--ink-primary)]">
              {layer === 'wait'
                ? 'Projected Median Wait (Days)'
                : layer === 'distance'
                  ? 'Distance to Nearest Specialist (Miles)'
                  : 'DMT Diagnostic Readiness (0–100)'}
            </span>
            {layer === 'wait' && (
              <span className="font-mono text-[9.5px] text-[var(--ink-secondary)] font-tabular">
                {benchmarks.statutory_timely_access_days}d statutory · {Math.round(benchmarks.knox_overall_mean)}d U.S. mean
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div>
              {/* Continuous 5px pigment bar */}
              <div className="flex h-[5px] rounded-[1px] overflow-hidden ring-1 ring-[#161514]/12">
                {buckets.map((b, i) => (
                  <div
                    key={b.label}
                    className={`w-11 sm:w-12 h-full ${
                      i > 0 ? 'border-l border-[#161514]/12' : ''
                    }`}
                    style={{ backgroundColor: b.color }}
                  />
                ))}
              </div>
              {/* Aligned tick labels */}
              <div className="flex mt-1">
                {buckets.map((b) => (
                  <span
                    key={b.label}
                    className="w-11 sm:w-12 text-center font-mono text-[9.5px] text-[var(--ink-secondary)] font-tabular leading-none"
                  >
                    {b.label}
                  </span>
                ))}
              </div>
            </div>

            {layer === 'wait' && (
              <div className="flex items-center gap-2 pl-3 border-l border-[var(--border-hairline)]">
                <svg
                  width="18"
                  height="11"
                  className="rounded-[1px] ring-1 ring-[#161514]/25 shrink-0"
                >
                  <rect x="0" y="0" width="9" height="11" fill="#E4BE82" />
                  <rect x="9" y="0" width="9" height="11" fill="#6E221D" />
                  <rect width="18" height="11" fill="url(#desert-hatch)" />
                </svg>
                <span className="text-[10px] text-[var(--ink-secondary)] leading-none">
                  Access desert (&gt;{activeRadius} mi)
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Sharp Editorial County Hover Card */}
      {hover && hoveredCounty && hoveredWait && (
        <div
          className="pointer-events-none absolute z-30 bg-[#161514]/96 text-[#FCFBF8] rounded-[6px] px-3 py-2.5 shadow-[0_10px_24px_-4px_rgba(22,21,20,0.35)] border border-white/10 w-56 text-xs"
          style={{
            left: Math.min(
              hover.x + 16,
              (containerRef.current?.clientWidth ?? 800) - 240,
            ),
            top: Math.max(
              12,
              Math.min(
                hover.y - 12,
                (containerRef.current?.clientHeight ?? 600) - 140,
              ),
            ),
          }}
        >
          <div className="font-mono text-[9.5px] uppercase tracking-[0.07em] text-[#A39D92]">
            {STATE_NAMES[hoveredCounty.st] || hoveredCounty.st} · FIPS {hover.fips}
          </div>
          <div className="font-editorial text-[15px] font-medium text-[#FCFBF8] leading-snug mt-0.5">
            {formatCountyTitle(hoveredCounty.n, hoveredCounty.st)}
          </div>

          <div className="mt-2 pt-2 border-t border-white/12 grid grid-cols-2 gap-2 font-tabular">
            <div>
              <div className="text-[9.5px] uppercase tracking-[0.06em] text-[#A39D92]">
                Median Wait
              </div>
              <div className="font-editorial text-[16px] font-medium text-[#FCFBF8] leading-tight mt-0.5">
                {hoveredWait.p50} days
              </div>
              <div className="font-mono text-[10px] text-[#A39D92]">
                IQR {hoveredWait.p25}–{hoveredWait.p75}d
              </div>
            </div>
            <div>
              <div className="text-[9.5px] uppercase tracking-[0.06em] text-[#A39D92]">
                Specialist
              </div>
              <div className="font-editorial text-[16px] font-medium text-[#FCFBF8] leading-tight mt-0.5">
                {Math.round(hoveredCounty.dist.nearest_spec_mi)} mi
              </div>
              <div className="font-mono text-[10px] text-[#A39D92]">
                ~{Math.round(hoveredCounty.dist.drive_min)} min
              </div>
            </div>
          </div>

          {hoveredWait.isDesert && (
            <div className="mt-2 pt-1.5 border-t border-white/12 font-mono text-[10px] text-[#E4BE82]">
              Access desert (&gt;{activeRadius} mi)
            </div>
          )}
        </div>
      )}

      {/* Center Pin Hover Card */}
      {centerHover && (
        <div
          className="pointer-events-none absolute z-30 bg-[#161514]/96 text-[#FCFBF8] rounded-[6px] px-3 py-2 shadow-[0_10px_24px_-4px_rgba(22,21,20,0.35)] border border-white/10 max-w-[250px] text-xs"
          style={{
            left: Math.min(
              centerHover.x + 14,
              (containerRef.current?.clientWidth ?? 800) - 260,
            ),
            top: Math.max(12, centerHover.y - 12),
          }}
        >
          <div className="font-mono text-[9.5px] uppercase tracking-[0.07em] text-[#A39D92]">
            {centerHover.center.type}
            {centerHover.center.sub_type ? ` ${centerHover.center.sub_type}` : ''}
            {centerHover.center.telehealth ? ' · Telehealth' : ''}
          </div>
          <div className="font-medium text-[12.5px] text-[#FCFBF8] leading-snug mt-0.5">
            {centerHover.center.name}
          </div>
          <div className="text-[11px] text-[#A39D92] mt-0.5">
            {centerHover.center.city}, {centerHover.center.state}
          </div>
        </div>
      )}
    </div>
  )
}
