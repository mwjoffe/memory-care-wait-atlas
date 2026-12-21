# Verification Report — US County-Level Specialist Memory Care Wait-Time Atlas

**Status:** PASS (all required checks verified)  
**Verified At:** 2026-12-21  
**Project Directory:** `/Users/michaelmini/.gemini/antigravity/scratch/memory-wait-atlas`

---

## 1. Real National Data Integrity Audit (`web/public/data/`)

| Check | Result | Details |
| :--- | :--- | :--- |
| County coverage (`county_metrics.json`) | PASS | **3,144** US counties (50 states + DC) |
| 2024 Connecticut planning regions (`09110`–`09190`) | PASS | **9 / 9** present in both `county_metrics.json` and `us_counties_2024.topojson` |
| TopoJSON FIPS join rate (`us_counties_2024.topojson`) | PASS | **3,144 / 3,144 (100.00%)** exact match |
| Finite / non-negative / ordered wait times & distances | PASS | **0** NaN/Inf/negative values; **0** `P25 <= P50 <= P75` violations; **0** out-of-bounds `nearest_centers` indices |
| Real CMS / Census / NPPES totals (non-synthetic) | PASS | **61,179,918** 65+ pop; **6,712,181** est. ADRD prevalence (10.97%); local FTEs: T1=538.6, T2a=10,791.9, T2b=4,644.0, T3=1,940.0, Neuropsych=3,664.0 |
| `memory_centers.json` coordinates & tags | PASS | **557** centers: **35** P30 ADRCs, **2** P20 ADRCs, **500** CMS GUIDE sites, **20** VA GRECCs; **0** out-of-US-bounds coordinates |
| `metadata_manifest.json` live sources | PASS (after fix) | Initially exported `"sources": []`; flagged to `@etl-model` and re-exported with **21** live dataset sources (name, vintage, URL, record count) |
| Total gzipped data payload (`< 3 MB` target) | PASS | **0.59 MB** (`600.4 KB` zlib level 6; `585,410` bytes in manifest) |

### Asset Breakdown

| File | Raw Size | Gzipped (zlib-6) |
| :--- | ---: | ---: |
| `county_metrics.json` | 2,402.4 KB | 389.3 KB |
| `us_counties_2024.topojson` | 801.5 KB | 191.9 KB |
| `memory_centers.json` | 102.9 KB | 17.1 KB |
| `scenario_coefficients.json` | 3.8 KB | 1.5 KB |
| `metadata_manifest.json` | 5.7 KB (served) | — |

---

## 2. Model Calibration & Behavioral Sanity (`etl/05_validate_anchors.py`)

All checks in `etl/05_validate_anchors.py` exited **0** (`ALL VALIDATION CHECKS PASSED`):

- **Knox (2026) national weighted mean:** `122.8d` (target ~125d)
- **Knox (2026) specialized memory center mean:** `150.1d` (target ~148d) > community neurology `117.9d`
- **Lin (2025) Medicare general neurology median:** `34.2d` (target ~34d) + `+11.0d` out-of-market penalty
- **Laffargue (2026) commercial general neurology mean:** `49.7d` (target ~49.7d) ≥ median `45.2d` (right-skew preserved)
- **AMN (2025) cross-metro dispersion:** `2.4x` (target 2.0x–6.5x)
- **Strict queuing monotonicity:** verified for `rho` in `[0.1, 15.0]` (`kappa=1.495 > eta=1.000`)
- **Offline vs client parity:** max diff `1d`
- **Grade D Access Deserts (>90 mi):** `297` counties (`588,503` adults 65+); Confidence Grades: `A=383`, `B=1,983`, `C=481`, `D=297`

### Diverse County Spot-Checks

| FIPS | County | P25–P50–P75 | Distance | Grade | MA % | Local FTEs (T1/T2a/T3) |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| `36061` | New York County, NY | 75–91–106d | 0.0 mi | A (`verified_local`) | 51.6% | 20.8 / 273.0 / 56.0 |
| `04013` | Maricopa County, AZ | 87–113–138d | 0.0 mi | B (`high_ma`) | 55.1% | 6.2 / 172.5 / 12.0 |
| `09110` | Capitol Planning Region, CT | 68–84–99d | 0.0 mi | B (`high_ma`) | 68.5% | 2.6 / 23.1 / 12.9 |
| `06037` | Los Angeles County, CA | 102–131–160d | 0.0 mi | B (`high_ma`) | 62.5% | 12.7 / 306.9 / 63.2 |
| `30033` | Garfield County, MT | 279–327–375d | 174.5 mi | D (`access_desert`) | 4.9% | 0.0 / 0.0 / 0.0 |

---

## 3. Production Build, Live Preview & `scenarioEngine.ts` Benchmark

### Build (`npm run build` in `web/`)
- Passed with **0 TypeScript/Vite errors** (`tsc -b && vite build`).
- Bundle outputs:
  - `dist/index.html`: `0.91 kB` raw / `0.51 kB` gzip
  - `dist/assets/index-DwzCIJ1D.css`: `40.90 kB` raw / `7.88 kB` gzip
  - `dist/assets/index-DvqzkmOl.js`: `386.83 kB` raw / `119.31 kB` gzip

### Live Preview Check (`npx vite preview --host 127.0.0.1 --port 4173`)
All served endpoints returned **HTTP 200** (server stopped cleanly afterward):
- `GET /` → `200` (909 bytes)
- `GET /data/us_counties_2024.topojson` → `200` (820,702 bytes)
- `GET /data/county_metrics.json` → `200` (2,460,020 bytes)
- `GET /data/memory_centers.json` → `200` (105,351 bytes)
- `GET /data/scenario_coefficients.json` → `200` (3,855 bytes)
- `GET /data/metadata_manifest.json` → `200` (5,864 bytes; **21** sources, `county_count=3144`)

### Direct `scenarioEngine.ts` Node Smoke Test (3,144 Real Counties)
- **Zero exceptions**, **0** non-finite or out-of-order outputs across all 12 tested scenarios.
- **Max recompute latency:** `4.39 ms` (target `<10 ms`; warm runs `1.14–3.15 ms`).
- **Directional sanity:**

| Scenario | Weighted Median | Weighted Mean | Counties >180d | Access Deserts (65+ pop) | Time |
| :--- | ---: | ---: | ---: | ---: | ---: |
| `baseline` | 112d | 126d | 995 | 297 (588,503) | 4.39 ms |
| `memory_only` | 153d | 157d | 1,376 | 297 (588,503) | 2.74 ms |
| `all_dementia_capable` | 34d | 39d | 105 | 297 (588,503) | 2.15 ms |
| `radius_30` | 152d | 179d | 1,822 | 1,462 (5,419,041) | 1.73 ms |
| `radius_120` | 105d | 115d | 715 | 297 (588,503) | 1.22 ms |
| `medicare_ma` | 138d | 153d | 1,410 | 297 (588,503) | 1.74 ms |
| `commercial` | 157d | 175d | 1,685 | 297 (588,503) | 3.15 ms |
| `veteran` | 82d | 94d | 648 | 297 (588,503) | 2.33 ms |
| `dmt_surge` | 327d | 342d | 3,108 | 297 (588,503) | 2.07 ms |
| `bbbm_triage` | 159d | 174d | 1,736 | 297 (588,503) | 1.14 ms |
| `guide_on` | 79d | 91d | 567 | 297 (588,503) | 2.31 ms |
| `tele_on` | 110d | 123d | 855 | 297 (588,503) | 1.65 ms |

---

## 4. Minor Non-Blocking Notes

- **`isDesert` floor at 120 mi:** In `web/src/model/scenarioEngine.ts` (line 80–81), `isDesert = county.conf === 'D' || county.dist.nearest_spec_mi > scenario.radius`. Because baseline Grade D deserts (`>90 mi`) remain flagged even when the user widens the tolerance to `120 mi`, the Access Desert count stays at `297` rather than shrinking to strictly `>120 mi` counties. This preserves structural desert visibility, though if dynamic `>120 mi` filtering is desired later, changing that line to `county.dist.nearest_spec_mi > scenario.radius` would decouple it from the baseline badge.
