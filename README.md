# US County-Level Specialist Memory Care Wait-Time Atlas

An interactive, zero-API-key web atlas projecting **calendar days from referral or request to first specialist memory care evaluation** across all ~3,144 US counties (2024 Census FIPS, including Connecticut's 9 planning regions `09110`–`09190`).

Built exclusively on **100% freely available public federal and peer-reviewed data ($0 data licensing, $0 static hosting)**.

---

## Architecture

The project decouples heavy national spatial-queuing ETL (offline Python) from sub-5ms interactive policy & scenario simulation (in-browser TypeScript):

```text
memory-wait-atlas/
├── etl/                           # Offline Python 3 ETL & 3SFCA calibration pipeline
│   ├── config.yaml
│   ├── 01_fetch_supply.py         # CMS By-Provider/Service, NPPES, GUIDE, ADRCs, GRECCs, POS, HPSA
│   ├── 02_fetch_demand_geo.py     # 2024 Census PopEst, CMS GeoVar, CDC PLACES, NCHS, RUCC, TIGER
│   ├── 03_build_crosswalks.py     # 2024 FIPS + CT planning-region crosswalks & pop centroids
│   ├── 04_run_3sfca_model.py      # 3-layer Huff-3SFCA + calibrated queuing + 1,000-draw Monte Carlo
│   ├── 05_validate_anchors.py     # Automated empirical checks (Knox, Lin, Laffargue, AMN)
│   └── 06_export_web_assets.py    # Exports compact static JSON & TopoJSON into web/public/data/
└── web/                           # Vite + React 19 + TypeScript + Tailwind CSS + D3-geo
    ├── public/data/               # Precomputed static artifacts (~1–2 MB gzipped)
    │   ├── us_counties_2024.topojson
    │   ├── county_metrics.json
    │   ├── memory_centers.json
    │   ├── scenario_coefficients.json
    │   └── metadata_manifest.json
    └── src/
        ├── model/scenarioEngine.ts    # <5ms client-side queuing & KPI recomputation
        ├── components/
        │   ├── HeaderKpiBar.tsx       # Fuzzy county search + 4 live KPI cards + benchmarks
        │   ├── ScenarioControls.tsx   # Tier, radius, payer, DMT/BBBM, GUIDE & tele-neurology
        │   ├── USCountyMap.tsx        # Albers USA choropleth + overlays + Grade D desert hatch
        │   ├── CountyDrawer.tsx       # P25–P75 range bar, travel vs queue, supply & audit math
        │   └── MethodologyModal.tsx   # Wait definition, live calibration table & data vintages
        └── App.tsx
```

---

## Quick Start (Web App)

```bash
cd web
npm install
npm run dev
```

For a production build and local static preview:

```bash
cd web
npm run build
npx vite preview --port 4173
```

Deploy `web/dist/` directly to Cloudflare Pages, Vercel, or GitHub Pages at **$0/month**—no backend server, Mapbox token, or API key required.

---

## Key Features

- **Calibrated Spatial-Queuing Model (3SFCA):** Combines dementia-active specialist supply (CMS CY 2024 Physician & Other Practitioners + NPPES Behavioral Neurology + MA penetration adjustment), age/demographic-adjusted incident cognitive demand (2024 Census + CHAP incidence), and Huff-modified Three-Step Floating Catchment Areas (Boscoe 1.417× road circuity).
- **Honest Uncertainty & Access Deserts:** Displays **P25–P75 interquartile wait ranges** (from 1,000-draw Monte Carlo simulation) and **Data-Confidence Grades (A–D)**, with explicit diagonal hatching for **Grade D Specialist Access Deserts** (>90 mi to any dementia-capable specialist).
- **Empirical Calibration Anchors:**
  - **Knox, Chen, & Pruzin (*JAMA Netw Open*, 2026):** 17.9 wks (~125d) overall; 21.1 wks (~148d) specialized memory centers; 15.6 wks (~109d) community neurology.
  - **Lin et al. (*Neurology*, 2025):** 34d median Medicare general neurology baseline + 11d out-of-HRR penalty.
  - **Laffargue et al. (*Neurology*, 2026):** 49.7d mean / 25.0d median commercial general neurology.
  - **CMS-2439-F / CA DMHC Timely Access:** 21-calendar-day (15 business day) regulatory reference benchmark.
- **Real-Time What-If Scenarios (`<5 ms`):** Switch Specialist Tier, Travel Radius (`30`/`60`/`90`/`120 mi`), Payer/Referral Pathway, DMT Demand Surge vs. Blood-Based Biomarker (BBBM) Triage, CMS GUIDE Navigation & APC Triage, and Expanded Tele-Neurology.
