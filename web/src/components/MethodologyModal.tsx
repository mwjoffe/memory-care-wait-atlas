import { useEffect } from 'react'
import type { ManifestSource, MetadataManifest, ScenarioCoefficients } from '../types/atlas'
import { fmtNumber } from '../utils/formatters'

interface MethodologyModalProps {
  manifest: MetadataManifest
  benchmarks: ScenarioCoefficients['benchmarks']
  onClose: () => void
}

function normalizeSource(src: ManifestSource): {
  name: string
  vintage: string
  url: string
  countLabel: string
} {
  if (src.name === 'nia_adrcs') {
    return {
      name: 'NIA Alzheimer’s Disease Research Centers (ADRCs)',
      vintage: src.vintage || '2024–2026',
      url: 'https://www.nia.nih.gov/research/adc',
      countLabel: '37 centers',
    }
  }
  if (src.name === 'va_greccs') {
    return {
      name: 'VA Geriatric Research, Education & Clinical Centers (GRECCs)',
      vintage: src.vintage || '2024–2026',
      url: 'https://www.va.gov/grecc/',
      countLabel: '20 centers',
    }
  }

  let countLabel = '—'
  if (typeof src.record_count === 'number') {
    if (src.record_count > 250_000) {
      countLabel = `${(src.record_count / 1_048_576).toFixed(1)} MB`
    } else if (src.record_count > 0) {
      countLabel = fmtNumber(src.record_count)
    }
  } else if (src.record_count) {
    countLabel = String(src.record_count)
  }

  return {
    name: src.name,
    vintage: src.vintage,
    url: src.url,
    countLabel,
  }
}

export function MethodologyModal({
  manifest,
  benchmarks,
  onClose,
}: MethodologyModalProps) {
  const cal = manifest.calibration_summary
  const sources = (manifest.sources || []).map(normalizeSource)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 bg-[#161514]/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="methodology-title"
        className="bg-[var(--bg-panel)] border border-[var(--border-strong)] rounded-[8px] shadow-[0_24px_64px_-12px_rgba(22,21,20,0.32)] max-w-3xl w-full max-h-[86vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Editorial Sheet Header */}
        <div className="px-6 pt-5 pb-4 border-b border-[var(--border-hairline)] flex items-start justify-between gap-4 shrink-0">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.11em] text-[var(--ink-tertiary)]">
              Technical Documentation · {manifest.model_version}
            </div>
            <h2
              id="methodology-title"
              className="font-editorial text-[24px] font-medium tracking-[-0.01em] text-[var(--ink-primary)] leading-tight mt-1"
            >
              Methodology, Calibration &amp; Data Provenance
            </h2>
            <p className="text-[11.5px] text-[var(--ink-secondary)] mt-1">
              {fmtNumber(manifest.county_count)} U.S. counties · Artifact build{' '}
              <span className="font-mono text-[11px]">
                {manifest.generated_at?.slice(0, 10)}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 -mr-1 -mt-1 rounded-[4px] flex items-center justify-center text-[var(--ink-tertiary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] transition cursor-pointer text-lg leading-none"
            aria-label="Close methodology modal"
          >
            ×
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5 overflow-y-auto space-y-6 text-[12px] text-[var(--ink-secondary)] leading-relaxed">
          {/* 1. Definition & Scope (Clean 2-Column Hairline Comparison) */}
          <section>
            <h3 className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--ink-tertiary)] mb-1.5">
              I. Definition of Projected Wait Time
            </h3>
            <p className="text-[var(--ink-primary)]">
              Projected calendar days from initial referral or patient request to a first new-patient specialist memory evaluation across behavioral neurology, academic memory centers, dementia-active neurology, geriatric medicine, and geriatric psychiatry.
            </p>

            <div className="mt-3.5 border-y border-[var(--border-hairline)] grid sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-hairline)]">
              <div className="py-3 sm:pr-5">
                <div className="font-editorial text-[15px] font-medium text-[var(--ink-primary)] mb-1.5">
                  Included in Projection
                </div>
                <ul className="space-y-1.5 text-[11.5px]">
                  <li className="flex gap-2">
                    <span className="text-[var(--ink-tertiary)] select-none">—</span>
                    <span>Destination-clinic structural backlog via Huff-modified 3SFCA utilization (ρ)</span>
                  </li>
                  <li className="flex gap-2">
                    <span className="text-[var(--ink-tertiary)] select-none">—</span>
                    <span>Cross-county &amp; out-of-market referral coordination lag (+{benchmarks.lin_out_of_hrr_penalty}d)</span>
                  </li>
                  <li className="flex gap-2">
                    <span className="text-[var(--ink-tertiary)] select-none">—</span>
                    <span>Prospective memory-clinic anchor (Knox 2026) vs. claims-realized neurology lower bound (Lin 2025)</span>
                  </li>
                  <li className="flex gap-2">
                    <span className="text-[var(--ink-tertiary)] select-none">—</span>
                    <span>1,000-draw Monte Carlo interquartile uncertainty (P25–P75) &amp; confidence grades A–D</span>
                  </li>
                </ul>
              </div>

              <div className="py-3 sm:pl-5">
                <div className="font-editorial text-[15px] font-medium text-[var(--ink-primary)] mb-1.5">
                  Unobservable &amp; Excluded
                </div>
                <ul className="space-y-1.5 text-[11.5px]">
                  <li className="flex gap-2">
                    <span className="text-[var(--ink-tertiary)] select-none">—</span>
                    <span>Real-time clinic cancellations or short-notice slot openings</span>
                  </li>
                  <li className="flex gap-2">
                    <span className="text-[var(--ink-tertiary)] select-none">—</span>
                    <span>Closed panels &amp; unrecorded pre-visit triage gates (e.g., mandatory MRI prerequisite)</span>
                  </li>
                  <li className="flex gap-2">
                    <span className="text-[var(--ink-tertiary)] select-none">—</span>
                    <span>Plan-specific Medicare Advantage or Medicaid narrow/ghost networks</span>
                  </li>
                  <li className="flex gap-2">
                    <span className="text-[var(--ink-tertiary)] select-none">—</span>
                    <span>Post-evaluation anti-amyloid infusion scheduling queues</span>
                  </li>
                </ul>
              </div>
            </div>
          </section>

          {/* 2. Empirical Calibration Benchmarks */}
          <section>
            <h3 className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--ink-tertiary)] mb-2">
              II. Empirical Calibration (Model vs. Published Literature)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse font-tabular border-y border-[var(--ink-primary)]">
                <thead>
                  <tr className="border-b border-[var(--border-strong)] text-[10px] uppercase tracking-[0.08em] text-[var(--ink-tertiary)]">
                    <th className="py-2 pr-3 font-semibold">Empirical Anchor</th>
                    <th className="py-2 px-3 font-semibold">Literature</th>
                    <th className="py-2 px-3 font-semibold">Atlas Output</th>
                    <th className="py-2 pl-3 font-semibold">Calibration Role</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)] text-[11.5px]">
                  <tr>
                    <td className="py-2 pr-3 font-medium text-[var(--ink-primary)]">
                      Knox et al. (JAMA Netw Open, 2026)
                    </td>
                    <td className="py-2 px-3 font-mono text-[11px]">{benchmarks.knox_overall_mean}d mean</td>
                    <td className="py-2 px-3 font-mono text-[11px] font-medium text-[var(--ink-primary)]">
                      {cal.knox_weighted_mean.toFixed(1)}d
                    </td>
                    <td className="py-2 pl-3">Primary national memory-care baseline</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 font-medium text-[var(--ink-primary)]">
                      Knox Academic / Specialized Centers
                    </td>
                    <td className="py-2 px-3 font-mono text-[11px]">{benchmarks.knox_memory_center_mean}d mean</td>
                    <td className="py-2 px-3 font-mono text-[11px] font-medium text-[var(--ink-primary)]">
                      {cal.adrc_hub_mean.toFixed(1)}d
                    </td>
                    <td className="py-2 pl-3">Memory Center care-setting tier</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 font-medium text-[var(--ink-primary)]">
                      Knox Community Neurology
                    </td>
                    <td className="py-2 px-3 font-mono text-[11px]">{benchmarks.knox_community_neuro_mean}d mean</td>
                    <td className="py-2 px-3 font-mono text-[11px] font-medium text-[var(--ink-primary)]">
                      {cal.community_neuro_mean.toFixed(1)}d
                    </td>
                    <td className="py-2 pl-3">Non-ADRC community hub check</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 font-medium text-[var(--ink-primary)]">
                      Lin et al. (Neurology, 2025)
                    </td>
                    <td className="py-2 px-3 font-mono text-[11px]">
                      {benchmarks.lin_medicare_neuro_median}d med (+{benchmarks.lin_out_of_hrr_penalty}d)
                    </td>
                    <td className="py-2 px-3 font-mono text-[11px] font-medium text-[var(--ink-primary)]">
                      {cal.lin_general_neuro_median.toFixed(1)}d
                    </td>
                    <td className="py-2 pl-3">General Neurology claims lower bound</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 font-medium text-[var(--ink-primary)]">
                      Laffargue et al. (Neurology, 2026)
                    </td>
                    <td className="py-2 px-3 font-mono text-[11px]">
                      {benchmarks.laffargue_commercial_mean}d / {benchmarks.laffargue_commercial_median}d
                    </td>
                    <td className="py-2 px-3 font-mono text-[11px] font-medium text-[var(--ink-primary)]">
                      {cal.commercial_neuro_mean.toFixed(1)}d / {cal.commercial_neuro_median.toFixed(1)}d
                    </td>
                    <td className="py-2 pl-3">Commercial right-skewed distribution</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 font-medium text-[var(--ink-primary)]">
                      AMN Healthcare Survey (2025)
                    </td>
                    <td className="py-2 px-3 font-mono text-[11px]">3.0×–5.4×</td>
                    <td className="py-2 px-3 font-mono text-[11px] font-medium text-[var(--ink-primary)]">
                      {cal.amn_metro_dispersion.toFixed(2)}×
                    </td>
                    <td className="py-2 pl-3">Cross-metro dispersion sanity bound</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* 3. Public Data Provenance */}
          <section>
            <div className="flex items-baseline justify-between mb-2">
              <h3 className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--ink-tertiary)]">
                III. Public Data Provenance ({sources.length} Federal &amp; Academic Releases)
              </h3>
              <span className="font-mono text-[10px] text-[var(--ink-tertiary)]">
                $0 open-data licensing
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse border-y border-[var(--ink-primary)]">
                <thead>
                  <tr className="border-b border-[var(--border-strong)] text-[10px] uppercase tracking-[0.08em] text-[var(--ink-tertiary)]">
                    <th className="py-2 pr-3 font-semibold">Source Dataset</th>
                    <th className="py-2 px-3 font-semibold">Vintage</th>
                    <th className="py-2 pl-3 text-right font-semibold">Records / Artifact</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)] text-[11.5px]">
                  {sources.map((src) => (
                    <tr key={src.name}>
                      <td className="py-1.5 pr-3 font-medium text-[var(--ink-primary)]">
                        {src.url ? (
                          <a
                            href={src.url}
                            target="_blank"
                            rel="noreferrer"
                            className="underline decoration-[var(--border-strong)] underline-offset-2 hover:decoration-[var(--ink-primary)] transition"
                          >
                            {src.name}
                          </a>
                        ) : (
                          src.name
                        )}
                      </td>
                      <td className="py-1.5 px-3 font-mono text-[10.5px] text-[var(--ink-secondary)] whitespace-nowrap">
                        {src.vintage}
                      </td>
                      <td className="py-1.5 pl-3 text-right font-mono text-[10.5px] text-[var(--ink-secondary)] font-tabular whitespace-nowrap">
                        {src.countLabel}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* 4. Limitations & Responsible Interpretation */}
          <section className="pt-3 border-t border-[var(--border-hairline)]">
            <h3 className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--ink-tertiary)] mb-1">
              IV. Limitations &amp; Responsible Use
            </h3>
            <p className="text-[11.5px] text-[var(--ink-secondary)] leading-relaxed">
              No direct national county-level census of outpatient memory-clinic appointment queues exists. Figures in this atlas represent calibrated structural capacity and spatial-queuing projections intended for regional health-systems planning and policy scenario analysis—not live clinical scheduling advice. Patients and referring clinicians should confirm appointment availability and network coverage directly with local providers.
            </p>
          </section>
        </div>
      </div>
    </div>
  )
}
