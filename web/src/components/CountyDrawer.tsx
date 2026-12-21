import { useEffect, useState } from 'react'
import type {
  ComputedCountyWait,
  CountyMetric,
  MemoryCenter,
  ScenarioCoefficients,
  ScenarioState,
} from '../types/atlas'
import {
  CONFIDENCE_META,
  NCHS_LABELS,
  STATE_NAMES,
  fmtNumber,
  fmtPct,
  formatConfidenceDetail,
  formatCountyTitle,
  haversineMiles,
} from '../utils/formatters'

interface CountyDrawerProps {
  fips: string
  county: CountyMetric
  computed: ComputedCountyWait
  centers: MemoryCenter[]
  scenario: ScenarioState
  coefficients: ScenarioCoefficients
  methodologyOpen: boolean
  onClose: () => void
}

export function CountyDrawer({
  fips,
  county,
  computed,
  centers,
  scenario,
  coefficients,
  methodologyOpen,
  onClose,
}: CountyDrawerProps) {
  const [auditOpen, setAuditOpen] = useState(false)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !methodologyOpen) {
        const tag = (e.target as HTMLElement | null)?.tagName
        if (tag === 'INPUT' || tag === 'TEXTAREA') return
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [methodologyOpen, onClose])

  const confMeta = CONFIDENCE_META[county.conf]
  const statutory = coefficients.benchmarks.statutory_timely_access_days
  const knox = Math.round(coefficients.benchmarks.knox_overall_mean)

  // Scale for precision bullet / range chart
  const barMax = Math.max(240, Math.ceil((computed.p75 * 1.15) / 10) * 10, knox * 1.3)
  const posPct = (val: number) => Math.min(100, Math.max(0, (val / barMax) * 100))

  const pos21 = posPct(statutory)
  const pos125 = posPct(knox)
  const posP25 = posPct(computed.p25)
  const posP50 = posPct(computed.p50)
  const posP75 = posPct(computed.p75)
  // Collision guard: merge inline benchmark header when 21d and 125d sit within <25% of track width
  const benchmarksClose = pos125 - pos21 < 25

  const supplyRows = [
    {
      label: 'Behavioral Neuro & ADRC',
      local: county.sup.t1,
      catchment: county.catch_sup.t1,
    },
    {
      label: 'Memory-Active Neurology',
      local: county.sup.t2a,
      catchment: county.catch_sup.t2a,
    },
    {
      label: 'General Neurology',
      local: county.sup.t2b,
      catchment: county.catch_sup.t2b,
    },
    {
      label: 'Geriatrics & Gero-Psych',
      local: county.sup.t3,
      catchment: county.catch_sup.t3,
    },
    {
      label: 'Clinical Neuropsychology',
      local: county.sup.np_psy,
      catchment: county.catch_sup.np_psy,
    },
  ]

  const nearestCenters = (county.nearest_centers || [])
    .map((idx) => centers[idx])
    .filter((c): c is MemoryCenter => Boolean(c))
    .slice(0, 3)

  const stateName = (STATE_NAMES[county.st] || county.st).toUpperCase()
  const urbanLabel = (NCHS_LABELS[county.u] || `NCHS ${county.u}`).toUpperCase()
  const cleanTitle = formatCountyTitle(county.n, county.st)
  const confDetail = formatConfidenceDetail(
    county.conf_reason,
    county.ma_pct,
    county.dist.nearest_spec_mi,
  )

  return (
    <aside className="fixed inset-x-0 bottom-0 max-h-[78vh] lg:max-h-none lg:absolute lg:inset-auto lg:top-3 lg:right-3 lg:bottom-3 lg:w-[362px] min-[1400px]:w-[386px] bg-[var(--bg-panel)] border-t lg:border border-[var(--border-strong)] lg:rounded-[7px] shadow-[0_14px_38px_-10px_rgba(22,21,20,0.2)] flex flex-col overflow-hidden z-30">
      {/* Editorial Dossier Header */}
      <div className="px-5 pt-4 pb-3 border-b border-[var(--border-hairline)] bg-[var(--bg-panel)] flex items-start justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <div className="font-mono text-[9.5px] uppercase tracking-[0.08em] text-[var(--ink-tertiary)] truncate">
            {stateName} · {urbanLabel} · FIPS {fips}
          </div>
          <h2 className="font-editorial text-[22px] font-medium tracking-[-0.01em] text-[var(--ink-primary)] leading-tight mt-0.5 truncate">
            {cleanTitle}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-7 h-7 -mr-1.5 -mt-0.5 rounded-[4px] flex items-center justify-center text-[var(--ink-tertiary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] transition cursor-pointer shrink-0 text-base leading-none"
          aria-label="Close county dossier"
        >
          ×
        </button>
      </div>

      {/* Scrollable Dossier Body */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 text-xs">
        {/* 1. Hero Metric + Precision Range Chart */}
        <section>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[var(--ink-tertiary)]">
              Projected Median Wait
            </span>
            {computed.deltaFromBase !== 0 && (
              <span
                className={`font-mono text-[10.5px] font-medium font-tabular ${
                  computed.deltaFromBase > 0
                    ? 'text-[var(--accent-terracotta)]'
                    : 'text-[var(--accent-sage)]'
                }`}
              >
                {computed.deltaFromBase > 0
                  ? `+${computed.deltaFromBase}d vs. baseline`
                  : `${computed.deltaFromBase}d vs. baseline`}
              </span>
            )}
          </div>

          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-editorial text-[38px] font-medium text-[var(--ink-primary)] font-tabular leading-none tracking-[-0.02em]">
              {computed.p50}
            </span>
            <span className="font-editorial italic text-[17px] text-[var(--ink-secondary)] leading-none">
              days
            </span>
            <span className="ml-auto font-mono text-[10.5px] text-[var(--ink-secondary)] font-tabular">
              IQR {computed.p25}–{computed.p75}d
            </span>
          </div>

          {/* Precision Bullet / Range Chart (collision-proof across 240d to 1500d scales) */}
          <div className="mt-3.5">
            <div className="relative h-4 mb-1 font-mono text-[9.5px] text-[var(--ink-tertiary)] font-tabular">
              {benchmarksClose ? (
                <span
                  className="absolute top-0 whitespace-nowrap"
                  style={{ left: `${Math.max(0, pos21)}%` }}
                >
                  {statutory}d std · {knox}d U.S. mean
                </span>
              ) : (
                <>
                  <span
                    className="absolute top-0 whitespace-nowrap"
                    style={{
                      left: `${pos21}%`,
                      transform: pos21 < 9 ? 'translateX(-15%)' : 'translateX(-50%)',
                    }}
                  >
                    {statutory}d std
                  </span>
                  <span
                    className="absolute top-0 whitespace-nowrap"
                    style={{
                      left: `${pos125}%`,
                      transform:
                        pos125 > 90 ? 'translateX(-85%)' : 'translateX(-50%)',
                    }}
                  >
                    {knox}d mean
                  </span>
                </>
              )}
            </div>

            {/* Bullet Track */}
            <div className="h-[7px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] rounded-[1px] relative">
              {/* Interquartile P25–P75 Band */}
              <div
                className="absolute top-0 bottom-0 bg-[#C87A53]/85"
                style={{
                  left: `${posP25}%`,
                  width: `${Math.max(1.5, posP75 - posP25)}%`,
                }}
              />
              {/* 21d Statutory Benchmark Hairline */}
              <div
                className="absolute -top-1.5 -bottom-1 w-px bg-[var(--ink-secondary)]"
                style={{ left: `${pos21}%` }}
              />
              {/* 125d U.S. Mean Benchmark Hairline */}
              <div
                className="absolute -top-1.5 -bottom-1 w-px border-l border-dashed border-[var(--ink-secondary)]"
                style={{ left: `${pos125}%` }}
              />
              {/* P50 Median Ink Needle */}
              <div
                className="absolute -top-[4px] -bottom-[4px] w-[2.5px] -translate-x-1/2 bg-[var(--ink-primary)]"
                style={{ left: `${posP50}%` }}
              />
            </div>

            <div className="flex justify-between font-mono text-[9.5px] text-[var(--ink-tertiary)] font-tabular mt-1.5">
              <span>0d</span>
              <span>{Math.round(barMax / 2)}d</span>
              <span>{Math.round(barMax)}d</span>
            </div>
          </div>

          {/* Quiet Single-Line Confidence Indicator */}
          <div className="mt-2.5 pt-2.5 border-t border-[var(--border-hairline)] flex items-baseline gap-2 text-[11px] leading-snug">
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0 translate-y-[-1px]"
              style={{ backgroundColor: confMeta.dotColor }}
            />
            <div className="text-[var(--ink-secondary)] min-w-0">
              <span className="font-medium text-[var(--ink-primary)]">
                {confMeta.label}
              </span>{' '}
              — {confDetail}
            </div>
          </div>
        </section>

        {/* 2. Clean 2-Column Hairline Readout: Travel vs. Clinic Queue */}
        <section className="border-y border-[var(--border-hairline)] py-3 grid grid-cols-2 divide-x divide-[var(--border-hairline)]">
          <div className="pr-3">
            <div className="text-[9.5px] font-semibold uppercase tracking-[0.09em] text-[var(--ink-tertiary)]">
              Travel
            </div>
            <div className="mt-1 flex items-baseline gap-1.5 font-tabular">
              <span className="font-editorial text-[20px] font-medium text-[var(--ink-primary)] leading-none">
                {Math.round(county.dist.nearest_spec_mi)} mi
              </span>
              <span className="text-[11px] text-[var(--ink-secondary)]">
                · ~{Math.round(county.dist.drive_min)} min
              </span>
            </div>
            <div className="font-mono text-[10px] text-[var(--ink-tertiary)] font-tabular mt-1">
              Nearest ADRC: {Math.round(county.dist.nearest_adrc_mi)} mi
            </div>
          </div>

          <div className="pl-3.5">
            <div className="text-[9.5px] font-semibold uppercase tracking-[0.09em] text-[var(--ink-tertiary)]">
              Clinic Queue
            </div>
            <div className="mt-1 flex items-baseline gap-1.5 font-tabular">
              <span className="font-editorial text-[20px] font-medium text-[var(--ink-primary)] leading-none">
                {computed.clinicDays} days
              </span>
            </div>
            <div className="font-mono text-[10px] text-[var(--ink-tertiary)] font-tabular mt-1">
              +{computed.crossDays}d cross-market
            </div>
          </div>
        </section>

        {/* 3. Catchment Specialists (FTE) */}
        <section>
          <div className="flex items-baseline justify-between mb-1.5">
            <h3 className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[var(--ink-tertiary)]">
              Catchment Specialists (FTE)
            </h3>
            <span className="font-mono text-[9.5px] text-[var(--ink-tertiary)]">
              Local / 90-mi
            </span>
          </div>
          <div className="border-t border-[var(--border-hairline)] divide-y divide-[var(--border-hairline)]/70">
            {supplyRows.map((row) => (
              <div
                key={row.label}
                className="py-1.5 flex items-center justify-between gap-2 text-[11.5px]"
              >
                <span className="text-[var(--ink-secondary)] truncate">
                  {row.label}
                </span>
                <span className="font-mono text-[11px] font-tabular shrink-0">
                  <span className="font-medium text-[var(--ink-primary)]">
                    {row.local.toFixed(1)}
                  </span>
                  <span className="text-[var(--ink-tertiary)] mx-1">/</span>
                  <span className="text-[var(--ink-secondary)]">
                    {row.catchment.toFixed(1)}
                  </span>
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* 4. Diagnostic Infrastructure */}
        <section>
          <div className="flex items-baseline justify-between mb-1.5">
            <h3 className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[var(--ink-tertiary)]">
              Diagnostic Infrastructure
            </h3>
            <span className="font-mono text-[9.5px] text-[var(--ink-tertiary)]">
              County supply
            </span>
          </div>
          <div className="border-t border-[var(--border-hairline)] grid grid-cols-2 divide-x divide-[var(--border-hairline)]">
            <div className="pr-3 divide-y divide-[var(--border-hairline)]/70">
              <InfraRow label="MRI Facilities" count={county.infra.mri} />
              <InfraRow label="Amyloid PET" count={county.infra.pet} />
            </div>
            <div className="pl-3 divide-y divide-[var(--border-hairline)]/70">
              <InfraRow label="Anti-Amyloid Inf." count={county.infra.dmt_sites} />
              <div className="py-1.5 flex items-center justify-between gap-1.5 text-[11.5px]">
                <span className="text-[var(--ink-secondary)] truncate">DMT Score</span>
                <span className="font-mono text-[11px] font-medium text-[var(--ink-primary)] font-tabular shrink-0">
                  {Math.round(county.infra.dmt_ready)}/100
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* 5. Nearest Centers */}
        <section>
          <div className="flex items-baseline justify-between mb-1.5">
            <h3 className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[var(--ink-tertiary)]">
              Nearest Centers
            </h3>
            <span className="font-mono text-[9.5px] text-[var(--ink-tertiary)]">
              Est. road mi
            </span>
          </div>
          {nearestCenters.length > 0 ? (
            <div className="border-t border-[var(--border-hairline)] divide-y divide-[var(--border-hairline)]/70">
              {nearestCenters.map((c) => {
                const mi = Math.round(
                  haversineMiles(county.lat, county.lon, c.lat, c.lon) * 1.417,
                )
                return (
                  <div
                    key={`${c.type}-${c.id}`}
                    className="py-2 flex items-baseline justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-[12px] font-medium text-[var(--ink-primary)] leading-snug truncate">
                        {c.name}
                      </div>
                      <div className="font-mono text-[10px] text-[var(--ink-tertiary)] mt-0.5 truncate">
                        {c.type}
                        {c.sub_type ? ` ${c.sub_type}` : ''} · {c.city}, {c.state}
                        {c.telehealth ? ' · Telehealth' : ''}
                      </div>
                    </div>
                    <span className="font-mono text-[11px] text-[var(--ink-secondary)] font-tabular shrink-0">
                      {mi} mi
                    </span>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="border-t border-[var(--border-hairline)] py-2 text-[11px] text-[var(--ink-tertiary)]">
              No linked regional centers.
            </div>
          )}
        </section>

        {/* 6. Community Context */}
        <section>
          <h3 className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[var(--ink-tertiary)] mb-1.5">
            Community Context
          </h3>
          <div className="border-t border-[var(--border-hairline)] divide-y divide-[var(--border-hairline)]/70 text-[11.5px]">
            <ContextRow label="Adults 65+ (2024)" value={fmtNumber(county.p65)} />
            <ContextRow label="Est. ADRD Prevalence" value={fmtNumber(county.d_prev)} />
            <ContextRow label="Medicare Advantage Share" value={fmtPct(county.ma_pct, 1)} />
            <ContextRow
              label="HRSA HPSA Score (MH / PC)"
              value={`${county.hpsa_mh > 0 ? county.hpsa_mh : '—'} / ${
                county.hpsa_pc > 0 ? county.hpsa_pc : '—'
              }`}
            />
            {county.places.cog != null && (
              <ContextRow
                label="Cognitive Disability (CDC PLACES)"
                value={`${county.places.cog.toFixed(1)}%`}
              />
            )}
            {county.places.trpt != null && (
              <ContextRow
                label="Transportation Barriers (CDC PLACES)"
                value={`${county.places.trpt.toFixed(1)}%`}
              />
            )}
          </div>
        </section>

        {/* 7. Collapsible Model Audit */}
        <section className="pt-1 border-t border-[var(--border-hairline)]">
          <button
            type="button"
            onClick={() => setAuditOpen((v) => !v)}
            className="w-full py-1.5 flex items-center justify-between text-left text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition cursor-pointer"
          >
            <span>Model Audit &amp; Queuing Inputs</span>
            <span className="font-mono text-xs">{auditOpen ? '−' : '+'}</span>
          </button>

          {auditOpen && (
            <div className="mt-1.5 pt-2 border-t border-[var(--border-hairline)]/70 space-y-2 text-[10.5px] text-[var(--ink-secondary)]">
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-[10px] font-tabular">
                <div className="flex justify-between">
                  <span className="text-[var(--ink-tertiary)]">Demand D_i</span>
                  <span className="text-[var(--ink-primary)]">
                    {fmtNumber(county.d_inc_eval)}/yr
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ink-tertiary)]">Local Slots</span>
                  <span className="text-[var(--ink-primary)]">
                    {fmtNumber(county.sup.slots ?? 0)}/yr
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ink-tertiary)]">Risk φ_i</span>
                  <span className="text-[var(--ink-primary)]">
                    {county.phi.toFixed(2)}×
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ink-tertiary)]">Out-of-Mkt</span>
                  <span className="text-[var(--ink-primary)]">
                    {fmtPct(county.dist.out_of_mkt, 0)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ink-tertiary)]">
                    Base ρ ({scenario.radius}m)
                  </span>
                  <span className="text-[var(--ink-primary)]">
                    {computed.rhoBase.toFixed(3)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ink-tertiary)]">Effective ρ</span>
                  <span className="text-[var(--ink-primary)]">
                    {computed.rhoEff.toFixed(3)}
                  </span>
                </div>
              </div>
              <p className="text-[10px] text-[var(--ink-tertiary)] leading-relaxed">
                Huff-modified 3SFCA across 2024 population centroids (1.417× road circuity) mapped via bounded Kingman queuing calibrated to Knox (2026) and Lin (2025).
              </p>
            </div>
          )}
        </section>
      </div>
    </aside>
  )
}

function InfraRow({ label, count }: { label: string; count: number }) {
  return (
    <div className="py-1.5 flex items-center justify-between gap-1.5 text-[11.5px]">
      <span className="text-[var(--ink-secondary)] truncate">{label}</span>
      <span
        className={`font-mono text-[11px] font-tabular shrink-0 ${
          count > 0
            ? 'font-medium text-[var(--ink-primary)]'
            : 'text-[var(--ink-tertiary)]'
        }`}
      >
        {count > 0 ? count : '—'}
      </span>
    </div>
  )
}

function ContextRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="py-1.5 flex items-center justify-between gap-2">
      <span className="text-[var(--ink-secondary)]">{label}</span>
      <span className="font-mono text-[11px] font-medium text-[var(--ink-primary)] font-tabular">
        {value}
      </span>
    </div>
  )
}
