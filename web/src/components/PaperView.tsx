interface PaperViewProps {
  onBackToAtlas: () => void
  onInspectCounty: (fips: string) => void
}

const SECTIONS = [
  { id: 'abstract', label: 'Abstract' },
  { id: 'sec-1', label: '1. Introduction' },
  { id: 'sec-2', label: '2. Data Architecture' },
  { id: 'sec-3', label: '3. Mathematical Model' },
  { id: 'sec-4', label: '4. Empirical Results' },
  { id: 'sec-5', label: '5. Discussion & Limits' },
  { id: 'sec-6', label: '6. References' },
]

export function PaperView({ onBackToAtlas, onInspectCounty }: PaperViewProps) {
  return (
    <div className="paper-scroll-root flex-1 min-h-0 overflow-y-auto bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* Sticky Sub-Header Utility Bar (hidden when printing) */}
      <div className="print-hidden sticky top-0 z-20 bg-[var(--bg-canvas)]/92 backdrop-blur-xs border-b border-[var(--border-hairline)]">
        <div className="max-w-[1120px] mx-auto px-4 sm:px-8 h-10 flex items-center justify-between text-[12px]">
          <button
            type="button"
            onClick={onBackToAtlas}
            className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition cursor-pointer"
          >
            <span aria-hidden="true">←</span>
            <span>Return to Interactive Atlas</span>
          </button>

          <div className="flex items-center gap-4">
            <a
              href="/paper.md"
              download="US-Memory-Care-Wait-Time-Atlas-Paper.md"
              className="text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition"
            >
              Download .md
            </a>
            <span className="h-3.5 w-px bg-[var(--border-strong)]" />
            <button
              type="button"
              onClick={() => window.print()}
              className="font-medium text-[var(--ink-primary)] hover:text-[var(--accent-terracotta)] transition cursor-pointer"
            >
              Print / Save PDF
            </button>
          </div>
        </div>
      </div>

      {/* Main Monograph Layout */}
      <div className="max-w-[1120px] mx-auto px-4 sm:px-8 py-8 lg:py-12 flex items-start gap-10">
        {/* Sticky Section Index on Wide Viewports */}
        <nav
          aria-label="Paper sections"
          className="print-hidden hidden xl:block w-48 shrink-0 sticky top-20 pt-2"
        >
          <div className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-[var(--ink-tertiary)] pb-2.5 mb-2.5 border-b border-[var(--border-hairline)]">
            Contents
          </div>
          <ul className="space-y-2 text-[12px]">
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  onClick={(e) => {
                    e.preventDefault()
                    document.getElementById(s.id)?.scrollIntoView({ behavior: 'smooth' })
                  }}
                  className="block text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition leading-snug"
                >
                  {s.label}
                </a>
              </li>
            ))}
          </ul>

          <div className="mt-8 pt-4 border-t border-[var(--border-hairline)] text-[11px] text-[var(--ink-tertiary)] leading-relaxed">
            Click any highlighted county in the text to inspect its live dossier on the map.
          </div>
        </nav>

        {/* Archival Ivory Monograph Sheet */}
        <article className="paper-sheet flex-1 min-w-0 max-w-[820px] mx-auto xl:mx-0 bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-[4px] px-6 sm:px-12 md:px-16 py-10 sm:py-14 shadow-[0_1px_3px_rgba(22,21,20,0.04)]">
          {/* Running Monograph Header */}
          <header className="pb-8 border-b border-[var(--ink-primary)]">
            <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-tertiary)]">
              Working Paper · Health Services Research &amp; Spatial Epidemiology · December 2026
            </div>
            <h1 className="font-editorial text-[26px] sm:text-[33px] font-medium text-[var(--ink-primary)] leading-[1.18] tracking-[-0.015em] mt-3">
              Estimating County-Level Wait Times for Initial Specialist Memory Care Evaluations in the United States: A Spatial-Queuing Microsimulation Using Open Federal Data
            </h1>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--ink-secondary)]">
              <span>U.S. Specialist Memory Care Wait-Time Atlas Research Monograph</span>
              <span className="font-mono text-[11px] text-[var(--ink-tertiary)]">
                3,144 Counties · 21 Public Datasets · Model 1.0.0-3SFCA-Kingman
              </span>
            </div>
          </header>

          {/* Structured Abstract */}
          <section
            id="abstract"
            className="scroll-mt-16 py-7 border-b border-[var(--border-hairline)] text-[13.5px] leading-[1.68] text-[var(--ink-primary)] space-y-2.5"
          >
            <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--ink-tertiary)] mb-2">
              Abstract
            </div>
            <p>
              <strong className="font-semibold">Background:</strong> Timely specialist evaluation for cognitive impairment and Alzheimer&rsquo;s disease and related dementias (ADRD) has become a decisive bottleneck in U.S. geriatric care, particularly following the introduction of anti-amyloid disease-modifying therapies (DMTs) requiring biomarker confirmation within narrow early-stage clinical windows. Yet no public, national, county-level registry measures outpatient appointment wait times for specialist memory care in the United States.
            </p>
            <p>
              <strong className="font-semibold">Objective:</strong> To construct and empirically calibrate an open-data spatial-queuing microsimulation that estimates prospective scheduling wait times (and interquartile uncertainty ranges) for a first outpatient specialist memory evaluation across all 3,144 U.S. counties, while strictly separating geographic travel distance from destination-clinic queue congestion.
            </p>
            <p>
              <strong className="font-semibold">Data &amp; Methods:</strong> We harmonized 21 freely available federal and peer-reviewed datasets ($0 licensing), anchoring clinician supply on 30,820 active Medicare-participating specialists (CY 2024 CMS Medicare Physician &amp; Other Practitioners), 6,378 cognitive and biomarker service records (<code className="font-mono text-[12px]">CPT 99483</code>, <code className="font-mono text-[12px]">96132</code>, <code className="font-mono text-[12px]">J0174</code>, <code className="font-mono text-[12px]">J0175</code>, amyloid PET tracers), 477 NPPES behavioral neurologists (<code className="font-mono text-[12px]">2084B0040X</code>), 37 NIA Alzheimer&rsquo;s Disease Research Centers (ADRCs), 525 CMS GUIDE Model sites, and 13,598 CMS Provider of Services hospitals—adjusted for county Medicare Advantage penetration to correct Fee-for-Service <code className="font-mono text-[12px]">&lt;11</code> cell suppression. Annual new-evaluation demand was derived by applying Chicago Health and Aging Project (CHAP) age-specific ADRD incidence rates to 2024 Census county populations (61.18M adults 65+), scaled by demographic risk, Mild Cognitive Impairment (MCI) funnel expansion, and urban–rural primary-care referral propensity. Cross-county flows were modeled via a Huff-modified Three-Step Floating Catchment Area (3SFCA) across population-weighted centroids (Boscoe 1.417× road circuity) and mapped to calendar wait days via a bounded multi-server Kingman queuing curve calibrated to published secret-shopper and claims benchmarks, with 1,000-draw Monte Carlo uncertainty propagation.
            </p>
            <p>
              <strong className="font-semibold">Results:</strong> Across 3,144 U.S. counties (6.71M prevalent ADRD cases; 767,700 annual specialist evaluation requests against 969,100 effective new-patient slots from 17,914.5 dementia-active FTEs), the baseline 2026 population-weighted median wait is <strong className="font-semibold">112 days</strong> (IQR: 94–138 days; weighted mean: <strong className="font-semibold">126.3 days</strong>)—<strong className="font-semibold">5.3 times</strong> the 21-calendar-day statutory timely-access standard. Wait times follow a J-shaped urban–rural curve: Large Central Metros exhibit longer median queues (<strong className="font-semibold">110 days</strong>) than Large Fringe Metros (<strong className="font-semibold">101 days</strong>) due to regional referral concentration at academic memory hubs, while Noncore Rural counties (<em>N</em> = 1,300; 64.0 local specialist FTEs nationwide) face <strong className="font-semibold">143-day</strong> median waits (mean: 181.8 days), 44.5-mile average travel to a specialist, and 249 of the nation&rsquo;s <strong className="font-semibold">297 specialist access deserts</strong> (&gt;90 miles; 588,503 older adults). Counterfactual simulations show an unscreened DMT referral surge triples national median waits to <strong className="font-semibold">327 days</strong> (99.4% of older adults &gt;180 days), whereas pairing primary-care blood-based biomarker (BBBM) triage with CMS GUIDE care navigation and expanded rural tele-neurology lowers median waits to <strong className="font-semibold">107 days</strong>, fully absorbing the demand shock.
            </p>
          </section>

          {/* Body Prose */}
          <div className="font-editorial text-[16px] leading-[1.74] text-[var(--ink-primary)] space-y-10 pt-8">
            {/* 1. Introduction */}
            <section id="sec-1" className="scroll-mt-16 space-y-4">
              <h2 className="text-[21px] font-medium tracking-[-0.01em] text-[var(--ink-primary)] border-b border-[var(--border-hairline)] pb-1.5">
                1. Introduction
              </h2>

              <h3 className="font-sans text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-secondary)] pt-1">
                1.1 The Measurement Gap in Outpatient Cognitive Care Access
              </h3>
              <p>
                For the estimated 6.7 to 7.2 million older Americans living with Alzheimer&rsquo;s disease and related dementias (ADRD)—and millions more experiencing Mild Cognitive Impairment (MCI)—formal evaluation by a dementia-capable specialist serves as the clinical gateway to differential diagnosis, care-partner planning, trial enrollment, and anti-amyloid disease-modifying therapies (DMTs). Because monoclonal anti-amyloid antibodies (lecanemab and donanemab) require confirmed amyloid pathology and baseline brain MRI within mild clinical stages, multi-month scheduling backlogs risk disqualifying patients who progress past eligibility windows while waiting to be seen.
              </p>
              <p>
                Despite these stakes, a systematic audit of federal and state health data infrastructure confirms that <strong>no public, national, county-level dataset directly measures outpatient appointment wait times for specialist memory care</strong>. CMS <em>Care Compare</em> timely-care indicators measure hospital Emergency Department throughput rather than ambulatory clinic queues; AHRQ CAHPS surveys capture subjective access perceptions without county identifiers; HRSA Area Health Resources Files (AHRF) report physician headcounts without scheduling lead times; and Veterans Health Administration (VHA) <em>Access to Care</em> metrics reflect a closed veteran cohort governed by 28-day MISSION Act community-care triggers. Commercial scheduling marketplaces prohibit bulk redistribution and suffer acute selection bias toward urban, commercially insured, short-notice cancellation slots.
              </p>

              <h3 className="font-sans text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-secondary)] pt-2">
                1.2 Why Naive Specialist-to-Population Ratios Fail Empirically
              </h3>
              <p>
                In the absence of direct wait-time registries, workforce studies commonly map county licensed-neurologist-to-population ratios. Recent empirical evidence demonstrates that single-county density ratios fail as wait-time proxies for five structural reasons:
              </p>
              <ol className="list-decimal pl-5 space-y-2 text-[15.5px]">
                <li>
                  <strong>Null and Inverse Empirical Density Relationships:</strong> Analyzing 163,313 Medicare Fee-for-Service (FFS) neurology referrals, Lin et al. (<em>Neurology</em>, 2025) found a 34-day median wait (18% &gt;90 days), an +11-day penalty when crossing Hospital Referral Region (HRR) borders, and <em>no statistically significant association</em> with regional neurologist density. More strikingly, in a national telephone secret-shopper survey of 150 neurology clinics requesting initial cognitive evaluations, Knox, Chen, and Pruzin (<em>JAMA Network Open</em>, 2026) documented a mean wait of <strong>17.9 weeks (~125 days)</strong>—<strong>21.1 weeks (~148 days)</strong> at specialized academic memory centers vs. <strong>15.6 weeks (~109 days)</strong> at community neurology clinics—with <em>longer</em> waits in densely populated urban areas.
                </li>
                <li>
                  <strong>Zero-Denominator Counties:</strong> Exactly <strong>1,879 of 3,144 U.S. counties (59.8%)</strong> have zero local dementia-capable specialists. Single-county ratios yield infinite wait times while ignoring cross-county travel to regional hubs, conflating travel miles with clinic queue duration.
                </li>
                <li>
                  <strong>NPPES Numerator Inflation (&ldquo;Phantom Supply&rdquo;):</strong> National Provider Identifier (NPI) records remain active for life after retirement and pool inpatient stroke/ICU hospitalists, epileptologists, and headache specialists with cognitive clinicians, overstating memory-care supply 3× to 5×.
                </li>
                <li>
                  <strong>Prevalence vs. Incidence Mismatch:</strong> First-visit queues are governed by annual <em>incident</em> inflows entering the diagnostic funnel, whereas prevalent disease stock governs return-visit panel saturation.
                </li>
                <li>
                  <strong>Medicare Advantage Suppression Bias:</strong> CMS physician utilization files reflect FFS claims only and suppress cells with &lt;11 FFS beneficiaries, undercounting active clinicians in urban and sunbelt counties where Medicare Advantage exceeds 55%–70% penetration (e.g.,{' '}
                  <CountyLink fips="04013" label="Maricopa County, AZ" onInspect={onInspectCounty} /> at 55.1% MA or{' '}
                  <CountyLink fips="09110" label="Capitol Planning Region, CT" onInspect={onInspectCounty} /> at 68.5% MA).
                </li>
              </ol>
            </section>

            {/* 2. Data Architecture */}
            <section id="sec-2" className="scroll-mt-16 space-y-4">
              <h2 className="text-[21px] font-medium tracking-[-0.01em] text-[var(--ink-primary)] border-b border-[var(--border-hairline)] pb-1.5">
                2. Public Data Architecture &amp; Cohort Construction
              </h2>
              <p>
                To guarantee open reproducibility without proprietary claims contracts or restricted AMA Masterfile redistribution, our Python ETL pipeline harmonizes <strong>21 public federal and academic releases</strong> onto standardized <strong>2024 U.S. Census County FIPS</strong> boundaries (<em>N</em> = 3,144 counties across the 50 states and D.C., including all nine 2024 Connecticut planning regions <code className="font-mono text-[13.5px]">09110</code>–<code className="font-mono text-[13.5px]">09190</code>).
              </p>
              <p>
                <strong>Active Clinician Supply Filtering:</strong> We extracted 30,820 individual Medicare-billing specialists from CY 2024 <em>CMS Medicare Physician &amp; Other Practitioners — By Provider</em> across Neurology, Geriatric Medicine, Geriatric Psychiatry, Neuropsychiatry, and Clinical Psychology, isolating active dementia caseload via <code className="font-mono text-[13.5px]">Bene_CC_BH_Alz_NonAlzdem_V2_Pct</code>. We joined 6,378 outpatient service records from <em>CMS By Provider &amp; Service</em> identifying clinicians billing <code className="font-mono text-[13.5px]">CPT 99483</code> (comprehensive cognitive assessment and care planning) and <code className="font-mono text-[13.5px]">CPT 96132</code> (neuropsychological evaluation), plus realized anti-amyloid infusion sites (<code className="font-mono text-[13.5px]">J0174</code> lecanemab, <code className="font-mono text-[13.5px]">J0175</code> donanemab) and amyloid PET radiotracer sites (<code className="font-mono text-[13.5px]">A9586</code>, <code className="font-mono text-[13.5px]">Q9982</code>, <code className="font-mono text-[13.5px]">Q9983</code>). These were merged with 477 individual <code className="font-mono text-[13.5px]">2084B0040X</code> Behavioral Neurologists from NPPES, 37 NIA ADRCs (35 P30, 2 P20), 525 CMS GUIDE Model sites (October 2026 workbook), 20 VA GRECCs, 13,598 CMS Provider of Services hospitals (MRI, PET, geriatric psychiatry flags), and December 2026 HRSA HPSA shortage scores.
              </p>
              <p>
                <strong>Population &amp; Epidemiological Denominators:</strong> County age-sex-race counts (`65–74`, `75–84`, `85+`) were drawn from the 2024 Census County Population Estimates (61,179,918 older adults), paired with CHAP age-sex-race ADRD risk models (Dhana et al., 2023; 6,712,181 prevalent cases, 10.97%), 2024 CMS Geographic Variation Medicare Advantage rates, 2023 NCHS Urban–Rural classifications, and 2025 CDC PLACES cognitive and transportation vulnerability indicators.
              </p>
            </section>

            {/* 3. Mathematical Formulation */}
            <section id="sec-3" className="scroll-mt-16 space-y-4">
              <h2 className="text-[21px] font-medium tracking-[-0.01em] text-[var(--ink-primary)] border-b border-[var(--border-hairline)] pb-1.5">
                3. Mathematical Formulation
              </h2>

              <p>
                <strong>Layer 1 — Effective Annual New-Patient Evaluation Slots (<em>S<sub>j</sub></em>):</strong> Accounting for 60–90 minute initial cognitive workups and existing return-patient panels, verified clinician FTEs in county <em>j</em> are converted into annual new-patient cognitive evaluation slots across four clinical tiers:
              </p>
              <FormulaBox>
                S_j = 220 · FTE_(j,T1) + 58 · FTE_(j,T2A) + 22 · FTE_(j,T2B) + 36 · FTE_(j,T3)
              </FormulaBox>
              <p className="text-[14.5px] text-[var(--ink-secondary)]">
                Nationally, Tier 1 Behavioral Neurology/ADRC (538.6 FTEs), Tier 2A Dementia-Active Neurology (10,791.9 FTEs), Tier 2B Moderate/MA-adjusted Neurology (4,644.0 FTEs), and Tier 3 Geriatrics &amp; Geriatric Psychiatry (1,940.0 FTEs) total <strong>17,914.5 active physician FTEs</strong> (969,100 annual new-patient evaluation slots), plus 3,664.0 Clinical Neuropsychologist FTEs tracked as an allied testing overlay.
              </p>

              <p>
                <strong>Layer 2 — Annual Incident Evaluation Demand (<em>D<sub>i</sub></em>):</strong> Annual first-appointment demand in county <em>i</em> combines CHAP age-specific annual ADRD incidence (4, 32, and 76 per 1,000 for ages 65–74, 75–84, and 85+), county demographic risk scalar <em>φ<sub>i</sub></em>, MCI/non-AD diagnostic funnel expansion (<em>γ</em><sub>MCI</sub> = 0.65), and NCHS urban–rural PCP referral propensity <em>r<sub>i</sub></em> ∈ [0.24, 0.38]:
              </p>
              <FormulaBox>
                D_i = (0.004 · P_(i,65–74) + 0.032 · P_(i,75–84) + 0.076 · P_(i,85+)) · φ_i · (1 + 0.65) · r_i · δ_scenario
              </FormulaBox>

              <p>
                <strong>Layer 3 — Huff-Modified 3SFCA Spatial Competition:</strong> Across pairwise Boscoe-adjusted road distances <em>d<sub>ij</sub></em> = 1.417 · <em>d</em><sup>gc</sup><sub><em>ij</em></sub> between population-weighted county centroids, residents within catchment cutoff <em>d</em><sub>max</sub> ∈ &#123;30, 60, 90, 120&#125; miles (150-mile floor for NIA ADRCs) distribute demand by Gaussian distance decay <em>f</em>(<em>d<sub>ij</sub></em>) and hub attractiveness <em>A<sub>j</sub></em> = <em>S<sub>j</sub></em><sup>0.85</sup>(1 + 0.50 · 𝕀<sub>ADRC,<em>j</em></sub>):
              </p>
              <FormulaBox>
                G_ij = [ A_j · f(d_ij) ] / [ Σ_(k: d_ik ≤ d_max) A_k · f(d_ik) ] ,    Σ_j G_ij = 1
                {'\n'}ρ_j = ( Σ_i G_ij · D_i ) / S_j ,    ρ_(i,base) = Σ_j G_ij · ρ_j ,    p_(cross,i) = 1 − G_ii
              </FormulaBox>

              <p>
                <strong>Layer 4 — Bounded Kingman Queuing Saturation &amp; Monte Carlo Uncertainty:</strong> To capture super-linear queuing congestion while reflecting real-world panel closures and waitlist reneging at extreme utilization, effective scenario utilization <em>ρ</em><sub><em>i</em>,eff</sub> = <em>ρ</em><sub><em>i</em>,base</sub> · (<em>m</em><sub>demand</sub> / <em>m</em><sub>supply</sub>) maps to median wait days (<em>W</em><sub>50,<em>i</em></sub>):
              </p>
              <FormulaBox>
                W_(50,i) = min( W_cap , [ W_min + τ_tier · (94.68 · ρ_(i,eff)^1.495) / (1 + 0.40 · max(0, ρ_(i,eff) − 1.65)) + 11.0 · p_(cross,i) ] · m_payer )
              </FormulaBox>
              <p className="text-[14.5px] text-[var(--ink-secondary)]">
                Parameters were fitted via constrained non-linear least squares (<code className="font-mono text-[12.5px]">κ = 1.4952 &gt; η = 1.00</code>, ensuring strict monotonicity across all utilization levels), followed by 1,000 vectorized Monte Carlo draws per county to derive interquartile ranges (<code className="font-mono text-[12.5px]">P25–P75</code>) and Data-Confidence Grades A–D.
              </p>
            </section>

            {/* 4. Empirical Results */}
            <section id="sec-4" className="scroll-mt-16 space-y-6">
              <h2 className="text-[21px] font-medium tracking-[-0.01em] text-[var(--ink-primary)] border-b border-[var(--border-hairline)] pb-1.5">
                4. Empirical Results
              </h2>

              <h3 className="font-sans text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-secondary)]">
                4.1 Calibration Performance Against Published Literature
              </h3>
              <p>
                Table 1 demonstrates close agreement between calibrated model outputs and independent empirical anchors. The baseline national weighted mean (<strong>122.8 days</strong>) aligns within 2.2 days of Knox et al.&rsquo;s (2026) 125-day secret-shopper cognitive-care benchmark, reproduces longer queues at specialized academic memory hubs (<strong>150.1 days</strong>) than community neurology clinics (<strong>117.9 days</strong>), and matches Lin et al.&rsquo;s (2025) 34-day Medicare general-neurology median (<strong>34.2 days</strong>) and Laffargue et al.&rsquo;s (2026) 49.7-day commercial mean.
              </p>

              {/* Table 1 */}
              <div className="font-sans my-4">
                <div className="text-[11.5px] font-semibold text-[var(--ink-primary)] mb-2">
                  Table 1. Empirical Calibration Performance Against Published Wait-Time Benchmarks
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse border-t-[1.5px] border-b-[1.5px] border-[var(--ink-primary)] text-[11.5px] font-tabular">
                    <thead>
                      <tr className="border-b border-[var(--ink-primary)] text-[9.5px] font-mono uppercase tracking-[0.08em] text-[var(--ink-secondary)]">
                        <th className="py-2 pr-3 font-medium">Empirical Benchmark</th>
                        <th className="py-2 px-3 font-medium">Study Design</th>
                        <th className="py-2 px-3 font-medium text-right">Target</th>
                        <th className="py-2 px-3 font-medium text-right">Model</th>
                        <th className="py-2 pl-3 font-medium">Calibration Role</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-hairline)]">
                      <tr>
                        <td className="py-2 pr-3 font-medium">Knox et al. (2026) <em>JAMA Netw Open</em></td>
                        <td className="py-2 px-3 text-[var(--ink-secondary)]">Secret-shopper (<em>N</em>=150), cognitive visit</td>
                        <td className="py-2 px-3 font-mono text-right">125.0d</td>
                        <td className="py-2 px-3 font-mono font-semibold text-right">122.8d</td>
                        <td className="py-2 pl-3 text-[var(--ink-secondary)]">Primary memory-care baseline</td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 font-medium">Knox et al. — Academic / Memory Hubs</td>
                        <td className="py-2 px-3 text-[var(--ink-secondary)]">Specialized memory centers</td>
                        <td className="py-2 px-3 font-mono text-right">148.0d</td>
                        <td className="py-2 px-3 font-mono font-semibold text-right">150.1d</td>
                        <td className="py-2 pl-3 text-[var(--ink-secondary)]">Tier 1 / ADRC attraction check</td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 font-medium">Knox et al. — Community Neurology</td>
                        <td className="py-2 px-3 text-[var(--ink-secondary)]">Non-ADRC community practices</td>
                        <td className="py-2 px-3 font-mono text-right">109.0d</td>
                        <td className="py-2 px-3 font-mono font-semibold text-right">117.9d</td>
                        <td className="py-2 pl-3 text-[var(--ink-secondary)]">Community hub check</td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 font-medium">Lin et al. (2025) <em>Neurology</em></td>
                        <td className="py-2 px-3 text-[var(--ink-secondary)]">Medicare FFS claims (<em>N</em>=163,313)</td>
                        <td className="py-2 px-3 font-mono text-right">34.0d (+11d)</td>
                        <td className="py-2 px-3 font-mono font-semibold text-right">34.2d (+11d)</td>
                        <td className="py-2 pl-3 text-[var(--ink-secondary)]">General neurology lower bound</td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 font-medium">Laffargue et al. (2026) <em>Neurology</em></td>
                        <td className="py-2 px-3 text-[var(--ink-secondary)]">Commercial claims (<em>N</em>=114,034)</td>
                        <td className="py-2 px-3 font-mono text-right">49.7d mean</td>
                        <td className="py-2 px-3 font-mono font-semibold text-right">49.7d</td>
                        <td className="py-2 pl-3 text-[var(--ink-secondary)]">Commercial pathway skew</td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 font-medium">AMN Healthcare Survey (2025)</td>
                        <td className="py-2 px-3 text-[var(--ink-secondary)]">15-metro survey (<em>N</em>=1,391)</td>
                        <td className="py-2 px-3 font-mono text-right">2.0×–5.4×</td>
                        <td className="py-2 px-3 font-mono font-semibold text-right">2.40×</td>
                        <td className="py-2 pl-3 text-[var(--ink-secondary)]">Cross-metro dispersion bound</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <h3 className="font-sans text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-secondary)] pt-2">
                4.2 The J-Shaped Urban–Rural Wait-Time Curve
              </h3>
              <p>
                Stratifying all 3,144 counties across the 6-level NCHS urban–rural continuum (Table 2) reveals a <strong>J-shaped access curve</strong>. Large Central Metros (<em>N</em> = 67; e.g.,{' '}
                <CountyLink fips="36061" label="New York County, NY" onInspect={onInspectCounty} /> at 91d median or{' '}
                <CountyLink fips="06037" label="Los Angeles County, CA" onInspect={onInspectCounty} /> at 131d median) house 47.2% of national specialist FTEs (8,460.4 FTEs), yet experience a <em>longer</em> median wait (<strong>110 days</strong>) than Large Fringe Metros (<strong>101 days</strong>) because academic memory centers act as multi-county referral magnets. At the rural extreme, the nation&rsquo;s <strong>1,300 Noncore Rural counties</strong> (4.11M older adults) possess just <strong>64.0 active dementia-capable specialist FTEs in total</strong> (3,800 annual slots nationwide). Rural residents travel an average of 44.5 miles to the nearest specialist (235.0 miles to an NIA ADRC), face a <strong>143-day</strong> median wait (181.8-day mean; e.g.,{' '}
                <CountyLink fips="30033" label="Garfield County, MT" onInspect={onInspectCounty} /> at 327d median and 175 mi travel), and account for 249 of the nation&rsquo;s 297 Access Deserts.
              </p>

              {/* Table 2 */}
              <div className="font-sans my-4">
                <div className="text-[11.5px] font-semibold text-[var(--ink-primary)] mb-2">
                  Table 2. Baseline Supply, Demand, Travel Distance, and Projected Wait Times by NCHS Urban–Rural Class (2026)
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse border-t-[1.5px] border-b-[1.5px] border-[var(--ink-primary)] text-[11px] font-tabular">
                    <thead>
                      <tr className="border-b border-[var(--ink-primary)] text-[9px] font-mono uppercase tracking-[0.07em] text-[var(--ink-secondary)]">
                        <th className="py-2 pr-2 font-medium">NCHS 2023 Class</th>
                        <th className="py-2 px-2 font-medium text-right">Counties</th>
                        <th className="py-2 px-2 font-medium text-right">Pop 65+</th>
                        <th className="py-2 px-2 font-medium text-right">Eval Demand</th>
                        <th className="py-2 px-2 font-medium text-right">Spec. FTEs</th>
                        <th className="py-2 px-2 font-medium text-right">Spec. Dist</th>
                        <th className="py-2 px-2 font-medium text-right">Median (IQR)</th>
                        <th className="py-2 px-2 font-medium text-right">&gt;180d (%)</th>
                        <th className="py-2 pl-2 font-medium text-right">Deserts (65+)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-hairline)]">
                      <tr>
                        <td className="py-2 pr-2 font-medium">1. Large Central Metro</td>
                        <td className="py-2 px-2 font-mono text-right">67</td>
                        <td className="py-2 px-2 font-mono text-right">16.64M</td>
                        <td className="py-2 px-2 font-mono text-right">258.1k</td>
                        <td className="py-2 px-2 font-mono text-right">8,460.4</td>
                        <td className="py-2 px-2 font-mono text-right">0.0 mi</td>
                        <td className="py-2 px-2 font-mono font-semibold text-right">110d (90–130)</td>
                        <td className="py-2 px-2 font-mono text-right">3.0%</td>
                        <td className="py-2 pl-2 font-mono text-right">0 (0k)</td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-2 font-medium">2. Large Fringe Metro</td>
                        <td className="py-2 px-2 font-mono text-right">368</td>
                        <td className="py-2 px-2 font-mono text-right">15.37M</td>
                        <td className="py-2 px-2 font-mono text-right">201.7k</td>
                        <td className="py-2 px-2 font-mono text-right">3,589.7</td>
                        <td className="py-2 px-2 font-mono text-right">1.4 mi</td>
                        <td className="py-2 px-2 font-mono font-semibold text-right">101d (93–121)</td>
                        <td className="py-2 px-2 font-mono text-right">3.8%</td>
                        <td className="py-2 pl-2 font-mono text-right">0 (0k)</td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-2 font-medium">3. Medium Metro</td>
                        <td className="py-2 px-2 font-mono text-right">395</td>
                        <td className="py-2 px-2 font-mono text-right">13.32M</td>
                        <td className="py-2 px-2 font-mono text-right">157.7k</td>
                        <td className="py-2 px-2 font-mono text-right">3,832.0</td>
                        <td className="py-2 px-2 font-mono text-right">1.9 mi</td>
                        <td className="py-2 px-2 font-mono font-semibold text-right">113d (93–152)</td>
                        <td className="py-2 px-2 font-mono text-right">18.0%</td>
                        <td className="py-2 pl-2 font-mono text-right">0 (0k)</td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-2 font-medium">4. Small Metro</td>
                        <td className="py-2 px-2 font-mono text-right">356</td>
                        <td className="py-2 px-2 font-mono text-right">5.90M</td>
                        <td className="py-2 px-2 font-mono text-right">61.5k</td>
                        <td className="py-2 px-2 font-mono text-right">1,484.2</td>
                        <td className="py-2 px-2 font-mono text-right">2.6 mi</td>
                        <td className="py-2 px-2 font-mono font-semibold text-right">127d (102–167)</td>
                        <td className="py-2 px-2 font-mono text-right">23.0%</td>
                        <td className="py-2 pl-2 font-mono text-right">1 (7.1k)</td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-2 font-medium">5. Micropolitan</td>
                        <td className="py-2 px-2 font-mono text-right">658</td>
                        <td className="py-2 px-2 font-mono text-right">5.85M</td>
                        <td className="py-2 px-2 font-mono text-right">53.6k</td>
                        <td className="py-2 px-2 font-mono text-right">484.2</td>
                        <td className="py-2 px-2 font-mono text-right">20.5 mi</td>
                        <td className="py-2 px-2 font-mono font-semibold text-right">128d (102–195)</td>
                        <td className="py-2 px-2 font-mono text-right">37.4%</td>
                        <td className="py-2 pl-2 font-mono text-right">47 (222.6k)</td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-2 font-medium">6. Noncore (Rural)</td>
                        <td className="py-2 px-2 font-mono text-right">1,300</td>
                        <td className="py-2 px-2 font-mono text-right">4.11M</td>
                        <td className="py-2 px-2 font-mono text-right">35.2k</td>
                        <td className="py-2 px-2 font-mono text-right">64.0</td>
                        <td className="py-2 px-2 font-mono text-right">44.5 mi</td>
                        <td className="py-2 px-2 font-mono font-semibold text-right">143d (110–212)</td>
                        <td className="py-2 px-2 font-mono text-right">44.6%</td>
                        <td className="py-2 pl-2 font-mono text-right">249 (358.8k)</td>
                      </tr>
                      <tr className="border-t border-[var(--ink-primary)] font-semibold bg-[var(--bg-canvas)]/45">
                        <td className="py-2 pr-2">All U.S. Counties</td>
                        <td className="py-2 px-2 font-mono text-right">3,144</td>
                        <td className="py-2 px-2 font-mono text-right">61.18M</td>
                        <td className="py-2 px-2 font-mono text-right">767.7k</td>
                        <td className="py-2 px-2 font-mono text-right">17,914.5</td>
                        <td className="py-2 px-2 font-mono text-right">6.0 mi</td>
                        <td className="py-2 px-2 font-mono text-right">112d (94–138)</td>
                        <td className="py-2 px-2 font-mono text-right">31.6%</td>
                        <td className="py-2 pl-2 font-mono text-right">297 (588.5k)</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <h3 className="font-sans text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-secondary)] pt-2">
                4.3 Regional Disparities &amp; Policy Counterfactuals
              </h3>
              <p>
                Regionally, the <strong>Northeast</strong> achieves the lowest weighted median wait (<strong>95 days</strong>; 1.8 mi average specialist distance; 2 desert counties), whereas the <strong>South</strong> faces the highest regional median wait (<strong>126 days</strong> across 23.28M older adults), and the <strong>Midwest</strong> (128 deserts) and <strong>West</strong> (121 deserts; 290.6k older adults) concentrate 83.8% of geographic access deserts.
              </p>
              <p>
                In national policy counterfactuals (Table 3), an unscreened anti-amyloid DMT referral surge (`3.0×` demand) drives the national median wait from <strong>112 days to 327 days</strong>, placing <strong>99.4% of U.S. older adults</strong> in counties exceeding 6-month waits. Primary-care <strong>blood-based biomarker (BBBM) triage</strong> (`1.35×` net demand) cuts that backlog in half to <strong>159 days</strong>, and combining <strong>BBBM triage + CMS GUIDE interdisciplinary care navigation + expanded rural tele-neurology</strong> reduces the national median wait to <strong>107 days</strong>—demonstrating that biomarker gating and team-based intake can completely absorb DMT demand surges without waiting decades to train new behavioral neurologists.
              </p>

              {/* Table 3 */}
              <div className="font-sans my-4">
                <div className="text-[11.5px] font-semibold text-[var(--ink-primary)] mb-2">
                  Table 3. Counterfactual Policy &amp; Clinical Triage Simulations Across All 3,144 U.S. Counties
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse border-t-[1.5px] border-b-[1.5px] border-[var(--ink-primary)] text-[11.5px] font-tabular">
                    <thead>
                      <tr className="border-b border-[var(--ink-primary)] text-[9.5px] font-mono uppercase tracking-[0.07em] text-[var(--ink-secondary)]">
                        <th className="py-2 pr-3 font-medium">Counterfactual Scenario</th>
                        <th className="py-2 px-2.5 font-medium text-right">Median (IQR)</th>
                        <th className="py-2 px-2.5 font-medium text-right">Mean</th>
                        <th className="py-2 px-2.5 font-medium text-right">Counties &gt;180d</th>
                        <th className="py-2 px-2.5 font-medium text-right">65+ &gt;180d</th>
                        <th className="py-2 pl-2.5 font-medium text-right">Deserts</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-hairline)]">
                      <tr>
                        <td className="py-2 pr-3 font-medium">2026 Baseline (Memory-Active + Geriatrics, 90 mi, FFS)</td>
                        <td className="py-2 px-2.5 font-mono font-semibold text-right">112d (94–138)</td>
                        <td className="py-2 px-2.5 font-mono text-right">126.3d</td>
                        <td className="py-2 px-2.5 font-mono text-right">995</td>
                        <td className="py-2 px-2.5 font-mono text-right">10.8%</td>
                        <td className="py-2 pl-2.5 font-mono text-right">297</td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 font-medium">Dedicated Memory Center / Behavioral Neuro Only</td>
                        <td className="py-2 px-2.5 font-mono font-semibold text-right">153d (133–174)</td>
                        <td className="py-2 px-2.5 font-mono text-right">157.5d</td>
                        <td className="py-2 px-2.5 font-mono text-right">1,376</td>
                        <td className="py-2 px-2.5 font-mono text-right">19.5%</td>
                        <td className="py-2 pl-2.5 font-mono text-right">297</td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 font-medium">Any General Neurologist (Claims Lower Bound)</td>
                        <td className="py-2 px-2.5 font-mono font-semibold text-right">34d (30–40)</td>
                        <td className="py-2 px-2.5 font-mono text-right">38.9d</td>
                        <td className="py-2 px-2.5 font-mono text-right">105</td>
                        <td className="py-2 px-2.5 font-mono text-right">0.6%</td>
                        <td className="py-2 pl-2.5 font-mono text-right">297</td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 font-medium">Medicare Advantage (+Network &amp; Prior-Auth Friction)</td>
                        <td className="py-2 px-2.5 font-mono font-semibold text-right">138d (114–172)</td>
                        <td className="py-2 px-2.5 font-mono text-right">153.4d</td>
                        <td className="py-2 px-2.5 font-mono text-right">1,410</td>
                        <td className="py-2 px-2.5 font-mono text-right">20.4%</td>
                        <td className="py-2 pl-2.5 font-mono text-right">297</td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 font-medium">Strict Local Travel Limit (30-Mile Catchment)</td>
                        <td className="py-2 px-2.5 font-mono font-semibold text-right">152d (113–218)</td>
                        <td className="py-2 px-2.5 font-mono text-right">178.8d</td>
                        <td className="py-2 px-2.5 font-mono text-right">1,822</td>
                        <td className="py-2 px-2.5 font-mono text-right">34.5%</td>
                        <td className="py-2 pl-2.5 font-mono text-right">1,462</td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 font-medium">Extended Regional Travel Limit (120-Mile Catchment)</td>
                        <td className="py-2 px-2.5 font-mono font-semibold text-right">105d (87–125)</td>
                        <td className="py-2 px-2.5 font-mono text-right">115.5d</td>
                        <td className="py-2 px-2.5 font-mono text-right">715</td>
                        <td className="py-2 px-2.5 font-mono text-right">6.3%</td>
                        <td className="py-2 pl-2.5 font-mono text-right">164</td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 font-medium text-[var(--accent-oxblood)]">DMT Surge — Unscreened Brief Cognitive Screen (3.0×)</td>
                        <td className="py-2 px-2.5 font-mono font-semibold text-right text-[var(--accent-oxblood)]">327d (292–370)</td>
                        <td className="py-2 px-2.5 font-mono text-right">341.6d</td>
                        <td className="py-2 px-2.5 font-mono text-right">3,108</td>
                        <td className="py-2 px-2.5 font-mono text-right">99.4%</td>
                        <td className="py-2 pl-2.5 font-mono text-right">297</td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 font-medium">DMT Surge + Blood-Based Biomarker (BBBM) Triage (1.35×)</td>
                        <td className="py-2 px-2.5 font-mono font-semibold text-right">159d (129–201)</td>
                        <td className="py-2 px-2.5 font-mono text-right">174.1d</td>
                        <td className="py-2 px-2.5 font-mono text-right">1,736</td>
                        <td className="py-2 px-2.5 font-mono text-right">36.1%</td>
                        <td className="py-2 pl-2.5 font-mono text-right">297</td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 font-medium">Baseline + CMS GUIDE Care Navigation &amp; APC Triage</td>
                        <td className="py-2 px-2.5 font-mono font-semibold text-right">79d (69–96)</td>
                        <td className="py-2 px-2.5 font-mono text-right">90.6d</td>
                        <td className="py-2 px-2.5 font-mono text-right">567</td>
                        <td className="py-2 px-2.5 font-mono text-right">3.8%</td>
                        <td className="py-2 pl-2.5 font-mono text-right">297</td>
                      </tr>
                      <tr className="bg-[var(--bg-canvas)]/45">
                        <td className="py-2 pr-3 font-semibold text-[var(--accent-sage)]">DMT Surge + Combined BBBM + GUIDE + Tele-Neurology</td>
                        <td className="py-2 px-2.5 font-mono font-semibold text-right text-[var(--accent-sage)]">107d (90–131)</td>
                        <td className="py-2 px-2.5 font-mono text-right">119.3d</td>
                        <td className="py-2 px-2.5 font-mono text-right">819</td>
                        <td className="py-2 px-2.5 font-mono text-right">8.6%</td>
                        <td className="py-2 pl-2.5 font-mono text-right">297</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            {/* 5. Discussion & Limitations */}
            <section id="sec-5" className="scroll-mt-16 space-y-4">
              <h2 className="text-[21px] font-medium tracking-[-0.01em] text-[var(--ink-primary)] border-b border-[var(--border-hairline)] pb-1.5">
                5. Discussion, Limitations &amp; Future Telemetry
              </h2>
              <p>
                A credible public-health decision tool must distinguish <strong>structural queuing capacity</strong> from <strong>real-time clinic calendar availability</strong>. Four clinic-level dynamics remain unobservable in open federal datasets: (1) short-notice cancellations and clinician-to-clinician acuity fast-tracking; (2) silent panel closures and mandatory pre-visit diagnostic gates (such as requiring brain MRI and formal neuropsychology batteries before scheduling); (3) plan-specific Medicare Advantage HMO and Medicaid MCO narrow or &ldquo;ghost&rdquo; networks; and (4) water or mountain barriers (e.g., Puget Sound ferries, Appalachian passes) where uniform 1.417× straight-line circuity understates true driving time.
              </p>
              <p>
                Future releases of the Atlas can progressively narrow county uncertainty intervals by incorporating OpenStreetMap (`OSRM`/`Valhalla`) drive-time matrices, county-level 100% FFS + Medicare Advantage diagnosed incidence from the NIA-funded <em>NORC Dementia DataHub</em>, mandatory state Medicaid secret-shopper wait-time feeds taking effect under <em>CMS-2439-F</em> in July 2028, and moderated opt-in clinic/patient &ldquo;third-next-available appointment&rdquo; telemetry blended via empirical Bayesian shrinkage.
              </p>
            </section>

            {/* 6. References */}
            <section id="sec-6" className="scroll-mt-16 space-y-3 pt-2 border-t border-[var(--border-hairline)]">
              <h2 className="text-[19px] font-medium tracking-[-0.01em] text-[var(--ink-primary)]">
                6. References
              </h2>
              <ol className="font-sans list-decimal pl-5 space-y-1.5 text-[12px] leading-[1.6] text-[var(--ink-secondary)]">
                <li>
                  <strong className="text-[var(--ink-primary)]">Knox JC, Chen Y, Pruzin JJ.</strong> Wait times for initial cognitive care appointments. <em>JAMA Network Open</em>. 2026;9(10):e2639836. doi:10.1001/jamanetworkopen.2026.39836
                </li>
                <li>
                  <strong className="text-[var(--ink-primary)]">Lin CC, Muthukumar L, Reynolds EL, Hill CE, Esper GJ, Callaghan BC.</strong> Wait time to see a neurologist after referral among Medicare participants. <em>Neurology</em>. 2025;104(4). doi:10.1212/WNL.0000000000210217
                </li>
                <li>
                  <strong className="text-[var(--ink-primary)]">Laffargue EK, Van Der Goes DN, Wilson AM, Parziale SD, Sico JJ, Ney JP.</strong> Neurology wait times after primary care or emergency department visits among the commercially insured population in the United States: 2019–2023. <em>Neurology</em>. 2026. doi:10.1212/WNL.0000000000218008
                </li>
                <li>
                  <strong className="text-[var(--ink-primary)]">Mattke S, Hanson M.</strong> Expected wait times for access to a disease-modifying Alzheimer&rsquo;s treatment in the United States. <em>Alzheimer&rsquo;s &amp; Dementia</em>. 2022;18(5):1071–1074.
                </li>
                <li>
                  <strong className="text-[var(--ink-primary)]">Liu JL, Hlavka JP, Hillestad R, Mattke S.</strong> <em>Assessing the Preparedness of the U.S. Health Care System Infrastructure for an Alzheimer&rsquo;s Treatment</em>. RAND Corporation; 2017. RR-2272.
                </li>
                <li>
                  <strong className="text-[var(--ink-primary)]">Dhana K, Beck T, Desai P, Wilson RS, Evans DA, Rajan KB.</strong> Prevalence of Alzheimer&rsquo;s disease dementia in the 50 US states and 3142 counties. <em>Alzheimer&rsquo;s &amp; Dementia</em>. 2023;19(10):4330–4337.
                </li>
                <li>
                  <strong className="text-[var(--ink-primary)]">Alzheimer&rsquo;s Association.</strong> 2024–2026 <em>Alzheimer&rsquo;s Disease Facts and Figures</em>. <em>Alzheimer&rsquo;s &amp; Dementia</em>. 2024–2026.
                </li>
                <li>
                  <strong className="text-[var(--ink-primary)]">Wan N, Zou B, Sternberg T.</strong> A three-step floating catchment area method for analyzing spatial access to health services. <em>Int J Geogr Inf Sci</em>. 2012;26(6):1073–1089.
                </li>
                <li>
                  <strong className="text-[var(--ink-primary)]">Boscoe FP, Henry KA, Zdeb MS.</strong> A nationwide comparison of driving distance versus straight-line distance to hospitals. <em>Prof Geogr</em>. 2012;64(2):188–196.
                </li>
                <li>
                  <strong className="text-[var(--ink-primary)]">Kingman JFC.</strong> The single server queue in heavy traffic. <em>Math Proc Camb Philos Soc</em>. 1961;57(4):902–904.
                </li>
                <li>
                  <strong className="text-[var(--ink-primary)]">AMN Healthcare / Merritt Hawkins.</strong> <em>2025 Survey of Physician Appointment Wait Times</em>. AMN Healthcare; 2025.
                </li>
                <li>
                  <strong className="text-[var(--ink-primary)]">Centers for Medicare &amp; Medicaid Services (CMS).</strong> <em>Medicare Physician &amp; Other Practitioners (CY 2024)</em>; <em>GUIDE Model Participant List (Oct 2026)</em>; <em>Provider of Services QIES (Q3 2026)</em>; <em>Medicaid Managed Care Access Final Rule (CMS-2439-F)</em>.
                </li>
                <li>
                  <strong className="text-[var(--ink-primary)]">U.S. Census Bureau.</strong> <em>County Population by Characteristics: 2020–2024</em>; <em>2024 TIGER/Line Cartographic Boundaries</em>; <em>2020 Centers of Population</em>.
                </li>
              </ol>
            </section>
          </div>
        </article>
      </div>
    </div>
  )
}

function FormulaBox({ children }: { children: React.ReactNode }) {
  return (
    <pre className="my-3 py-3 px-4 bg-[var(--bg-canvas)] border-l-2 border-[var(--ink-primary)] font-mono text-[12px] leading-[1.65] text-[var(--ink-primary)] overflow-x-auto whitespace-pre-wrap">
      {children}
    </pre>
  )
}

function CountyLink({
  fips,
  label,
  onInspect,
}: {
  fips: string
  label: string
  onInspect: (fips: string) => void
}) {
  return (
    <button
      type="button"
      onClick={() => onInspect(fips)}
      className="font-sans text-[13.5px] font-medium text-[var(--ink-primary)] underline decoration-[var(--border-strong)] underline-offset-3 hover:decoration-[var(--accent-terracotta)] hover:text-[var(--accent-terracotta)] transition cursor-pointer"
      title={`Open ${label} (FIPS ${fips}) in the interactive Atlas`}
    >
      {label}
    </button>
  )
}
