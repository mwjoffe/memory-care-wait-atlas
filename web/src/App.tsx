import { useEffect, useMemo, useState } from 'react'
import { loadAtlasData, type AtlasDataset } from './data/loadAtlasData'
import { computeAllCounties } from './model/scenarioEngine'
import {
  DEFAULT_SCENARIO,
  type MapLayer,
  type OverlayVisibility,
  type ScenarioState,
} from './types/atlas'
import { HeaderKpiBar } from './components/HeaderKpiBar'
import { ScenarioControls } from './components/ScenarioControls'
import { USCountyMap } from './components/USCountyMap'
import { CountyDrawer } from './components/CountyDrawer'
import { MethodologyModal } from './components/MethodologyModal'
import { PaperView } from './components/PaperView'

function readInitialView(): 'atlas' | 'paper' {
  if (typeof window === 'undefined') return 'atlas'
  return window.location.hash === '#paper' ? 'paper' : 'atlas'
}

export default function App() {
  const [data, setData] = useState<AtlasDataset | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [scenario, setScenario] = useState<ScenarioState>(DEFAULT_SCENARIO)
  const [layer, setLayer] = useState<MapLayer>('wait')
  const [overlays, setOverlays] = useState<OverlayVisibility>({
    adrc: true,
    guide: false,
    grecc: false,
  })
  const [selectedFips, setSelectedFips] = useState<string | null>(null)
  const [methodologyOpen, setMethodologyOpen] = useState(false)
  const [mobileControlsOpen, setMobileControlsOpen] = useState(false)
  const [activeView, setActiveView] = useState<'atlas' | 'paper'>(readInitialView)

  useEffect(() => {
    const onHashChange = () => {
      setActiveView(window.location.hash === '#paper' ? 'paper' : 'atlas')
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  const handleViewChange = (next: 'atlas' | 'paper') => {
    setActiveView(next)
    if (typeof window !== 'undefined') {
      if (next === 'paper') {
        window.history.replaceState(null, '', '#paper')
      } else if (window.location.hash === '#paper') {
        window.history.replaceState(null, '', window.location.pathname + window.location.search)
      }
    }
  }

  useEffect(() => {
    let active = true
    loadAtlasData()
      .then((dataset) => {
        if (active) setData(dataset)
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : String(err))
        }
      })
    return () => {
      active = false
    }
  }, [])

  // Baseline weighted median computed once for scenario delta readout
  const baselineMedian = useMemo(() => {
    if (!data) return 0
    return computeAllCounties(
      data.counties,
      data.fipsList,
      DEFAULT_SCENARIO,
      data.coefficients,
    ).kpis.weightedMedianWait
  }, [data])

  // Live scenario recomputation across all ~3,144 counties
  const { results, kpis } = useMemo(() => {
    if (!data) {
      return {
        results: {},
        kpis: {
          weightedMedianWait: 0,
          weightedMeanWait: 0,
          countiesOver180: 0,
          countiesOver180Pct: 0,
          pop65Over180: 0,
          desertCounties: 0,
          desertCountiesPct: 0,
          desertPop65: 0,
          desertPop65Pct: 0,
          totalCounties: 0,
          totalPop65: 0,
          computeMs: 0,
        },
      }
    }
    return computeAllCounties(
      data.counties,
      data.fipsList,
      scenario,
      data.coefficients,
    )
  }, [data, scenario])

  if (error) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[var(--bg-panel)] border border-[var(--border-strong)] rounded-[6px] p-6">
          <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--accent-terracotta)]">
            Data Load Error
          </div>
          <h1 className="font-editorial text-xl font-medium text-[var(--ink-primary)] mt-1">
            Unable to Load Atlas Artifacts
          </h1>
          <p className="text-xs text-[var(--ink-secondary)] mt-2 leading-relaxed">{error}</p>
          <p className="text-[11px] text-[var(--ink-tertiary)] mt-3 pt-3 border-t border-[var(--border-hairline)]">
            Verify static data files exist in <code className="font-mono">web/public/data/</code>.
          </p>
        </div>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] flex flex-col items-center justify-center p-6">
        <div className="text-center max-w-sm">
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-tertiary)]">
            Preparing Cartography
          </div>
          <div className="font-editorial text-2xl font-medium text-[var(--ink-primary)] mt-1.5">
            Memory Care Wait-Time Atlas
          </div>
          <div className="h-px w-16 bg-[var(--border-strong)] mx-auto my-3" />
          <div className="text-xs text-[var(--ink-secondary)]">
            Loading 3,144 county boundaries &amp; CMS specialist capacity…
          </div>
        </div>
      </div>
    )
  }

  const selectedCounty = selectedFips ? data.counties[selectedFips] : null
  const selectedResult = selectedFips ? results[selectedFips] : null

  return (
    <div className="app-shell h-screen w-screen overflow-hidden flex flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <HeaderKpiBar
        counties={data.counties}
        fipsList={data.fipsList}
        kpis={kpis}
        baselineMedian={baselineMedian}
        benchmarks={data.coefficients.benchmarks}
        activeRadius={scenario.radius}
        activeView={activeView}
        onChangeView={handleViewChange}
        onSelectCounty={(fips) => {
          setSelectedFips(fips)
          if (activeView !== 'atlas') handleViewChange('atlas')
        }}
        onOpenMethodology={() => setMethodologyOpen(true)}
      />

      {activeView === 'paper' ? (
        <PaperView
          onBackToAtlas={() => handleViewChange('atlas')}
          onInspectCounty={(fips) => {
            setSelectedFips(fips)
            handleViewChange('atlas')
          }}
        />
      ) : (
        <>
          {/* Mobile Scenario Drawer Toggle */}
          <div className="lg:hidden px-4 py-2 bg-[var(--bg-panel)] border-b border-[var(--border-hairline)] flex items-center justify-between">
            <button
              type="button"
              onClick={() => setMobileControlsOpen((v) => !v)}
              className="text-xs font-medium text-[var(--ink-primary)] px-2.5 py-1 rounded-[4px] border border-[var(--border-strong)] bg-[var(--bg-canvas)]"
            >
              {mobileControlsOpen ? 'Hide Parameters' : 'Scenario Parameters'}
            </button>
            <span className="text-[11px] text-[var(--ink-tertiary)] font-mono">
              {scenario.radius} mi · {scenario.dmtScenario.replace('_', ' ')}
            </span>
          </div>

          {/* Main Workspace */}
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden relative">
            {/* Left Scenario Rail */}
            <div
              className={`${
                mobileControlsOpen ? 'block' : 'hidden'
              } lg:flex shrink-0 max-h-[55vh] lg:max-h-none overflow-y-auto lg:overflow-hidden`}
            >
              <ScenarioControls
                scenario={scenario}
                coefficients={data.coefficients}
                onChange={setScenario}
              />
            </div>

            {/* Expansive Cartographic Canvas */}
            <USCountyMap
              topology={data.topology}
              counties={data.counties}
              results={results}
              centers={data.centers}
              benchmarks={data.coefficients.benchmarks}
              activeRadius={scenario.radius}
              layer={layer}
              overlays={overlays}
              selectedFips={selectedFips}
              onLayerChange={setLayer}
              onOverlaysChange={setOverlays}
              onSelectCounty={(fips) => setSelectedFips(fips)}
            />

            {/* Floating Editorial County Dossier */}
            {selectedFips && selectedCounty && selectedResult && (
              <CountyDrawer
                fips={selectedFips}
                county={selectedCounty}
                computed={selectedResult}
                centers={data.centers}
                scenario={scenario}
                coefficients={data.coefficients}
                methodologyOpen={methodologyOpen}
                onClose={() => setSelectedFips(null)}
              />
            )}
          </div>
        </>
      )}

      {/* Editorial Methodology & Data Provenance Sheet */}
      {methodologyOpen && (
        <MethodologyModal
          manifest={data.manifest}
          benchmarks={data.coefficients.benchmarks}
          onClose={() => setMethodologyOpen(false)}
        />
      )}
    </div>
  )
}
