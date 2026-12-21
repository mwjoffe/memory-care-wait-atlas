import type {
  DmtScenarioKey,
  PayerKey,
  ScenarioCoefficients,
  ScenarioState,
  SpecialistTierKey,
  TravelRadius,
} from '../types/atlas'
import { DEFAULT_SCENARIO } from '../types/atlas'
import { isDefaultScenario } from '../model/scenarioEngine'

interface ScenarioControlsProps {
  scenario: ScenarioState
  coefficients: ScenarioCoefficients
  onChange: (next: ScenarioState) => void
}

const RADII: TravelRadius[] = [30, 60, 90, 120]

const TIER_ROWS: Array<{
  key: SpecialistTierKey
  label: string
  anchor: string
}> = [
  {
    key: 'memory_only',
    label: 'Memory Center',
    anchor: '~148d',
  },
  {
    key: 'memory_plus_neuro',
    label: 'Memory-Active Specialist',
    anchor: '~125d',
  },
  {
    key: 'all_dementia_capable',
    label: 'General Neurology',
    anchor: '~34d',
  },
]

const PAYER_CELLS: Array<{ key: PayerKey; label: string }> = [
  { key: 'medicare_ffs', label: 'Medicare FFS' },
  { key: 'medicare_ma', label: 'Medicare Adv.' },
  { key: 'commercial', label: 'Commercial' },
  { key: 'veteran', label: 'VA / Veteran' },
]

const DMT_ROWS: Array<{
  key: DmtScenarioKey
  label: string
  mult: string
}> = [
  { key: 'baseline', label: '2026 Baseline', mult: '1.0×' },
  { key: 'dmt_surge', label: 'DMT Surge (Unscreened)', mult: '3.0×' },
  { key: 'bbbm_triage', label: 'DMT + Blood Biomarker', mult: '1.35×' },
]

export function ScenarioControls({
  scenario,
  coefficients,
  onChange,
}: ScenarioControlsProps) {
  const isDefault = isDefaultScenario(scenario)

  const update = <K extends keyof ScenarioState>(key: K, val: ScenarioState[K]) => {
    onChange({ ...scenario, [key]: val })
  }

  return (
    <aside className="w-full lg:w-[254px] min-[1400px]:w-[266px] shrink-0 bg-[var(--bg-panel)] border-r border-[var(--border-hairline)] flex flex-col justify-between select-none">
      <div>
        {/* Whisper-Quiet Rail Header */}
        <div className="h-9 px-4 border-b border-[var(--border-hairline)] flex items-center justify-between">
          <h2 className="text-[10px] font-semibold uppercase tracking-[0.11em] text-[var(--ink-tertiary)]">
            Scenario Parameters
          </h2>
          {!isDefault && (
            <button
              type="button"
              onClick={() => onChange(DEFAULT_SCENARIO)}
              className="text-[11px] font-medium text-[var(--accent-terracotta)] hover:text-[var(--ink-primary)] transition cursor-pointer"
              title="Restore 2026 baseline parameters"
            >
              Reset
            </button>
          )}
        </div>

        <div className="divide-y divide-[var(--border-hairline)]">
          {/* Care Setting */}
          <section className="px-4 py-2.5 xl:py-3">
            <div className="flex items-baseline justify-between mb-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[var(--ink-tertiary)]">
                Care Setting
              </span>
              <span className="font-mono text-[9.5px] text-[var(--ink-tertiary)]">
                U.S. anchor
              </span>
            </div>
            <div className="border border-[var(--border-hairline)] rounded-[5px] overflow-hidden divide-y divide-[var(--border-hairline)] bg-[var(--bg-canvas)]/45">
              {TIER_ROWS.map((t) => {
                const active = scenario.tier === t.key
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => update('tier', t.key)}
                    title={coefficients.tiers[t.key]?.anchor_note}
                    className={`w-full px-2.5 py-[7px] flex items-center justify-between gap-2 text-[12px] leading-tight transition cursor-pointer ${
                      active
                        ? 'bg-[var(--ink-primary)] text-[var(--ink-on-dark)] font-medium'
                        : 'text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]/80'
                    }`}
                  >
                    <span className="truncate">{t.label}</span>
                    <span
                      className={`font-mono text-[10.5px] font-tabular shrink-0 ${
                        active ? 'text-[#D6CFC2]' : 'text-[var(--ink-tertiary)]'
                      }`}
                    >
                      {t.anchor}
                    </span>
                  </button>
                )
              })}
            </div>
          </section>

          {/* Travel Limit */}
          <section className="px-4 py-2.5 xl:py-3">
            <div className="flex items-baseline justify-between mb-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[var(--ink-tertiary)]">
                Travel Limit
              </span>
              <span className="font-mono text-[10px] text-[var(--ink-secondary)] font-tabular">
                {scenario.radius} mi max
              </span>
            </div>
            <div
              className="grid grid-cols-4 p-0.5 rounded-[5px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)]"
              title="Maximum road-circuity catchment radius. Counties beyond this threshold from any dementia-active specialist are classified as Access Deserts."
            >
              {RADII.map((r) => {
                const active = scenario.radius === r
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => update('radius', r)}
                    className={`py-1 rounded-[3.5px] font-mono text-[11px] font-tabular transition cursor-pointer ${
                      active
                        ? 'bg-[var(--bg-panel)] text-[var(--ink-primary)] font-semibold shadow-[0_1px_2px_rgba(22,21,20,0.08)]'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {r === 120 ? '120 mi' : r}
                  </button>
                )
              })}
            </div>
          </section>

          {/* Coverage */}
          <section className="px-4 py-2.5 xl:py-3">
            <div className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[var(--ink-tertiary)] mb-1.5">
              Coverage
            </div>
            <div className="grid grid-cols-2 gap-1">
              {PAYER_CELLS.map((p) => {
                const active = scenario.payer === p.key
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => update('payer', p.key)}
                    title={coefficients.payers[p.key]?.note}
                    className={`px-2.5 py-[7px] rounded-[4px] text-[11.5px] leading-tight text-left border transition cursor-pointer truncate ${
                      active
                        ? 'bg-[var(--ink-primary)] text-[var(--ink-on-dark)] border-[var(--ink-primary)] font-medium'
                        : 'bg-[var(--bg-canvas)]/45 text-[var(--ink-primary)] border-[var(--border-hairline)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]/70'
                    }`}
                  >
                    {p.label}
                  </button>
                )
              })}
            </div>
          </section>

          {/* Demand Scenario */}
          <section className="px-4 py-2.5 xl:py-3">
            <div className="flex items-baseline justify-between mb-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[var(--ink-tertiary)]">
                Demand Scenario
              </span>
              <span className="font-mono text-[9.5px] text-[var(--ink-tertiary)]">
                Referral load
              </span>
            </div>
            <div className="border border-[var(--border-hairline)] rounded-[5px] overflow-hidden divide-y divide-[var(--border-hairline)] bg-[var(--bg-canvas)]/45">
              {DMT_ROWS.map((d) => {
                const active = scenario.dmtScenario === d.key
                return (
                  <button
                    key={d.key}
                    type="button"
                    onClick={() => update('dmtScenario', d.key)}
                    title={coefficients.dmt_scenarios[d.key]?.note}
                    className={`w-full px-2.5 py-[7px] flex items-center justify-between gap-2 text-[12px] leading-tight transition cursor-pointer ${
                      active
                        ? 'bg-[var(--ink-primary)] text-[var(--ink-on-dark)] font-medium'
                        : 'text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]/80'
                    }`}
                  >
                    <span className="truncate">{d.label}</span>
                    <span
                      className={`font-mono text-[10.5px] font-tabular shrink-0 ${
                        active ? 'text-[#D6CFC2]' : 'text-[var(--ink-tertiary)]'
                      }`}
                    >
                      {d.mult}
                    </span>
                  </button>
                )
              })}
            </div>
          </section>

          {/* Policy Levers */}
          <section className="px-4 py-2.5 xl:py-3">
            <div className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[var(--ink-tertiary)] mb-2">
              Policy Levers
            </div>
            <div className="space-y-2">
              <PolicySwitch
                label="CMS GUIDE Navigation"
                caption="−15% referrals · +18% intake"
                checked={scenario.guideMitigation}
                tooltip={coefficients.mitigations.guide_navigation.note}
                onToggle={() => update('guideMitigation', !scenario.guideMitigation)}
              />
              <PolicySwitch
                label="Rural Tele-Neurology"
                caption="120-mi virtual catchment blend"
                checked={scenario.teleNeurology}
                tooltip={coefficients.mitigations.tele_neurology.note}
                onToggle={() => update('teleNeurology', !scenario.teleNeurology)}
              />
            </div>
          </section>
        </div>
      </div>

      {/* Quiet Editorial Colophon */}
      <div className="px-4 py-2.5 border-t border-[var(--border-hairline)] text-[10px] text-[var(--ink-tertiary)] leading-relaxed">
        CMS, Census &amp; NIA public model. Hover options for empirical citations.
      </div>
    </aside>
  )
}

function PolicySwitch({
  label,
  caption,
  checked,
  tooltip,
  onToggle,
}: {
  label: string
  caption: string
  checked: boolean
  tooltip?: string
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      title={tooltip}
      onClick={onToggle}
      className="w-full flex items-center justify-between gap-2.5 text-left group cursor-pointer py-0.5"
    >
      <div className="min-w-0">
        <div className="text-[12px] text-[var(--ink-primary)] leading-tight group-hover:text-black truncate">
          {label}
        </div>
        <div className="font-mono text-[9.5px] text-[var(--ink-tertiary)] leading-tight mt-0.5 truncate">
          {caption}
        </div>
      </div>
      <span
        className={`w-7 h-4 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
          checked ? 'bg-[var(--ink-primary)]' : 'bg-[var(--border-strong)]'
        }`}
      >
        <span
          className={`w-3 h-3 rounded-full bg-[var(--bg-panel)] shadow-xs transition-transform ${
            checked ? 'translate-x-3' : 'translate-x-0'
          }`}
        />
      </span>
    </button>
  )
}
