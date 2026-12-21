#!/usr/bin/env python3
"""
02_fetch_demand_geo.py
Downloads real national public US demand, demographic, and geographic datasets
(zero API keys required) into etl/raw/.
"""

import json
import os
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode

import requests
import yaml

ROOT = Path(__file__).resolve().parent
CONFIG = yaml.safe_load((ROOT / "config.yaml").read_text())
RAW_DIR = Path(CONFIG["raw_dir"])
RAW_DIR.mkdir(parents=True, exist_ok=True)
URLS = CONFIG["urls"]

SESSION = requests.Session()
SESSION.headers.update({"User-Agent": "MemoryWaitAtlas-ETL/1.0 (+public-health-research)"})


def download_file(url: str, dest: Path, use_curl: bool = False) -> dict:
    if dest.exists() and dest.stat().st_size > 1000:
        print(f"  [cached] {dest.name} ({dest.stat().st_size:,} bytes)")
        return {"url": url, "file": dest.name, "bytes": dest.stat().st_size, "cached": True}

    print(f"  [fetch]  {dest.name} <- {url}")
    if use_curl:
        subprocess.run(
            ["curl", "-fSL", "--retry", "3", "-o", str(dest), url],
            check=True,
        )
    else:
        with SESSION.get(url, stream=True, timeout=180) as r:
            r.raise_for_status()
            tmp = dest.with_suffix(dest.suffix + ".tmp")
            with open(tmp, "wb") as f:
                for chunk in r.iter_content(chunk_size=1024 * 256):
                    if chunk:
                        f.write(chunk)
            tmp.replace(dest)

    size = dest.stat().st_size
    print(f"  [ok]     {dest.name} ({size:,} bytes)")
    return {"url": url, "file": dest.name, "bytes": size, "cached": False}


def fetch_cms_geovar(dest: Path) -> dict:
    url = URLS["cms_geovar_api"]
    if dest.exists() and dest.stat().st_size > 10000:
        rows = json.loads(dest.read_text())
        print(f"  [cached] {dest.name} ({len(rows):,} rows)")
        return {"url": url, "file": dest.name, "rows": len(rows), "cached": True}

    print(f"  [fetch]  CMS Geographic Variation PUF 2024 (County) <- {url}")
    all_rows = []
    offset = 0
    size = 5000
    while True:
        params = {
            "filter[BENE_GEO_LVL]": "County",
            "filter[YEAR]": "2024",
            "size": size,
            "offset": offset,
        }
        r = SESSION.get(url, params=params, timeout=120)
        r.raise_for_status()
        batch = r.json()
        if not batch:
            break
        all_rows.extend(batch)
        print(f"    offset={offset} -> +{len(batch)} rows (total {len(all_rows)})")
        if len(batch) < size:
            break
        offset += size

    dest.write_text(json.dumps(all_rows))
    print(f"  [ok]     {dest.name} ({len(all_rows):,} rows)")
    return {"url": url, "file": dest.name, "rows": len(all_rows), "cached": False}


def fetch_cdc_places(dest: Path) -> dict:
    url = URLS["cdc_places_api"]
    if dest.exists() and dest.stat().st_size > 10000:
        rows = json.loads(dest.read_text())
        print(f"  [cached] {dest.name} ({len(rows):,} rows)")
        return {"url": url, "file": dest.name, "rows": len(rows), "cached": True}

    print(f"  [fetch]  CDC PLACES 2025 (COGNITION, INDEPLIVE, LONELINESS, LACKTRPT) <- {url}")
    where = (
        "measureid in('COGNITION','INDEPLIVE','LONELINESS','LACKTRPT') "
        "AND data_value_type='Crude prevalence'"
    )
    all_rows = []
    offset = 0
    limit = 50000
    while True:
        params = {
            "$where": where,
            "$select": "year,stateabbr,locationname,locationid,measureid,data_value,low_confidence_limit,high_confidence_limit",
            "$limit": limit,
            "$offset": offset,
        }
        r = SESSION.get(url, params=params, timeout=120)
        r.raise_for_status()
        batch = r.json()
        if not batch:
            break
        all_rows.extend(batch)
        print(f"    offset={offset} -> +{len(batch)} rows (total {len(all_rows)})")
        if len(batch) < limit:
            break
        offset += limit

    dest.write_text(json.dumps(all_rows))
    print(f"  [ok]     {dest.name} ({len(all_rows):,} rows)")
    return {"url": url, "file": dest.name, "rows": len(all_rows), "cached": False}


def main():
    print("=== 02_fetch_demand_geo.py: Fetching Demand, Demographics & Geo Datasets ===")
    meta = {"fetched_at": datetime.now(timezone.utc).isoformat(), "sources": {}}

    # 1. Census 2024 County Population Estimates (Age/Sex + Race/Ethnicity)
    meta["sources"]["census_agesex_2024"] = download_file(
        URLS["census_agesex_2024"], RAW_DIR / "cc-est2024-agesex-all.csv"
    )
    meta["sources"]["census_alldata_2024"] = download_file(
        URLS["census_alldata_2024"], RAW_DIR / "cc-est2024-alldata.csv"
    )

    # 2. CMS Geographic Variation PUF 2024
    meta["sources"]["cms_geovar_2024"] = fetch_cms_geovar(RAW_DIR / "cms_geovar_2024.json")

    # 3. CDC PLACES 2025
    meta["sources"]["cdc_places_2025"] = fetch_cdc_places(RAW_DIR / "cdc_places_2025.json")

    # 4. Rurality & Crosswalks
    meta["sources"]["nchs_2023"] = download_file(
        URLS["nchs_2023"], RAW_DIR / "NCHSUR2023_3156.csv"
    )
    meta["sources"]["usda_rucc_2023"] = download_file(
        URLS["usda_rucc_2023"], RAW_DIR / "2023-rural-urban-continuum-codes.csv", use_curl=True
    )
    meta["sources"]["usda_ruca_2020_tracts"] = download_file(
        URLS["usda_ruca_2020_tracts"], RAW_DIR / "2020-ruca-tracts.csv", use_curl=True
    )
    meta["sources"]["usda_ruca_2020_zips"] = download_file(
        URLS["usda_ruca_2020_zips"], RAW_DIR / "2020-ruca-zips.csv", use_curl=True
    )
    meta["sources"]["census_zcta_county_2020"] = download_file(
        URLS["census_zcta_county_2020"], RAW_DIR / "tab20_zcta520_county20_natl.txt"
    )
    meta["sources"]["census_cenpop_2020"] = download_file(
        URLS["census_cenpop_2020"], RAW_DIR / "CenPop2020_Mean_CO.txt"
    )

    # 5. Census 2024 Cartographic Boundaries (5m for crisp <1MB TopoJSON) + Places Gazetteer (for GUIDE geocoding)
    meta["sources"]["census_cb_2024_5m"] = download_file(
        URLS["census_cb_2024_5m"], RAW_DIR / "cb_2024_us_county_5m.zip"
    )
    meta["sources"]["census_gaz_places_2024"] = download_file(
        URLS["census_gaz_places_2024"], RAW_DIR / "2024_Gaz_place_national.zip"
    )

    manifest_path = RAW_DIR / "_demand_geo_fetch_meta.json"
    manifest_path.write_text(json.dumps(meta, indent=2))
    print(f"=== Done! Fetch metadata saved to {manifest_path} ===")


if __name__ == "__main__":
    main()
