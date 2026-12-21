# Estimating County-Level Wait Times for Initial Specialist Memory Care Evaluations in the United States: A Spatial-Queuing Microsimulation Using Open Federal Data

**Working Paper · Health Services Research & Spatial Epidemiology · December 2026**  
**Interactive Companion & Data Explorer:** [https://memory-care-wait-atlas.vercel.app](https://memory-care-wait-atlas.vercel.app)

---

## Abstract

**Background:** Timely specialist evaluation for cognitive impairment and Alzheimer's disease and related dementias (ADRD) has become a decisive bottleneck in U.S. geriatric care, particularly following the introduction of anti-amyloid disease-modifying therapies (DMTs) requiring biomarker confirmation within narrow early-stage clinical windows. Yet no public, national, county-level registry measures outpatient appointment wait times for specialist memory care in the United States.

**Objective:** To construct and empirically calibrate an open-data spatial-queuing microsimulation that estimates prospective scheduling wait times (and interquartile uncertainty ranges) for a first outpatient specialist memory evaluation across all 3,144 U.S. counties, while strictly separating geographic travel distance from destination-clinic queue congestion.

**Data & Methods:** We harmonized 21 freely available federal and peer-reviewed datasets ($0 licensing), anchoring clinician supply on 30,820 active Medicare-participating specialists (CY 2024 CMS Medicare Physician & Other Practitioners), 6,378 cognitive/biomarker service utilization records (`CPT 99483`, `96132`, `J0174`, `J0175`, amyloid PET tracers), 477 NPPES behavioral neurologists (`2084B0040X`), 37 NIA Alzheimer's Disease Research Centers (ADRCs), 525 CMS GUIDE Model sites, and 13,598 CMS Provider of Services hospitals—adjusted for county Medicare Advantage penetration (`MA_PRTCPTN_RATE`) to correct Fee-for-Service `<11` cell suppression. Annual new-evaluation demand was derived by applying Chicago Health and Aging Project (CHAP) age-specific ADRD incidence rates to 2024 Census county populations (61.18 million adults aged 65+), scaled by county demographic risk, Mild Cognitive Impairment (MCI) diagnostic funnel expansion, and urban-rural primary-care referral propensity. Cross-county patient flows were modeled using a Huff-modified Three-Step Floating Catchment Area (3SFCA) across population-weighted centroids (Boscoe `1.417×` road circuity) and mapped to calendar wait days via a bounded multi-server Kingman queuing curve calibrated against national secret-shopper and claims benchmarks, with 1,000-draw Monte Carlo uncertainty propagation.

**Results:** Across 3,144 U.S. counties (6.71 million prevalent ADRD cases; 767,700 projected annual specialist evaluation requests against 969,100 effective new-patient slots from 17,914.5 dementia-active FTEs), the baseline 2026 population-weighted median wait for an initial memory-active specialist evaluation is **112 days** (interquartile range [IQR]: 94–138 days; weighted mean: **126.3 days**)—**5.3 times** the 21-calendar-day (15-business-day) statutory timely-access benchmark. Wait times follow a J-shaped urban-rural curve: Large Central Metros exhibit longer median queues (**110 days**) than Large Fringe Metros (**101 days**) due to multi-county referral concentration at academic memory hubs, while Noncore Rural counties ($N = 1,300$; only 64.0 local specialist FTEs nationwide) face **143-day** median waits (mean: 181.8 days), 44.5-mile average travel to the nearest specialist (235.0 miles to an NIA ADRC), and contain 249 of the nation's **297 specialist access deserts** (>90 miles; 588,503 older adults). In counterfactual policy simulations, an unscreened DMT referral surge triples national median waits to **327 days** (pushing 99.4% of older adults above 180-day waits). Primary-care blood-based biomarker (BBBM) triage halves that surge to **159 days**, and combining BBBM triage with CMS GUIDE interdisciplinary navigation and expanded rural tele-neurology reduces national median wait times to **107 days**—fully absorbing the DMT demand shock below current baseline congestion.

**Conclusions:** Although real-time clinic scheduling calendars remain unobservable in public data, combining CMS dementia-caseload filtering, spatial Huff-3SFCA competition, and empirically calibrated queuing curves yields a rigorous, transparent public-health instrument for identifying dementia care deserts and stress-testing workforce and biomarker-triage policies.

---

## 1. Introduction

### 1.1 The Measurement Gap in Outpatient Cognitive Care Access
For the estimated 6.7 to 7.2 million older Americans living with Alzheimer's disease and related dementias (ADRD)—and millions more experiencing Mild Cognitive Impairment (MCI)—a formal evaluation by a dementia-capable specialist (behavioral neurologist, academic memory clinic, dementia-active general neurologist, geriatrician, or geriatric psychiatrist) serves as the gateway to differential diagnosis, care-partner planning, clinical trial enrollment, and disease-modifying therapies (DMTs). Unlike traditional symptomatic management, monoclonal anti-amyloid antibodies (lecanemab and donanemab) carry strict early-stage eligibility criteria (MCI or mild dementia with confirmed amyloid pathology and baseline brain MRI), transforming multi-month scheduling backlogs from an inconvenience into irreversible clinical disqualification as patients progress past treatment windows.

Despite the clinical stakes, a comprehensive audit of federal and state public health infrastructure reveals **no public, national, county-level dataset measuring outpatient appointment wait times for specialist memory care**. Centers for Medicare & Medicaid Services (CMS) *Care Compare* timely-care metrics track hospital Emergency Department throughput rather than ambulatory scheduling queues; Agency for Healthcare Research and Quality (AHRQ) CAHPS surveys capture subjective patient impressions without county identifiers; Health Resources and Services Administration (HRSA) Area Health Resources Files (AHRF) enumerate county physician headcounts without queue durations; and the Veterans Health Administration (VHA) *Access to Care* system reflects a closed veteran cohort governed by statutory 28-day MISSION Act community-care referrals. Meanwhile, commercial booking platforms (e.g., Zocdoc) prohibit bulk redistribution and suffer severe selection bias toward urban, commercially insured, short-notice cancellation slots.

### 1.2 Why Naive Specialist-to-Population Ratios Fail Empirically
In the absence of direct wait-time registries, policy analyses frequently rely on simple county provider-to-population ratios (e.g., licensed neurologists per 10,000 residents aged 65+). Recent empirical studies demonstrate that naive county density ratios fail as wait-time proxies for five structural reasons:

1. **Null and Inverse Density Findings in Empirical Literature:** In an analysis of 163,313 Medicare Fee-for-Service (FFS) neurology referrals, Lin et al. (*Neurology*, 2025) found a 34-day median wait (18% exceeding 90 days) and **no statistically significant association** between raw regional neurologist density and realized wait times, while crossing Hospital Referral Region (HRR) boundaries added +11 days. More strikingly, in a prospective national telephone secret-shopper survey of 150 neurology clinics specifically requesting *initial cognitive care evaluations*, Knox, Chen, and Pruzin (*JAMA Network Open*, October 2026) documented a mean quoted wait of **17.9 weeks (~125 days)** overall—**21.1 weeks (~148 days)** at specialized academic memory centers versus **15.6 weeks (~109 days)** at community neurology clinics—with **longer wait times in more densely populated urban areas**.
2. **Zero-Denominator Counties ("Neurology Deserts"):** In our national public-data census, **1,879 of 3,144 U.S. counties (59.8%)** have zero local dementia-capable specialists. Single-county ratios assign infinite congestion to rural counties while ignoring cross-county patient flows into regional hubs—conflating *travel burden* with *clinic queue length*.
3. **Numerator Inflation ("Phantom Supply"):** National Provider Identifier (NPI) registries retain retired clinicians for life and pool inpatient neuro-intensivists, stroke hospitalists, epileptologists, and headache specialists alongside cognitive specialists, inflating apparent dementia-care capacity by 3× to 5×.
4. **Stock vs. Flow Mismatch:** Wait times for *initial* diagnostic appointments are governed by annual **incident** inflows (newly symptomatic ADRD, MCI, and worried-well cognitive referrals) competing for new-patient evaluation slots, rather than total **prevalent** disease stock.
5. **The Medicare Advantage Blind Spot:** Public CMS physician utilization files cover Original Medicare (FFS) claims only and suppress provider-service cells with fewer than 11 FFS beneficiaries. Because Medicare Advantage (MA) now enrolls over half of Medicare beneficiaries nationally—and >60% in major sunbelt and urban counties—unadjusted FFS utilization counts systematically under-detect active clinicians in high-MA markets.

This paper details the data engineering, spatial-queuing formulation, empirical calibration, and national policy findings of the **U.S. Specialist Memory Care Wait-Time Atlas**, built entirely from reproducible, $0-licensed public sources.

---

## 2. Public Data Architecture & Cohort Construction

To ensure full legal reproducibility without proprietary claims licenses (e.g., IQVIA, Komodo) or redistributed American Medical Association (AMA) Masterfile fields, we constructed an automated Python extraction and harmonization pipeline integrating **21 federal and peer-reviewed data releases** standardized to **2024 U.S. Census County FIPS** ($N = 3,144$ counties and county-equivalents across the 50 states and District of Columbia, incorporating Connecticut's nine 2022–2024 planning regions `09110`–`09190`).

### 2.1 Active Dementia-Capable Specialist Supply
Rather than trusting raw specialty self-designation, we triangulated clinician activity across five public provider files:
- **CMS Medicare Physician & Other Practitioners — By Provider (CY 2024):** Extracted all 30,820 individual (`Rndrng_Prvdr_Ent_Cd == 'I'`) clinicians billing Medicare under *Neurology*, *Geriatric Medicine*, *Geriatric Psychiatry*, *Neuropsychiatry*, and *Psychologist, Clinical*, capturing each clinician's practice ZIP5, total Medicare volume, and **`Bene_CC_BH_Alz_NonAlzdem_V2_Pct`**—the exact percentage of the clinician's Medicare beneficiaries carrying an Alzheimer's or non-Alzheimer's dementia diagnosis.
- **CMS Medicare — By Provider and Service (CY 2024):** Extracted 6,378 outpatient (`Place_Of_Srvc == 'O'`) service rows identifying clinicians billing **`CPT 99483`** (60-minute comprehensive cognitive assessment and care plan design) and **`CPT 96132`** (neuropsychological testing evaluation), alongside realized anti-amyloid infusion sites (**`J0174`** lecanemab; **`J0175`** donanemab) and amyloid PET radiotracer sites (**`A9586`** florbetapir, **`Q9982`** flutemetamol, **`Q9983`** florbetaben).
- **NPPES National Subspecialty Enumeration (December 2026):** Extracted 477 individual **`2084B0040X`** (*Behavioral Neurology & Neuropsychiatry*) subspecialists across all taxonomy slots using practice `LOCATION` addresses (strictly excluding `MAILING` billing addresses).
- **Multidisciplinary Dementia Programs & Institutional Infrastructure:** Geocoded **37 NIA-funded ADRCs** (35 P30 centers and 2 exploratory P20 centers), **525 CMS GUIDE (Guiding an Improved Dementia Experience) Model** participant locations (October 2026 release; 286 organizations, 98.7% offering telehealth; 500 mapped to 50-state/DC coordinates), **20 VA Geriatric Research, Education, and Clinical Centers (GRECCs)**, **13,598 institutional records** from the Q3 2026 CMS Provider of Services (POS QIES) file (flagging hospital MRI, PET, and geriatric psychiatry units), and December 2026 **HRSA Health Professional Shortage Area (HPSA)** designations.

Practice ZIP5 locations were mapped to 2024 County FIPS via the Census 2020 ZCTA-to-County relationship file (`tab20_zcta520_county20_natl.txt`) paired with a Census Tract RUCA `CountyFIPS20` $\to$ `CountyFIPS23` crosswalk for Connecticut's planning-region transition. To prevent FFS `<11` cell suppression from undercounting clinicians in high-MA counties, active Medicare-enrolled specialists with suppressed FFS dementia percentages received a smooth MA-penetration adjustment derived from county `MA_PRTCPTN_RATE` (2024 CMS Medicare Geographic Variation Public Use File).

### 2.2 County Demographic, Epidemiological & Equity Denominators
Older-adult denominators by age (`65–74`, `75–84`, `85+`), sex, and race/ethnicity were extracted directly from the **2024 U.S. Census County Population Estimates** (`cc-est2024-alldata.csv`, `YEAR=6`; 61,179,918 adults aged 65+). County ADRD prevalence and demographic risk scalars ($\phi_i$) were anchored to published CHAP age-sex-race models (Dhana et al., *Alzheimer's & Dementia*, 2023), yielding 6,712,181 prevalent ADRD cases nationally (10.97% of adults 65+). Urban-rural status was classified via the 6-level **2023 NCHS Urban-Rural Classification Scheme for Counties** and 2023 USDA Rural-Urban Continuum Codes (RUCC), supplemented by county cognitive disability, independent-living difficulty, social isolation, and transportation barrier indicators from the **2025 CDC PLACES** release (`swc5-untb`).

---

## 3. Mathematical Formulation

### 3.1 Layer 1: Effective Annual New-Patient Evaluation Slot Capacity ($S_j$)
Initial specialist cognitive evaluations typically require 60 to 90 minutes, and outpatient neurologists and geriatricians dedicate the majority of ambulatory clinic hours to longitudinal follow-up panels and non-dementia conditions (Mattke & Hanson, 2022; Liu et al., 2017). Each verified dementia-capable clinician FTE in county $j$ is stratified into four clinical tiers and translated into annual new-patient cognitive evaluation slots ($S_j$):

$$S_j = 220\,\text{FTE}_{j,\text{T1}} + 58\,\text{FTE}_{j,\text{T2A}} + 22\,\text{FTE}_{j,\text{T2B}} + 36\,\text{FTE}_{j,\text{T3}}$$

where **Tier 1** (`220` new slots/FTE/yr) comprises Behavioral Neurologists (`2084B0040X`) and ADRC-affiliated cognitive subspecialists (`538.6` FTEs nationally); **Tier 2A** (`58` slots/FTE/yr) comprises Dementia-Active General Neurologists billing `CPT 99483` or maintaining $\ge 15\%$ ADRD beneficiary caseload (`10,791.9` FTEs); **Tier 2B** (`22` slots/FTE/yr) comprises moderate/MA-adjusted general neurologists (`4,644.0` FTEs); and **Tier 3** (`36` slots/FTE/yr) comprises active Geriatric Medicine and Geriatric Psychiatry specialists (`1,940.0` FTEs). Clinical Neuropsychologists (`3,664.0` FTEs billing `CPT 96132`) are tracked separately as an allied diagnostic overlay. Across all 3,144 counties, total active dementia-capable physician supply equals **17,914.5 FTEs**, generating **969,100 baseline annual new-patient memory evaluation slots**.

### 3.2 Layer 2: Annual Incident New-Evaluation Demand ($D_i$)
Annual demand in county $i$ for first specialist cognitive evaluations ($D_i$) is driven by incident symptom onset and primary-care referral propensity:

$$D_i = \left( 0.004\,P_{i,65\text{--}74} + 0.032\,P_{i,75\text{--}84} + 0.076\,P_{i,85+} \right) \cdot \phi_i \cdot (1 + \gamma_{\text{MCI}}) \cdot r_i \cdot \delta_{\text{scenario}}$$

Here, $(0.004, 0.032, 0.076)$ represent CHAP annual age-specific ADRD incidence rates; $\phi_i$ captures county racial/ethnic demographic risk relative to age-only expectations; $\gamma_{\text{MCI}} = 0.65$ accounts for incident MCI, subjective cognitive decline, and reversible cognitive mimics entering the diagnostic funnel (`1.65` diagnostic referrals per referred incident ADRD case); and $r_i \in [0.24, 0.38]$ models NCHS urban-rural primary-care-to-specialist referral propensity (`0.38` in Large Central Metros to `0.24` in Noncore Rural counties, reflecting empirical Medicare specialist-consultation rates and induced referral awareness near academic hubs). Nationally, baseline annual demand ($\delta_{\text{scenario}} = 1.0$) totals **767,700 first specialist evaluations per year**.

### 3.3 Layer 3: Huff-Modified Three-Step Floating Catchment Area (3SFCA)
Standard Two-Step Floating Catchment Area (2SFCA) methods double-count patient demand whenever a county lies within overlapping metropolitan provider catchments. Following Wan et al. (2012), we introduce a **Huff probabilistic competition step** over pairwise road distances $d_{ij} = 1.417 \cdot d^{\text{gc}}_{ij}$, where $d^{\text{gc}}_{ij}$ is great-circle distance between 2020 Census population-weighted county centroids and `1.417` is the empirically validated U.S. hospital road-circuity index ($r^2 > 0.90$; Boscoe et al., 2012).

For catchment cutoff $d_{\max} \in \{30, 60, 90, 120\}$ miles (with a 150-mile floor for regional NIA ADRCs) and truncated Gaussian impedance $f(d_{ij})$, residents of county $i$ allocate demand across reachable supply counties $j$ according to destination attractiveness $A_j = S_j^{0.85}(1 + 0.50\,\mathbb{I}_{\text{ADRC},j})$:

$$G_{ij} = \frac{A_j \cdot f(d_{ij})}{\sum_{k:\, d_{ik} \le d_{\max,k}} A_k \cdot f(d_{ik})}, \qquad \sum_{j} G_{ij} = 1$$

Destination hub utilization ($\rho_j$), resident-experienced utilization ($\rho_{i,\text{base}}$), and out-of-market referral share ($p_{\text{cross},i}$) follow directly without demand inflation:

$$\rho_j = \frac{\sum_{i=1}^{3144} G_{ij}\,D_i}{S_j}, \qquad \rho_{i,\text{base}} = \sum_{j} G_{ij}\,\rho_j, \qquad p_{\text{cross},i} = 1 - G_{ii}$$

Counties with zero reachable supply inside $d_{\max}$ route to their single nearest specialist hub and are classified as **Access Deserts** ($\mathbb{I}_{\text{desert},i} = \mathbb{I}[d_{i,\min} > d_{\max}]$).

### 3.4 Layer 4: Bounded Multi-Server Queuing Curve & Empirical Calibration
Under Kingman's $G/G/c$ heavy-traffic approximation, expected queue wait grows super-linearly with utilization $\rho$ but diverges to infinity at $\rho \to 1$. Because real ambulatory memory clinics bound extreme backlogs through panel closures, referral gating, and waitlist reneging, we map effective scenario utilization $\rho_{i,\text{eff}} = \rho_{i,\text{base}} \cdot (m_{\text{demand}} / m_{\text{supply}})$ to projected median calendar wait days ($W_{50,i}$) via a regularized saturation curve plus Lin et al.'s empirical cross-market referral coordination lag ($\Delta_{\text{cross}} = 11.0\text{ days}$):

$$W_{50,i} = \min\!\left( W_{\text{cap}}, \; \left[ W_{\min} + \tau_{\text{tier}} \cdot \frac{\alpha\,\rho_{i,\text{eff}}^{\kappa}}{1 + \lambda\,\max(0,\,\rho_{i,\text{eff}} - \rho_{\text{sat}})^{\eta}} + \Delta_{\text{cross}}\,p_{\text{cross},i} \right] \cdot m_{\text{payer}} \right)$$

Solving constrained non-linear least squares (`scipy.optimize.least_squares`) against published empirical benchmarks yielded fitted structural parameters $W_{\min} = 21.0\text{ d}$ (`10.0 d` in general neurology claims mode), $\alpha = 94.6802$, $\kappa = 1.4952$, $\rho_{\text{sat}} = 1.65$, $\lambda = 0.40$, and $\eta = 1.00$ ($\kappa > \eta$ guaranteeing strict monotonicity $\partial W / \partial \rho > 0$ across all $\rho \in [0.05, 15.0]$). County interquartile bounds (`P25–P75`) and **Data-Confidence Grades A–D** were generated via 1,000 vectorized Monte Carlo draws perturbing slot productivity ($\pm 20\%$), referral rates ($\pm 25\%$), MCI funnel ratio ($\gamma \in [0.45, 0.90]$), MA FFS-suppression noise, and queuing elasticity ($\pm 15\%$).

---

## 4. Empirical Results

### 4.1 Model Calibration Against Published Literature
Table 1 compares calibrated national model outputs against independent peer-reviewed and industry benchmarks. The microsimulation reproduces Knox et al.'s (2026) prospective cognitive-care mean within 2.2 days (**122.8 days** vs. 125.0 days), preserves the empirical wait premium at specialized academic memory hubs over community neurology clinics (**150.1 days** vs. **117.9 days**), and matches both Lin et al.'s (2025) Medicare general neurology median (**34.2 days** vs. 34.0 days) and Laffargue et al.'s (2026) right-skewed commercial mean (**49.7 days**).

**Table 1. Empirical Calibration Performance Against Published Wait-Time Benchmarks**

| Empirical Benchmark | Study Design & Population | Published Target | Model Output | Calibration Role |
| :--- | :--- | :---: | :---: | :--- |
| **Knox, Chen, & Pruzin (2026)** *JAMA Netw Open* | National telephone secret-shopper ($N = 150$ clinics), initial cognitive visit | `125.0d` mean | **`122.8d`** | Primary national memory-care anchor |
| **Knox et al. (2026) — Specialized Hubs** | Academic & dedicated memory centers | `148.0d` mean | **`150.1d`** | Tier 1 / ADRC hub attraction check |
| **Knox et al. (2026) — Community Clinics** | Non-ADRC community neurology practices | `109.0d` mean | **`117.9d`** | Community memory-active neurology check |
| **Lin et al. (2025)** *Neurology* | Medicare FFS referral-to-visit claims ($N = 163,313$) | `34.0d` median (`+11d` HRR) | **`34.2d`** (`+11.0d`) | General neurology lower bound & cross-market penalty |
| **Laffargue et al. (2026)** *Neurology* | Commercial claims ($N = 114,034$, 2019–2023) | `49.7d` mean (`25.0d` med) | **`49.7d`** (`45.2d` med) | Commercial pathway right-skewed baseline |
| **AMN Healthcare (2025)** | 15-metro multi-specialty survey ($N = 1,391$) | `2.0×–5.4×` spread | **`2.40×`** | Cross-metro congestion dispersion bound |

---

### 4.2 The J-Shaped Urban–Rural Access Curve
Stratifying all 3,144 counties across the 6-level NCHS urban-rural continuum (Table 2) uncovers a striking **J-shaped wait-time distribution** that explains why linear provider-density regressions fail:

1. **The Urban Academic Referral Magnet:** Large Central Metros ($N = 67$ counties; 16.64 million older adults) contain 47.2% of all dementia-capable specialist FTEs (`8,460.4` FTEs; `462,000` annual new slots) and virtually zero local travel distance (`0.0 mi` intra-county). Yet their population-weighted median wait (**110 days**) is **9 days longer** than surrounding Large Fringe Metros (**101 days**, $N = 368$). Under Huff-3SFCA spatial competition, major urban academic centers and NIA ADRCs absorb massive multi-county referral inflows alongside elevated urban specialist-referral propensity ($r_1 = 0.38$).
2. **Rural Specialist Collapse:** Across the nation's **1,300 Noncore Rural counties** (home to 4.11 million older adults and ~430,000 prevalent ADRD cases), we identify only **64.0 active dementia-capable specialist FTEs in total** (`3,800` annual local slots—fewer than three academic medical centers combined). Rural older adults face a population-weighted average road distance of **44.5 miles** to the nearest dementia-active specialist (**235.0 miles** to an NIA ADRC), a **143-day** median wait (**181.8-day** mean), and **44.6% of rural counties** project median waits exceeding six months. Nearly 84% of all U.S. Access Deserts (`249` of `297` counties; `358,800` of `588,503` affected older adults) reside in Noncore Rural counties, with an additional `47` deserts (`222,600` older adults) in Micropolitan counties.

**Table 2. Baseline Specialist Supply, Demand, Travel Burden, and Projected Wait Times by NCHS Urban–Rural Class (2026)**

| NCHS 2023 Urban–Rural Class | Counties ($N$) | Pop. 65+ (M) | Prevalent ADRD (M) | Annual Eval Demand | Active Spec. FTEs | Annual New Slots | Mean Spec. Dist. | Median Wait (IQR) | Mean Wait | Counties >180d (%) | Access Deserts (>90 mi) |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: | ---: | ---: | ---: |
| **1. Large Central Metro** | 67 | 16.64 | 1.94 | 258.1k | 8,460.4 | 462.0k | 0.0 mi | **110d** (90–130d) | 108.1d | 2 (3.0%) | 0 (0.0k) |
| **2. Large Fringe Metro** | 368 | 15.37 | 1.66 | 201.7k | 3,589.7 | 193.5k | 1.4 mi | **101d** (93–121d) | 107.3d | 14 (3.8%) | 0 (0.0k) |
| **3. Medium Metro** | 395 | 13.32 | 1.44 | 157.7k | 3,832.0 | 207.3k | 1.9 mi | **113d** (93–152d) | 127.1d | 71 (18.0%) | 0 (0.0k) |
| **4. Small Metro** | 356 | 5.90 | 0.62 | 61.5k | 1,484.2 | 76.3k | 2.6 mi | **127d** (102–167d) | 146.2d | 82 (23.0%) | 1 (7.1k) |
| **5. Micropolitan** | 658 | 5.85 | 0.61 | 53.6k | 484.2 | 26.3k | 20.5 mi | **128d** (102–195d) | 167.3d | 246 (37.4%) | 47 (222.6k) |
| **6. Noncore (Rural)** | 1,300 | 4.11 | 0.43 | 35.2k | 64.0 | 3.8k | 44.5 mi | **143d** (110–212d) | 181.8d | 580 (44.6%) | 249 (358.8k) |
| **All U.S. Counties** | **3,144** | **61.18** | **6.71** | **767.7k** | **17,914.5** | **969.1k** | **6.0 mi** | **112d** (94–138d) | **126.3d** | **995 (31.6%)** | **297 (588.5k)** |

---

### 4.3 Regional Disparities & Diagnostic Infrastructure Readiness
Across U.S. Census Regions (Table 3), the **Northeast** exhibits the shortest population-weighted median wait (**95 days**; mean 97.3 days; 1.8-mile average distance to a specialist; only 2 desert counties), reflecting dense academic neurology and geriatric networks from Boston to Philadelphia. The **South**—home to 23.28 million older adults (38.1% of the U.S. 65+ population) and higher demographic ADRD prevalence—experiences the longest regional median wait (**126 days**; mean 132.0 days). Meanwhile, geographic **Access Deserts** concentrate heavily in the **Midwest** (`128` counties; `197,700` older adults across the Great Plains) and the **West** (`121` counties; `290,600` older adults across the Mountain West and Alaska), even though western metropolitan hubs achieve the highest population-weighted DMT diagnostic infrastructure readiness (`56.8 / 100`).

**Table 3. Regional Disparities in Wait Times, Access Deserts, and DMT Diagnostic Readiness**

| U.S. Census Region | Counties ($N$) | Pop. 65+ (M) | Weighted Median Wait | Weighted Mean Wait | Mean Specialist Distance | Access Desert Counties (65+ Pop.) | Mean DMT Readiness Score (0–100) |
| :--- | ---: | ---: | :---: | :---: | ---: | ---: | :---: |
| **Northeast** | 218 | 11.18 | **95d** | 97.3d | 1.8 mi | 2 (26.2k) | 50.1 |
| **Midwest** | 1,055 | 12.94 | **102d** | 130.4d | 9.3 mi | 128 (197.7k) | 36.0 |
| **South** | 1,422 | 23.28 | **126d** | 132.0d | 5.9 mi | 46 (74.0k) | 42.8 |
| **West** | 449 | 13.78 | **117d** | 136.5d | 6.3 mi | 121 (290.6k) | 56.8 |

---

### 4.4 Policy & Demand-Shock Counterfactual Simulations
Because precomputed county utilization vectors ($\rho_{i,r,\text{tier}}$) are stored across four travel radii (`30`, `60`, `90`, `120` miles) and three specialist supply pools, the Atlas evaluates national health-policy counterfactuals in under 5 milliseconds (Table 4):

- **Restricting Care to Dedicated Memory Centers (`153d` median) vs. General Neurology (`34d` median):** Requiring initial evaluations to occur exclusively at behavioral neurology or academic memory centers pushes 1,376 counties above 180-day waits. Conversely, routing uncomplicated cognitive workups across all general neurologists lowers median waits to 34 days—explaining the 3.5× divergence between retrospective general-neurology claims studies and prospective memory-clinic secret-shopper surveys.
- **Travel Tolerance Sensitivity:** Constraining older adults with mobility or caregiver limitations to a **30-mile** travel radius expands Access Deserts nearly five-fold from **297 counties (588.5k older adults)** to **1,462 counties (5.42 million older adults)** and raises national median waits to **152 days**. Expanding willingness-to-travel to **120 miles** trims deserts to **164 counties (259k older adults)** and reduces median waits to **105 days**.
- **Absorbing the Anti-Amyloid DMT Surge (`327d` $\to$ `159d` $\to$ `107d`):** Consistent with Mattke and Hanson (2022), a `3.0×` referral surge from unscreened primary-care cognitive testing overwhelms U.S. memory clinics, driving the national median wait to **327 days** (nearly 11 months) and trapping **99.4% of older Americans** in counties exceeding 6-month queues. Requiring high-specificity **blood-based biomarker (BBBM)** triage prior to specialist referral (`1.35×` net demand) cuts median waits by more than half to **159 days**. Crucially, pairing **BBBM triage** with **CMS GUIDE interdisciplinary care navigation / advanced-practice clinician (APC) intake** (`-15%` routine referral load, `+18%` clinic slot throughput) and **expanded rural tele-neurology** brings the national median wait down to **107 days**—demonstrating that workflow and biomarker triage reforms can absorb DMT demand more effectively than multi-decade physician training pipelines alone.

**Table 4. Counterfactual Policy & Clinical Triage Simulations Across All 3,144 U.S. Counties**

| Counterfactual Scenario | Weighted Median Wait (IQR) | Weighted Mean Wait | Counties >180d ($N$) | 65+ Adults in >180d Counties | Access Desert Counties |
| :--- | :---: | :---: | ---: | ---: | ---: |
| **2026 Baseline** *(Memory-Active + Geriatrics, 90 mi, FFS)* | **112d** (94–138d) | 126.3d | 995 | 10.8% (6.58M) | 297 |
| **Dedicated Memory Center / Behavioral Neuro Only** | **153d** (133–174d) | 157.5d | 1,376 | 19.5% (11.93M) | 297 |
| **Any General Neurologist** *(Claims Lower Bound)* | **34d** (30–40d) | 38.9d | 105 | 0.6% (0.37M) | 297 |
| **Medicare Advantage** *(+Network & Prior-Auth Friction)* | **138d** (114–172d) | 153.4d | 1,410 | 20.4% (12.48M) | 297 |
| **Strict Local Travel Limit** *(30-Mile Catchment)* | **152d** (113–218d) | 178.8d | 1,822 | 34.5% (21.11M) | 1,462 |
| **Extended Regional Travel Limit** *(120-Mile Catchment)* | **105d** (87–125d) | 115.5d | 715 | 6.3% (3.85M) | 164 |
| **DMT Surge — Unscreened Brief Cognitive Triage** *(3.0×)* | **327d** (292–370d) | 341.6d | 3,108 | 99.4% (60.79M) | 297 |
| **DMT Surge + Blood-Based Biomarker (BBBM) Triage** *(1.35×)* | **159d** (129–201d) | 174.1d | 1,736 | 36.1% (22.09M) | 297 |
| **Baseline + CMS GUIDE Navigation & APC Intake Triage** | **79d** (69–96d) | 90.6d | 567 | 3.8% (2.32M) | 297 |
| **Baseline + Expanded Rural Tele-Neurology** | **110d** (93–135d) | 122.9d | 855 | 9.5% (5.81M) | 297 |
| **DMT Surge + Combined BBBM + CMS GUIDE + Tele-Neurology** | **107d** (90–131d) | 119.3d | 819 | 8.6% (5.26M) | 297 |

---

## 5. Discussion, Limitations & Future Telemetry

### 5.1 Structural Projections vs. Live Clinic Scheduling
A trustworthy public health atlas must draw an explicit boundary between **structural capacity congestion** and **live appointment availability**. Because no federal mandate currently requires ambulatory neurology or geriatric practices to publish open scheduling slots, four clinic-level phenomena remain unobservable in public data:
1. **Short-Notice Cancellations and Acuity Fast-Tracking:** Individual patients may secure earlier slots via same-week cancellations or urgent clinician-to-clinician triage (e.g., rapidly progressive dementia).
2. **Silent Panel Closures and Pre-Visit Gates:** As Knox et al. (2026) observed, overburdened memory centers frequently close panels to new external referrals altogether or require completed brain MRI, laboratory panels, and formal neuropsychological testing prior to scheduling—converting visible queue time into hidden pre-scheduling delay.
3. **Plan-Specific Narrow and "Ghost" Networks:** While our model incorporates county MA penetration adjustments and an MA network-friction scenario, actual access for an individual beneficiary depends on contract-level directory accuracy within their specific MA HMO or Medicaid Managed Care Organization (MCO).
4. **Topographic Barriers in Straight-Line Circuity:** Although Boscoe's `1.417×` detour index achieves $r^2 > 0.90$ across U.S. hospital routes, uniform circuity can underestimate drive times across ferry corridors (e.g., Puget Sound, Chesapeake Bay) and mountain passes (Appalachia, Rockies).

### 5.2 Roadmap for Ground-Truth Refinement
Three near-term data developments can progressively tighten county uncertainty intervals (`Grades B–D` $\to$ `Grade A`):
- **Network-Routed Travel Matrices:** Replacing Haversine-circuity distances with offline OpenStreetMap routing (`OSRM` / `Valhalla`) across census-tract population centroids.
- **100% FFS + Medicare Advantage Encounter Incidence:** Integrating county-level diagnosed ADRD incidence from the NIA-funded **NORC Dementia DataHub** to replace synthetic demographic risk scalars where unsuppressed.
- **Regulatory & Participatory Wait-Time Telemetry:** Under the **CMS-2439-F Medicaid Managed Care Access Final Rule**, states must begin publishing independent annual secret-shopper wait-time surveys by July 2028. Coupling future state secret-shopper feeds with moderated clinic-reported and patient-crowdsourced "third-next-available appointment" telemetry inside the Atlas will enable empirical Bayesian shrinkage between our structural 3SFCA prior and local clinic observations.

---

## 6. References

1. **Knox JC, Chen Y, Pruzin JJ.** Wait times for initial cognitive care appointments. *JAMA Network Open*. 2026;9(10):e2639836. doi:`10.1001/jamanetworkopen.2026.39836`
2. **Lin CC, Muthukumar L, Reynolds EL, Hill CE, Esper GJ, Callaghan BC.** Wait time to see a neurologist after referral among Medicare participants. *Neurology*. 2025;104(4). doi:`10.1212/WNL.0000000000210217`
3. **Laffargue EK, Van Der Goes DN, Wilson AM, Parziale SD, Sico JJ, Ney JP.** Neurology wait times after primary care or emergency department visits among the commercially insured population in the United States: 2019–2023. *Neurology*. 2026. doi:`10.1212/WNL.0000000000218008`
4. **Mattke S, Hanson M.** Expected wait times for access to a disease-modifying Alzheimer's treatment in the United States. *Alzheimer's & Dementia*. 2022;18(5):1071–1074. doi:`10.1002/alz.12470`
5. **Liu JL, Hlavka JP, Hillestad R, Mattke S.** *Assessing the Preparedness of the U.S. Health Care System Infrastructure for an Alzheimer's Treatment*. RAND Corporation; 2017. RR-2272.
6. **Dhana K, Beck T, Desai P, Wilson RS, Evans DA, Rajan KB.** Prevalence of Alzheimer's disease dementia in the 50 US states and 3142 counties: a population estimate using the 2020 bridged-race postcensal from the National Center for Health Statistics. *Alzheimer's & Dementia*. 2023;19(10):4330–4337. doi:`10.1002/alz.13081`
7. **Alzheimer's Association.** 2024–2026 *Alzheimer's Disease Facts and Figures*. *Alzheimer's & Dementia*. 2024–2026.
8. **Wan N, Zou B, Sternberg T.** A three-step floating catchment area method for analyzing spatial access to health services. *International Journal of Geographical Information Science*. 2012;26(6):1073–1089.
9. **Luo W, Qi Y.** An enhanced two-step floating catchment area (E2SFCA) method for measuring spatial accessibility to primary care physicians. *Health & Place*. 2009;15(4):1100–1107.
10. **Boscoe FP, Henry KA, Zdeb MS.** A nationwide comparison of driving distance versus straight-line distance to hospitals. *The Professional Geographer*. 2012;64(2):188–196.
11. **Kingman JFC.** The single server queue in heavy traffic. *Mathematical Proceedings of the Cambridge Philosophical Society*. 1961;57(4):902–904.
12. **AMN Healthcare / Merritt Hawkins.** *2025 Survey of Physician Appointment Wait Times and Medicare and Medicaid Acceptance Rates*. AMN Healthcare; 2025.
13. **Feyman Y, Legler A, Griffith KN.** Appointment wait time data for primary & specialty care in veteran health administration facilities vs. community medical centers. *Data in Brief*. 2021;36:107134. PMCID:`PMC8166772`
14. **Centers for Medicare & Medicaid Services (CMS).** *Medicaid and CHIP Managed Care Access, Finance, and Quality Final Rule (CMS-2439-F)*. 89 FR 41002 (May 10, 2024); *Guiding an Improved Dementia Experience (GUIDE) Model Participant List* (Oct 2026); *Medicare Physician & Other Practitioners* (CY 2024).
15. **U.S. Census Bureau.** *County Population by Characteristics: 2020–2024 (`cc-est2024-alldata.csv`)*; *2024 TIGER/Line Cartographic Boundary Files*; *2020 Centers of Population*.
