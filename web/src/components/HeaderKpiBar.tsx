import { useEffect, useMemo, useRef, useState } from 'react'
import type {
  CountyMetric,
  NationalKpis,
  ScenarioCoefficients,
  TravelRadius,
} from '../types/atlas'
import {
  CONFIDENCE_META,
  STATE_NAMES,
  fmtCompact,
  fmtNumber,
  formatCountyTitle,
} from '../utils/formatters'

interface HeaderKpiBarProps {
  counties: Record<string, CountyMetric>
  fipsList: string[]
  kpis: NationalKpis
  baselineMedian: number
  benchmarks: ScenarioCoefficients['benchmarks']
  activeRadius: TravelRadius
  activeView: 'atlas' | 'paper'
  onChangeView: (view: 'atlas' | 'paper') => void
  onSelectCounty: (fips: string) => void
  onOpenMethodology: () => void
}

export function HeaderKpiBar({
  counties,
  fipsList,
  kpis,
  baselineMedian,
  benchmarks,
  activeRadius,
  activeView,
  onChangeView,
  onSelectCounty,
  onOpenMethodology,
}: HeaderKpiBarProps) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [focused, setFocused] = useState(false)
  const [activeIdx, setActiveIdx] = useState(0)
  const boxRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [])

  // Keyboard shortcut: '/' or Cmd/Ctrl+K focuses county search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        inputRef.current?.focus()
        setOpen(true)
        return
      }
      if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const tag = (e.target as HTMLElement | null)?.tagName
        if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement | null)?.isContentEditable) {
          return
        }
        e.preventDefault()
        inputRef.current?.focus()
        setOpen(true)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    const tokens = q.split(/\s+/).filter(Boolean)
    const scored: Array<{ fips: string; c: CountyMetric; score: number }> = []

    for (let i = 0; i < fipsList.length; i++) {
      const fips = fipsList[i]
      const c = counties[fips]
      const nameLower = c.n.toLowerCase()
      const stLower = c.st.toLowerCase()
      const stateFullLower = (STATE_NAMES[c.st] || '').toLowerCase()

      if (fips === q) {
        scored.push({ fips, c, score: 1000 })
        continue
      }
      if (fips.startsWith(q)) {
        scored.push({ fips, c, score: 800 })
        continue
      }
      if (nameLower.startsWith(q)) {
        scored.push({ fips, c, score: 700 + Math.min(c.p65 / 10000, 50) })
        continue
      }
      if (stLower === q || stateFullLower === q) {
        scored.push({ fips, c, score: 500 + Math.min(c.p65 / 10000, 50) })
        continue
      }
      let allMatch = true
      for (const tok of tokens) {
        if (
          !nameLower.includes(tok) &&
          !fips.includes(tok) &&
          !stateFullLower.includes(tok)
        ) {
          allMatch = false
          break
        }
      }
      if (allMatch) {
        scored.push({ fips, c, score: 300 + Math.min(c.p65 / 10000, 50) })
      }
    }

    scored.sort((a, b) => b.score - a.score)
    return scored.slice(0, 8)
  }, [query, counties, fipsList])

  const handlePick = (fips: string) => {
    onSelectCounty(fips)
    setQuery('')
    setOpen(false)
    inputRef.current?.blur()
  }

  const medianDelta = kpis.weightedMedianWait - baselineMedian
  const statutoryDays = benchmarks.statutory_timely_access_days
  const statutoryRatio =
    statutoryDays > 0 ? (kpis.weightedMedianWait / statutoryDays).toFixed(1) : '—'

  return (
    <header className="print-hidden relative bg-[var(--bg-panel)] border-b border-[var(--border-hairline)] shrink-0 z-40">
      <div className="px-4 2xl:px-5 h-auto py-2.5 lg:py-0 lg:h-[58px] flex flex-wrap lg:flex-nowrap items-center justify-between gap-2.5 min-[1400px]:gap-4 2xl:gap-5">
        {/* Left: Editorial Masthead Title */}
        <div className="min-w-0 shrink">
          <button
            type="button"
            onClick={() => onChangeView('atlas')}
            className="text-left group cursor-pointer block max-w-full"
            title="Return to Interactive Atlas"
          >
            <h1 className="font-editorial text-[18px] min-[1400px]:text-[20px] font-medium tracking-[-0.015em] text-[var(--ink-primary)] group-hover:text-[var(--accent-terracotta)] transition-colors leading-none whitespace-nowrap">
              Memory Care Wait-Time Atlas
            </h1>
            <p className="text-[11px] text-[var(--ink-secondary)] leading-none mt-1.5 truncate">
              Projected wait for an initial specialist evaluation across {fmtNumber(kpis.totalCounties)} U.S. counties
            </p>
          </button>
        </div>

        {/* Center: Inline Typographic Metrics separated by 1px vertical hairlines */}
        <div className="hidden lg:flex items-center shrink-0">
          <div className="h-7 w-px bg-[var(--border-hairline)] mr-2.5 min-[1400px]:mr-4 2xl:mr-5" />

          {/* Metric 1: U.S. Median */}
          <div className="whitespace-nowrap">
            <div className="text-[9.5px] font-semibold uppercase tracking-[0.09em] text-[var(--ink-tertiary)] leading-none">
              U.S. Median
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="font-editorial text-[16px] min-[1400px]:text-[17px] font-medium text-[var(--ink-primary)] font-tabular leading-none">
                {kpis.weightedMedianWait} days
              </span>
              {medianDelta !== 0 && (
                <span
                  className={`font-mono text-[10.5px] font-medium font-tabular leading-none ${
                    medianDelta > 0
                      ? 'text-[var(--accent-terracotta)]'
                      : 'text-[var(--accent-sage)]'
                  }`}
                >
                  {medianDelta > 0 ? `+${medianDelta}d` : `${medianDelta}d`}
                </span>
              )}
              <span className="text-[10.5px] text-[var(--ink-tertiary)] font-tabular leading-none">
                ({statutoryRatio}× {statutoryDays}d<span className="hidden min-[1400px]:inline"> standard</span>)
              </span>
            </div>
          </div>

          <div className="h-7 w-px bg-[var(--border-hairline)] mx-2.5 min-[1400px]:mx-4 2xl:mx-5" />

          {/* Metric 2: Over 6 Months */}
          <div className="whitespace-nowrap">
            <div className="text-[9.5px] font-semibold uppercase tracking-[0.09em] text-[var(--ink-tertiary)] leading-none">
              Over 6 Months
            </div>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="font-editorial text-[16px] min-[1400px]:text-[17px] font-medium text-[var(--ink-primary)] font-tabular leading-none">
                {fmtNumber(kpis.countiesOver180)}
              </span>
              <span className="text-[11px] text-[var(--ink-secondary)] leading-none">
                counties
              </span>
            </div>
          </div>

          <div className="h-7 w-px bg-[var(--border-hairline)] mx-2.5 min-[1400px]:mx-4 2xl:mx-5" />

          {/* Metric 3: Access Deserts */}
          <div
            className="whitespace-nowrap"
            title={`Counties with zero dementia-active specialists within ${activeRadius} miles`}
          >
            <div className="text-[9.5px] font-semibold uppercase tracking-[0.09em] text-[var(--ink-tertiary)] leading-none">
              Access Deserts{activeRadius !== 90 ? ` (>${activeRadius} mi)` : ''}
            </div>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="font-editorial text-[16px] min-[1400px]:text-[17px] font-medium text-[var(--ink-primary)] font-tabular leading-none">
                {fmtNumber(kpis.desertCounties)}
              </span>
              <span className="text-[11px] text-[var(--ink-secondary)] leading-none">
                counties
              </span>
              <span className="text-[10.5px] text-[var(--ink-tertiary)] font-tabular leading-none ml-0.5">
                ({fmtCompact(kpis.desertPop65)} 65+)
              </span>
            </div>
          </div>
        </div>

        {/* Right: Search + Header Menu (Atlas / Paper / Methodology) */}
        <div className="flex items-center gap-1.5 min-[1400px]:gap-2 shrink-0 w-full sm:w-auto justify-end">
          <div ref={boxRef} className="relative flex-1 sm:flex-initial sm:w-38 min-[1400px]:w-48 2xl:w-56">
            <svg
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
              className="w-3.5 h-3.5 text-[var(--ink-tertiary)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            >
              <circle cx="7" cy="7" r="4.75" stroke="currentColor" strokeWidth="1.35" />
              <path d="M10.5 10.5L13.75 13.75" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
            </svg>
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setOpen(true)
                setActiveIdx(0)
              }}
              onFocus={() => {
                setFocused(true)
                setOpen(true)
              }}
              onBlur={() => setFocused(false)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation()
                  setOpen(false)
                  inputRef.current?.blur()
                  return
                }
                if (!open || matches.length === 0) return
                if (e.key === 'ArrowDown') {
                  e.preventDefault()
                  setActiveIdx((i) => Math.min(i + 1, matches.length - 1))
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault()
                  setActiveIdx((i) => Math.max(i - 1, 0))
                } else if (e.key === 'Enter') {
                  e.preventDefault()
                  handlePick(matches[activeIdx].fips)
                }
              }}
              placeholder="Find county or FIPS…"
              className="w-full h-8 pl-8 pr-7 text-[12px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-[5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-tertiary)] focus:outline-none focus:bg-[var(--bg-panel)] focus:border-[var(--border-strong)] transition"
              aria-label="Search U.S. counties"
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery('')
                  setOpen(false)
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--ink-tertiary)] hover:text-[var(--ink-primary)] text-xs leading-none px-0.5 cursor-pointer"
                aria-label="Clear search"
              >
                ×
              </button>
            ) : (
              !focused && (
                <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 font-mono text-[10px] text-[var(--ink-tertiary)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] rounded-[3px] px-1 leading-[15px]">
                  /
                </kbd>
              )
            )}

            {open && query.trim().length > 0 && (
              <div className="absolute right-0 left-0 sm:left-auto sm:w-72 mt-1.5 bg-[var(--bg-panel)] border border-[var(--border-strong)] rounded-[6px] shadow-[0_12px_28px_-6px_rgba(22,21,20,0.18)] overflow-hidden z-50">
                {matches.length === 0 ? (
                  <div className="px-3 py-2.5 text-[11.5px] text-[var(--ink-secondary)]">
                    No county matching &ldquo;{query}&rdquo;
                  </div>
                ) : (
                  <ul className="max-h-64 overflow-y-auto divide-y divide-[var(--border-hairline)]">
                    {matches.map(({ fips, c }, idx) => {
                      const meta = CONFIDENCE_META[c.conf]
                      return (
                        <li key={fips}>
                          <button
                            type="button"
                            onMouseEnter={() => setActiveIdx(idx)}
                            onClick={() => handlePick(fips)}
                            className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 text-xs transition cursor-pointer ${
                              idx === activeIdx
                                ? 'bg-[var(--bg-subtle)] text-[var(--ink-primary)]'
                                : 'text-[var(--ink-primary)] hover:bg-[var(--bg-canvas)]'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="font-medium truncate">
                                {formatCountyTitle(c.n, c.st)}, {c.st}
                              </div>
                              <div className="text-[10.5px] text-[var(--ink-tertiary)] font-mono">
                                FIPS {fips} · {fmtCompact(c.p65)} 65+
                              </div>
                            </div>
                            <span className="shrink-0 inline-flex items-center gap-1.5 font-mono text-[10px] text-[var(--ink-secondary)]">
                              <span
                                className="w-1.5 h-1.5 rounded-full"
                                style={{ backgroundColor: meta.dotColor }}
                              />
                              {meta.shortLabel}
                            </span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>

          <nav aria-label="Header navigation" className="flex items-center gap-1 shrink-0">
            <a
              href="#paper"
              onClick={(e) => {
                e.preventDefault()
                onChangeView(activeView === 'paper' ? 'atlas' : 'paper')
              }}
              aria-current={activeView === 'paper' ? 'page' : undefined}
              className={`h-8 px-2.5 inline-flex items-center rounded-[5px] text-[12px] font-medium border transition shrink-0 cursor-pointer ${
                activeView === 'paper'
                  ? 'bg-[var(--ink-primary)] text-[var(--ink-on-dark)] border-[var(--ink-primary)]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] border-transparent hover:border-[var(--border-hairline)]'
              }`}
            >
              Paper
            </a>

            <button
              type="button"
              onClick={onOpenMethodology}
              className="h-8 px-2.5 rounded-[5px] text-[12px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] border border-transparent hover:border-[var(--border-hairline)] transition shrink-0 cursor-pointer"
            >
              Methodology
            </button>
          </nav>
        </div>
      </div>
    </header>
  )
}
