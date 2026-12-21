#!/usr/bin/env python3
"""
01_fetch_supply.py
Fetches and aggregates real national US specialist memory care supply datasets
onto standardized 2024 Census County FIPS (~3,144 US counties, 50 states + DC).

Prerequisites: Run 02_fetch_demand_geo.py and 03_build_crosswalks.py first so
etl/processed/zip_to_county_2024.parquet, ct_legacy_to_2024.json, and
counties_demand_geo.parquet exist.
"""

import concurrent.futures
import json
import re
import subprocess
import zipfile
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import openpyxl
import pandas as pd
import requests
import shapefile
import yaml
from shapely.geometry import Point, shape
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parent
CONFIG = yaml.safe_load((ROOT / "config.yaml").read_text())
RAW_DIR = Path(CONFIG["raw_dir"])
PROC_DIR = Path(CONFIG["processed_dir"])
RAW_DIR.mkdir(parents=True, exist_ok=True)
PROC_DIR.mkdir(parents=True, exist_ok=True)
URLS = CONFIG["urls"]
US_STATES = set(CONFIG["us_state_fips"])

STATE_ABBRS = [
    "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "DC", "FL",
    "GA", "HI", "ID", "IL", "IN", "IA", "KS", "KY", "LA", "ME",
    "MD", "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH",
    "NJ", "NM", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "RI",
    "SC", "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI", "WY",
]

# 37 Active NIA-funded Alzheimer's Disease Research Centers (35 P30 + 2 P20)
# Coordinates verified against institution main clinical campus; County FIPS verified by spatial join.
NIA_ADRCS = [
    {"id": "ADRC-01", "name": "Arizona Alzheimer's Disease Research Center", "institution": "Banner Alzheimer's Institute / ASU / UA", "city": "Phoenix", "state": "AZ", "lat": 33.4648, "lon": -112.0574, "grant_type": "P30"},
    {"id": "ADRC-02", "name": "Boston University Alzheimer's Disease Research Center", "institution": "Boston University School of Medicine", "city": "Boston", "state": "MA", "lat": 42.3359, "lon": -71.0717, "grant_type": "P30"},
    {"id": "ADRC-03", "name": "Columbia University Alzheimer's Disease Research Center", "institution": "Columbia University Irving Medical Center", "city": "New York", "state": "NY", "lat": 40.8419, "lon": -73.9416, "grant_type": "P30"},
    {"id": "ADRC-04", "name": "Duke-UNC Alzheimer's Disease Research Center", "institution": "Duke University / UNC Chapel Hill", "city": "Durham", "state": "NC", "lat": 36.0074, "lon": -78.9373, "grant_type": "P30"},
    {"id": "ADRC-05", "name": "Emory Goizueta Alzheimer's Disease Research Center", "institution": "Emory University", "city": "Atlanta", "state": "GA", "lat": 33.7925, "lon": -84.3240, "grant_type": "P30"},
    {"id": "ADRC-06", "name": "1Florida Alzheimer's Disease Research Center", "institution": "University of Florida / Mt. Sinai Miami", "city": "Gainesville", "state": "FL", "lat": 29.6399, "lon": -82.3431, "grant_type": "P30"},
    {"id": "ADRC-07", "name": "Indiana Alzheimer's Disease Research Center", "institution": "Indiana University School of Medicine", "city": "Indianapolis", "state": "IN", "lat": 39.7764, "lon": -86.1783, "grant_type": "P30"},
    {"id": "ADRC-08", "name": "Johns Hopkins Alzheimer's Disease Research Center", "institution": "Johns Hopkins University", "city": "Baltimore", "state": "MD", "lat": 39.2970, "lon": -76.5929, "grant_type": "P30"},
    {"id": "ADRC-09", "name": "Massachusetts Alzheimer's Disease Research Center", "institution": "Massachusetts General Hospital", "city": "Boston", "state": "MA", "lat": 42.3632, "lon": -71.0686, "grant_type": "P30"},
    {"id": "ADRC-10", "name": "Mayo Clinic Alzheimer's Disease Research Center (MN)", "institution": "Mayo Clinic Rochester", "city": "Rochester", "state": "MN", "lat": 44.0225, "lon": -92.4669, "grant_type": "P30"},
    {"id": "ADRC-11", "name": "Michigan Alzheimer's Disease Research Center", "institution": "University of Michigan / MSU / Wayne State", "city": "Ann Arbor", "state": "MI", "lat": 42.2830, "lon": -83.7279, "grant_type": "P30"},
    {"id": "ADRC-12", "name": "Mount Sinai Alzheimer's Disease Research Center", "institution": "Icahn School of Medicine at Mount Sinai", "city": "New York", "state": "NY", "lat": 40.7900, "lon": -73.9526, "grant_type": "P30"},
    {"id": "ADRC-13", "name": "New York University Alzheimer's Disease Research Center", "institution": "NYU Langone Health", "city": "New York", "state": "NY", "lat": 40.7421, "lon": -73.9740, "grant_type": "P30"},
    {"id": "ADRC-14", "name": "Northwestern Mesulam Center for Cognitive Neurology & AD", "institution": "Northwestern University Feinberg", "city": "Chicago", "state": "IL", "lat": 41.8957, "lon": -87.6214, "grant_type": "P30"},
    {"id": "ADRC-15", "name": "Oregon Alzheimer's Disease Research Center", "institution": "Oregon Health & Science University", "city": "Portland", "state": "OR", "lat": 45.4990, "lon": -122.6859, "grant_type": "P30"},
    {"id": "ADRC-16", "name": "Rush Alzheimer's Disease Research Center", "institution": "Rush University Medical Center", "city": "Chicago", "state": "IL", "lat": 41.8744, "lon": -87.6698, "grant_type": "P30"},
    {"id": "ADRC-17", "name": "Shiley-Marcos Alzheimer's Disease Research Center", "institution": "UC San Diego", "city": "La Jolla", "state": "CA", "lat": 32.8788, "lon": -117.2248, "grant_type": "P30"},
    {"id": "ADRC-18", "name": "South Texas Alzheimer's Disease Research Center", "institution": "UT Health San Antonio / UTRGV", "city": "San Antonio", "state": "TX", "lat": 29.5076, "lon": -98.5754, "grant_type": "P30"},
    {"id": "ADRC-19", "name": "Stanford Alzheimer's Disease Research Center", "institution": "Stanford University", "city": "Palo Alto", "state": "CA", "lat": 37.4346, "lon": -122.1753, "grant_type": "P30"},
    {"id": "ADRC-20", "name": "UC Davis Alzheimer's Disease Research Center", "institution": "UC Davis Health", "city": "Sacramento", "state": "CA", "lat": 38.5546, "lon": -121.4549, "grant_type": "P30"},
    {"id": "ADRC-21", "name": "UC Irvine Institute for Memory Impairments & Neuro Disorders", "institution": "UC Irvine", "city": "Irvine", "state": "CA", "lat": 33.6458, "lon": -117.8428, "grant_type": "P30"},
    {"id": "ADRC-22", "name": "UCSF Memory and Aging Center (ADRC)", "institution": "UC San Francisco", "city": "San Francisco", "state": "CA", "lat": 37.7676, "lon": -122.3902, "grant_type": "P30"},
    {"id": "ADRC-23", "name": "University of Alabama at Birmingham ADRC", "institution": "UAB Heersink School of Medicine", "city": "Birmingham", "state": "AL", "lat": 33.5059, "lon": -86.8017, "grant_type": "P30"},
    {"id": "ADRC-24", "name": "University of Kansas Alzheimer's Disease Research Center", "institution": "University of Kansas Medical Center", "city": "Fairway", "state": "KS", "lat": 39.0235, "lon": -94.6352, "grant_type": "P30"},
    {"id": "ADRC-25", "name": "University of Kentucky Sanders-Brown Center on Aging", "institution": "University of Kentucky", "city": "Lexington", "state": "KY", "lat": 38.0315, "lon": -84.5067, "grant_type": "P30"},
    {"id": "ADRC-26", "name": "University of Pennsylvania Alzheimer's Disease Research Center", "institution": "Penn Medicine", "city": "Philadelphia", "state": "PA", "lat": 39.9496, "lon": -75.1939, "grant_type": "P30"},
    {"id": "ADRC-27", "name": "University of Pittsburgh Alzheimer's Disease Research Center", "institution": "University of Pittsburgh / UPMC", "city": "Pittsburgh", "state": "PA", "lat": 40.4426, "lon": -79.9608, "grant_type": "P30"},
    {"id": "ADRC-28", "name": "USC Alzheimer's Disease Research Center", "institution": "Keck Medicine of USC", "city": "Los Angeles", "state": "CA", "lat": 34.0628, "lon": -118.2039, "grant_type": "P30"},
    {"id": "ADRC-29", "name": "UT Southwestern Alzheimer's Disease Research Center", "institution": "UT Southwestern Medical Center", "city": "Dallas", "state": "TX", "lat": 32.8124, "lon": -96.8398, "grant_type": "P30"},
    {"id": "ADRC-30", "name": "University of Washington Alzheimer's Disease Research Center", "institution": "UW Medicine / Harborview", "city": "Seattle", "state": "WA", "lat": 47.6042, "lon": -122.3239, "grant_type": "P30"},
    {"id": "ADRC-31", "name": "University of Wisconsin Alzheimer's Disease Research Center", "institution": "UW-Madison School of Medicine", "city": "Madison", "state": "WI", "lat": 43.0772, "lon": -89.4310, "grant_type": "P30"},
    {"id": "ADRC-32", "name": "Vanderbilt Memory and Alzheimer's Center (ADRC)", "institution": "Vanderbilt University Medical Center", "city": "Nashville", "state": "TN", "lat": 36.1419, "lon": -86.8012, "grant_type": "P30"},
    {"id": "ADRC-33", "name": "Wake Forest Alzheimer's Disease Research Center", "institution": "Wake Forest University School of Medicine", "city": "Winston-Salem", "state": "NC", "lat": 36.0906, "lon": -80.2683, "grant_type": "P30"},
    {"id": "ADRC-34", "name": "Knight Alzheimer's Disease Research Center", "institution": "Washington University in St. Louis", "city": "St. Louis", "state": "MO", "lat": 38.6365, "lon": -90.2643, "grant_type": "P30"},
    {"id": "ADRC-35", "name": "Yale Alzheimer's Disease Research Center", "institution": "Yale School of Medicine", "city": "New Haven", "state": "CT", "lat": 41.3036, "lon": -72.9346, "grant_type": "P30"},
    # 2 Exploratory P20 ADRCs
    {"id": "ADRC-36", "name": "New Mexico Exploratory Alzheimer's Disease Research Center", "institution": "University of New Mexico Health Sciences", "city": "Albuquerque", "state": "NM", "lat": 35.0897, "lon": -106.6194, "grant_type": "P20"},
    {"id": "ADRC-37", "name": "Cleveland Exploratory Alzheimer's Disease Research Center", "institution": "Cleveland Clinic / Case Western Reserve", "city": "Cleveland", "state": "OH", "lat": 41.5034, "lon": -81.6213, "grant_type": "P20"},
]

# 20 VA GRECCs (Geriatric Research, Education, and Clinical Centers — Veteran-only overlay)
VA_GRECCS = [
    {"id": "GRECC-01", "name": "Ann Arbor VA GRECC", "institution": "VA Ann Arbor Healthcare System", "city": "Ann Arbor", "state": "MI", "lat": 42.2869, "lon": -83.7131},
    {"id": "GRECC-02", "name": "Baltimore VA GRECC", "institution": "VA Maryland Health Care System", "city": "Baltimore", "state": "MD", "lat": 39.2904, "lon": -76.6231},
    {"id": "GRECC-03", "name": "Birmingham/Atlanta VA GRECC", "institution": "Birmingham & Atlanta VA Health Care", "city": "Birmingham", "state": "AL", "lat": 33.5050, "lon": -86.8005},
    {"id": "GRECC-04", "name": "Bronx VA GRECC", "institution": "James J. Peters VA Medical Center", "city": "Bronx", "state": "NY", "lat": 40.8687, "lon": -73.9056},
    {"id": "GRECC-05", "name": "Cleveland VA GRECC", "institution": "Louis Stokes Cleveland VA Medical Center", "city": "Cleveland", "state": "OH", "lat": 41.5141, "lon": -81.6137},
    {"id": "GRECC-06", "name": "Durham VA GRECC", "institution": "Durham VA Health Care System", "city": "Durham", "state": "NC", "lat": 36.0085, "lon": -78.9388},
    {"id": "GRECC-07", "name": "Eastern Colorado VA GRECC", "institution": "Rocky Mountain Regional VA Medical Center", "city": "Aurora", "state": "CO", "lat": 39.7441, "lon": -104.8322},
    {"id": "GRECC-08", "name": "Gainesville VA GRECC", "institution": "Malcom Randall VA Medical Center", "city": "Gainesville", "state": "FL", "lat": 29.6358, "lon": -82.3456},
    {"id": "GRECC-09", "name": "Greater Los Angeles VA GRECC", "institution": "VA Greater Los Angeles Healthcare System", "city": "Los Angeles", "state": "CA", "lat": 34.0537, "lon": -118.4542},
    {"id": "GRECC-10", "name": "Little Rock VA GRECC", "institution": "Central Arkansas Veterans Healthcare System", "city": "Little Rock", "state": "AR", "lat": 34.7445, "lon": -92.3186},
    {"id": "GRECC-11", "name": "Madison VA GRECC", "institution": "William S. Middleton Memorial Veterans Hospital", "city": "Madison", "state": "WI", "lat": 43.0758, "lon": -89.4292},
    {"id": "GRECC-12", "name": "Miami VA GRECC", "institution": "Bruce W. Carter VA Medical Center", "city": "Miami", "state": "FL", "lat": 25.7905, "lon": -80.2145},
    {"id": "GRECC-13", "name": "Minneapolis VA GRECC", "institution": "Minneapolis VA Health Care System", "city": "Minneapolis", "state": "MN", "lat": 44.9016, "lon": -93.2043},
    {"id": "GRECC-14", "name": "New England VA GRECC", "institution": "VA Boston Healthcare System", "city": "Boston", "state": "MA", "lat": 42.3274, "lon": -71.1114},
    {"id": "GRECC-15", "name": "Palo Alto VA GRECC", "institution": "VA Palo Alto Health Care System", "city": "Palo Alto", "state": "CA", "lat": 37.4048, "lon": -122.1404},
    {"id": "GRECC-16", "name": "Pittsburgh VA GRECC", "institution": "VA Pittsburgh Healthcare System", "city": "Pittsburgh", "state": "PA", "lat": 40.4451, "lon": -79.9613},
    {"id": "GRECC-17", "name": "Puget Sound VA GRECC", "institution": "VA Puget Sound Health Care System", "city": "Seattle", "state": "WA", "lat": 47.5618, "lon": -122.3095},
    {"id": "GRECC-18", "name": "Salt Lake City VA GRECC", "institution": "VA Salt Lake City Health Care System", "city": "Salt Lake City", "state": "UT", "lat": 40.7574, "lon": -111.8388},
    {"id": "GRECC-19", "name": "San Antonio VA GRECC", "institution": "South Texas Veterans Health Care System", "city": "San Antonio", "state": "TX", "lat": 29.5125, "lon": -98.5794},
    {"id": "GRECC-20", "name": "Tennessee Valley VA GRECC", "institution": "VA Tennessee Valley Healthcare System", "city": "Nashville", "state": "TN", "lat": 36.1436, "lon": -86.8037},
]

SESSION = requests.Session()
SESSION.headers.update({"User-Agent": "MemoryWaitAtlas-ETL/1.0 (+public-health-research)"})


def download_file(url: str, dest: Path, use_curl: bool = False) -> dict:
    if dest.exists() and dest.stat().st_size > 1000:
        print(f"  [cached] {dest.name} ({dest.stat().st_size:,} bytes)")
        return {"url": url, "file": dest.name, "bytes": dest.stat().st_size, "cached": True}
    print(f"  [fetch]  {dest.name} <- {url}")
    if use_curl:
        subprocess.run(["curl", "-fSL", "--retry", "3", "-o", str(dest), url], check=True)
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


def paginate_cms_api(base_url: str, filter_key: str, filter_val: str, size: int = 5000) -> list[dict]:
    rows = []
    offset = 0
    while True:
        params = {f"filter[{filter_key}]": filter_val, "size": size, "offset": offset}
        for attempt in range(4):
            try:
                r = SESSION.get(base_url, params=params, timeout=120)
                r.raise_for_status()
                batch = r.json()
                break
            except Exception as e:
                if attempt == 3:
                    raise
                print(f"    retry {attempt+1} for {filter_val} offset={offset}: {e}")
        if not batch:
            break
        rows.extend(batch)
        if len(batch) < size:
            break
        offset += size
    return rows


def fetch_cms_by_provider(dest: Path) -> pd.DataFrame:
    if dest.exists() and dest.stat().st_size > 10000:
        df = pd.read_parquet(dest)
        print(f"  [cached] {dest.name} ({len(df):,} rows)")
        return df

    print("  [fetch]  CMS By-Provider (CY 2024) for 5 target specialist types...")
    url = URLS["cms_by_provider_api"]
    types = CONFIG["supply_filters"]["cms_provider_types"]
    keep_cols = [
        "Rndrng_NPI", "Rndrng_Prvdr_Ent_Cd", "Rndrng_Prvdr_Type",
        "Rndrng_Prvdr_State_Abrvtn", "Rndrng_Prvdr_Zip5",
        "Rndrng_Prvdr_Mdcr_Prtcptg_Ind", "Tot_Benes", "Tot_Srvcs",
        "Bene_CC_BH_Alz_NonAlzdem_V2_Pct", "Bene_Avg_Age",
    ]
    all_rows = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as ex:
        futs = {ex.submit(paginate_cms_api, url, "Rndrng_Prvdr_Type", t): t for t in types}
        for fut in concurrent.futures.as_completed(futs):
            t = futs[fut]
            batch = fut.result()
            print(f"    {t}: {len(batch):,} rows")
            for r in batch:
                if r.get("Rndrng_Prvdr_Ent_Cd") == "I":
                    all_rows.append({k: r.get(k) for k in keep_cols})

    df = pd.DataFrame(all_rows)
    df["Tot_Benes"] = pd.to_numeric(df["Tot_Benes"], errors="coerce")
    df["Tot_Srvcs"] = pd.to_numeric(df["Tot_Srvcs"], errors="coerce")
    df["Bene_CC_BH_Alz_NonAlzdem_V2_Pct"] = pd.to_numeric(df["Bene_CC_BH_Alz_NonAlzdem_V2_Pct"], errors="coerce")
    df["Bene_Avg_Age"] = pd.to_numeric(df["Bene_Avg_Age"], errors="coerce")
    df["zip5"] = df["Rndrng_Prvdr_Zip5"].astype(str).str.strip().str.zfill(5).str[:5]
    df.to_parquet(dest, index=False)
    print(f"  [ok]     {dest.name} ({len(df):,} individual providers)")
    return df


def fetch_cms_by_service(dest: Path) -> pd.DataFrame:
    if dest.exists() and dest.stat().st_size > 1000:
        df = pd.read_parquet(dest)
        print(f"  [cached] {dest.name} ({len(df):,} rows)")
        return df

    print("  [fetch]  CMS By-Provider & Service (CY 2024) for 7 cognitive/DMT/PET HCPCS codes...")
    url = URLS["cms_by_service_api"]
    codes = CONFIG["supply_filters"]["cms_hcpcs_codes"]
    keep_cols = [
        "Rndrng_NPI", "Rndrng_Prvdr_Ent_Cd", "Rndrng_Prvdr_Type",
        "Rndrng_Prvdr_State_Abrvtn", "Rndrng_Prvdr_Zip5",
        "HCPCS_Cd", "Place_Of_Srvc", "Tot_Benes", "Tot_Srvcs",
    ]
    all_rows = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=7) as ex:
        futs = {ex.submit(paginate_cms_api, url, "HCPCS_Cd", c): c for c in codes}
        for fut in concurrent.futures.as_completed(futs):
            c = futs[fut]
            batch = fut.result()
            print(f"    HCPCS {c}: {len(batch):,} rows")
            for r in batch:
                all_rows.append({k: r.get(k) for k in keep_cols})

    df = pd.DataFrame(all_rows)
    df["Tot_Benes"] = pd.to_numeric(df["Tot_Benes"], errors="coerce")
    df["Tot_Srvcs"] = pd.to_numeric(df["Tot_Srvcs"], errors="coerce")
    df["zip5"] = df["Rndrng_Prvdr_Zip5"].astype(str).str.strip().str.zfill(5).str[:5]
    df.to_parquet(dest, index=False)
    print(f"  [ok]     {dest.name} ({len(df):,} service rows)")
    return df


def fetch_nppes_behavioral_neuro(dest: Path) -> pd.DataFrame:
    if dest.exists() and dest.stat().st_size > 1000:
        df = pd.read_parquet(dest)
        print(f"  [cached] {dest.name} ({len(df):,} rows)")
        return df

    print("  [fetch]  NPPES Behavioral Neurology & Neuropsychiatry (2084B0040X) across 50 states + DC...")
    url = URLS["nppes_api"]

    def fetch_state(st: str) -> list[dict]:
        found = []
        skip = 0
        while skip <= 1000:
            params = {
                "version": "2.1",
                "taxonomy_description": "Behavioral Neurology & Neuropsychiatry",
                "enumeration_type": "NPI-1",
                "state": st,
                "limit": 200,
                "skip": skip,
            }
            r = SESSION.get(url, params=params, timeout=60)
            r.raise_for_status()
            data = r.json()
            results = data.get("results") or []
            if not results:
                break
            for rec in results:
                taxs = rec.get("taxonomies") or []
                if not any(t.get("code") == "2084B0040X" for t in taxs):
                    continue
                basic = rec.get("basic") or {}
                if basic.get("status") != "A":
                    continue
                # Extract LOCATION address only (never MAILING)
                loc_addr = None
                for a in rec.get("addresses") or []:
                    if a.get("address_purpose") == "LOCATION":
                        loc_addr = a
                        break
                if not loc_addr:
                    continue
                z = re.sub(r"[^0-9]", "", str(loc_addr.get("postal_code", "")))[:5]
                found.append({
                    "npi": str(rec.get("number")),
                    "state": loc_addr.get("state", st),
                    "zip5": z.zfill(5) if z else "",
                    "city": loc_addr.get("city", ""),
                })
            if len(results) < 200:
                break
            skip += 200
        return found

    all_rows = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
        for res in ex.map(fetch_state, STATE_ABBRS):
            all_rows.extend(res)

    df = pd.DataFrame(all_rows).drop_duplicates(subset=["npi"])
    df.to_parquet(dest, index=False)
    print(f"  [ok]     {dest.name} ({len(df):,} unique active Behavioral Neurologists)")
    return df


def fetch_cms_pos(dest: Path) -> pd.DataFrame:
    if dest.exists() and dest.stat().st_size > 10000:
        df = pd.read_parquet(dest)
        print(f"  [cached] {dest.name} ({len(df):,} rows)")
        return df

    print("  [fetch]  CMS POS QIES Q3 2026 (Hospitals PRVDR_CTGRY_CD=01)...")
    url = URLS["cms_pos_api"]
    batch = paginate_cms_api(url, "PRVDR_CTGRY_CD", "01", size=5000)
    keep = [
        "PRVDR_NUM", "FAC_NAME", "STATE_CD", "ZIP_CD",
        "FIPS_STATE_CD", "FIPS_CNTY_CD",
        "MGNTC_RSNC_IMG_SRVC_CD", "PET_SCAN_SRVC_CD",
        "GRTRC_PSYCH_SRVC_CD", "CT_SCAN_SRVC_CD", "BED_CNT",
    ]
    df = pd.DataFrame([{k: r.get(k) for k in keep} for r in batch])
    df.to_parquet(dest, index=False)
    print(f"  [ok]     {dest.name} ({len(df):,} hospital rows)")
    return df


def build_county_spatial_index(cb_zip: Path):
    """Load 2024 Census county polygons into an STRtree for fast point-in-polygon FIPS lookup."""
    shp_dir = RAW_DIR / "cb_2024_us_county_5m"
    if not shp_dir.exists():
        with zipfile.ZipFile(cb_zip) as zf:
            zf.extractall(shp_dir)
    shp_file = next(shp_dir.glob("*.shp"))
    sf = shapefile.Reader(str(shp_file))
    fields = [f[0] for f in sf.fields[1:]]
    geoms = []
    fips_list = []
    for sr in sf.iterShapeRecords():
        rec = dict(zip(fields, sr.record))
        geoid = str(rec["GEOID"]).zfill(5)
        if geoid[:2] not in US_STATES:
            continue
        geoms.append(shape(sr.shape.__geo_interface__))
        fips_list.append(geoid)
    tree = STRtree(geoms)
    return tree, geoms, fips_list


def point_to_fips(lon: float, lat: float, tree, geoms, fips_list) -> str | None:
    pt = Point(lon, lat)
    for idx in tree.query(pt):
        if geoms[idx].contains(pt):
            return fips_list[idx]
    # Fallback: nearest polygon within ~0.25 deg (coastal points)
    nearest_idx = tree.nearest(pt)
    if geoms[nearest_idx].distance(pt) < 0.25:
        return fips_list[nearest_idx]
    return None


def build_place_geocoder(gaz_zip: Path, ruca_zips_csv: Path, zip_to_county: pd.DataFrame, counties_df: pd.DataFrame):
    """Build fast (CITY_NORM, STATE) -> (lat, lon, fips) lookup using Census 2024 Places Gazetteer + USPS RUCA ZIP PO names."""
    gaz_dir = RAW_DIR / "gaz_places_2024"
    if not gaz_dir.exists():
        with zipfile.ZipFile(gaz_zip) as zf:
            zf.extractall(gaz_dir)
    txt_file = next(gaz_dir.glob("*.txt"))
    gaz = pd.read_csv(txt_file, sep="\t", dtype=str)
    gaz.columns = [c.strip() for c in gaz.columns]

    def norm_city(name: str) -> str:
        s = str(name).upper().strip()
        # Remove Census place suffixes
        s = re.sub(
            r"\s+(CITY|TOWN|VILLAGE|BOROUGH|CDP|MUNICIPALITY|URBAN COUNTY|CONSOLIDATED GOVERNMENT|UNIFIED GOVERNMENT|METRO GOVERNMENT|METROPOLITAN GOVERNMENT|BALANCE|\(BALANCE\))$",
            "",
            s,
        )
        s = re.sub(r"\s+(CITY|TOWN|VILLAGE|BOROUGH|CDP)$", "", s)
        s = re.sub(r"[^A-Z0-9 ]", "", s)
        return re.sub(r"\s+", " ", s).strip()

    place_map: dict[tuple[str, str], tuple[float, float]] = {}
    for _, row in gaz.iterrows():
        st = str(row["USPS"]).strip().upper()
        lat = float(row["INTPTLAT"])
        lon = float(row["INTPTLONG"])
        c1 = norm_city(row["NAME"])
        c2 = re.sub(r"[^A-Z0-9 ]", "", str(row["NAME"]).upper()).strip()
        if (c1, st) not in place_map:
            place_map[(c1, st)] = (lat, lon)
        if (c2, st) not in place_map:
            place_map[(c2, st)] = (lat, lon)

    # Secondary fallback: USPS RUCA ZIP PO Names -> primary county -> county centroid
    ruca_z = pd.read_csv(ruca_zips_csv, dtype=str, encoding="latin1")
    ruca_z.columns = [c.strip() for c in ruca_z.columns]
    zip_primary = (
        zip_to_county.sort_values("weight", ascending=False)
        .drop_duplicates(subset=["zip5"])
        .set_index("zip5")["fips"]
        .to_dict()
    )
    county_ll = counties_df.set_index("fips")[["lat", "lon"]].to_dict("index")

    po_map: dict[tuple[str, str], tuple[float, float, str]] = {}
    zip_col = "ZIPCode" if "ZIPCode" in ruca_z.columns else ruca_z.columns[0]
    st_col = "State" if "State" in ruca_z.columns else "STATE"
    po_col = "POName" if "POName" in ruca_z.columns else "PO_NAME"
    for _, row in ruca_z.iterrows():
        z = str(row[zip_col]).strip().zfill(5)[:5]
        st = str(row[st_col]).strip().upper()
        po = re.sub(r"[^A-Z0-9 ]", "", str(row[po_col]).upper()).strip()
        fips = zip_primary.get(z)
        if fips and fips in county_ll and (po, st) not in po_map:
            po_map[(po, st)] = (county_ll[fips]["lat"], county_ll[fips]["lon"], fips)

    return place_map, po_map, norm_city


def parse_guide_sites(guide_xlsx: Path, place_map, po_map, norm_city, tree, geoms, fips_list) -> list[dict]:
    wb = openpyxl.load_workbook(guide_xlsx, read_only=True, data_only=True)
    ws = wb.active
    rows = list(ws.iter_rows(values_only=True))
    # Locate header row containing GUIDEID
    hdr_idx = None
    for i, r in enumerate(rows[:10]):
        if r and any(str(c).strip() == "GUIDEID" for c in r if c is not None):
            hdr_idx = i
            break
    if hdr_idx is None:
        raise ValueError("Could not find GUIDEID header row in guide-participant-list.xlsx")

    headers = [str(c).strip() if c is not None else f"col_{j}" for j, c in enumerate(rows[hdr_idx])]
    sites = []
    matched = 0
    for idx, r in enumerate(rows[hdr_idx + 1 :], start=1):
        if not r or all(c is None or str(c).strip() == "" for c in r):
            continue
        rec = dict(zip(headers, r))
        guide_id = str(rec.get("GUIDEID") or "").strip()
        if not guide_id:
            continue
        legal = str(rec.get("Legal Business Name") or "").strip()
        dba = str(rec.get("Doing Business As") or "").strip()
        name = dba if dba and dba.lower() != "not reported" else legal
        telehealth_raw = str(rec.get("Telehealth Services Available") or "").strip()
        telehealth = telehealth_raw.lower() == "yes"
        service_states = str(rec.get("State(s) in which Participant Provides Services") or "").strip()
        city = str(rec.get("City") or "").strip()
        state = str(rec.get("State") or "").strip().upper()
        phone = str(rec.get("Phone Number") or "").strip()
        website = str(rec.get("Website(s)") or "").strip()

        lat, lon, fips = None, None, None
        if city and state and city.lower() != "not reported" and len(state) == 2:
            key = (norm_city(city), state)
            if key in place_map:
                lat, lon = place_map[key]
                fips = point_to_fips(lon, lat, tree, geoms, fips_list)
            elif key in po_map:
                lat, lon, fips = po_map[key]
            else:
                # Try raw alphanumeric city
                key2 = (re.sub(r"[^A-Z0-9 ]", "", city.upper()).strip(), state)
                if key2 in place_map:
                    lat, lon = place_map[key2]
                    fips = point_to_fips(lon, lat, tree, geoms, fips_list)
                elif key2 in po_map:
                    lat, lon, fips = po_map[key2]

        if fips:
            matched += 1

        sites.append({
            "id": f"{guide_id}-{idx}",
            "guide_id": guide_id,
            "type": "GUIDE",
            "name": name,
            "institution": legal,
            "city": city if city.lower() != "not reported" else "",
            "state": state if len(state) == 2 else "",
            "service_states": service_states,
            "telehealth": telehealth,
            "fips": fips,
            "lat": round(lat, 5) if lat is not None else None,
            "lon": round(lon, 5) if lon is not None else None,
            "phone": phone if phone.lower() != "not reported" else "",
            "website": website if website.lower() != "not reported" else "",
        })

    print(f"  [ok]     Parsed {len(sites)} GUIDE locations ({matched} geocoded to 2024 County FIPS)")
    return sites


def remap_legacy_fips_series(s: pd.Series, ct_map: dict) -> pd.Series:
    """Map legacy 8 CT county FIPS to dominant 2024 CT planning region (for facility-level FIPS)."""
    dominant = {}
    for old_f, targets in ct_map.items():
        best_new = max(targets.items(), key=lambda kv: kv[1])[0]
        dominant[old_f] = best_new
    # Also map 2020 Valdez-Cordova AK (02261) -> Chugach (02063) if encountered
    dominant["02261"] = "02063"
    return s.map(lambda x: dominant.get(x, x))


def main():
    print("=== 01_fetch_supply.py: Building Real National Specialist Supply Dataset ===")
    counties_df = pd.read_parquet(PROC_DIR / "counties_demand_geo.parquet")
    zip_to_county = pd.read_parquet(PROC_DIR / "zip_to_county_2024.parquet")
    ct_map = json.loads((PROC_DIR / "ct_legacy_to_2024.json").read_text())

    # 1. Fetch raw supply datasets
    prov_df = fetch_cms_by_provider(RAW_DIR / "cms_by_provider_cy2024.parquet")
    svc_df = fetch_cms_by_service(RAW_DIR / "cms_by_service_cy2024.parquet")
    bneuro_df = fetch_nppes_behavioral_neuro(RAW_DIR / "nppes_behavioral_neuro.parquet")
    pos_df = fetch_cms_pos(RAW_DIR / "cms_pos_hospitals_q3_2026.parquet")

    guide_meta = download_file(URLS["cms_guide_xlsx"], RAW_DIR / "guide-participant-list.xlsx", use_curl=True)
    hpsa_mh_meta = download_file(URLS["hrsa_hpsa_mh"], RAW_DIR / "BCD_HPSA_FCT_DET_MH.csv", use_curl=True)
    hpsa_pc_meta = download_file(URLS["hrsa_hpsa_pc"], RAW_DIR / "BCD_HPSA_FCT_DET_PC.csv", use_curl=True)

    # 2. Tag NPIs from CMS By-Service (99483, 96132) & NPPES Behavioral Neuro (2084B0040X)
    bneuro_npis = set(bneuro_df["npi"].astype(str))
    cpt_99483_npis = set(svc_df.loc[svc_df["HCPCS_Cd"] == "99483", "Rndrng_NPI"].astype(str))
    cpt_96132_npis = set(svc_df.loc[svc_df["HCPCS_Cd"] == "96132", "Rndrng_NPI"].astype(str))
    print(f"  [info]   Behavioral Neuro NPIs: {len(bneuro_npis):,} | 99483 billers: {len(cpt_99483_npis):,} | 96132 billers: {len(cpt_96132_npis):,}")

    # 3. Classify CMS By-Provider individual clinicians into Tiers
    prov_df["npi"] = prov_df["Rndrng_NPI"].astype(str)
    prov_df["is_bneuro"] = prov_df["npi"].isin(bneuro_npis)
    prov_df["bills_99483"] = prov_df["npi"].isin(cpt_99483_npis)
    prov_df["bills_96132"] = prov_df["npi"].isin(cpt_96132_npis)
    alz_pct = prov_df["Bene_CC_BH_Alz_NonAlzdem_V2_Pct"]

    def classify_tier(row) -> str:
        ptype = row["Rndrng_Prvdr_Type"]
        if row["is_bneuro"] or ptype == "Neuropsychiatry":
            return "t1_behavioral_neuro"
        if ptype == "Neurology":
            if row["bills_99483"] or (pd.notna(row["Bene_CC_BH_Alz_NonAlzdem_V2_Pct"]) and row["Bene_CC_BH_Alz_NonAlzdem_V2_Pct"] >= 15):
                return "t2a_dementia_active_neuro"
            if pd.isna(row["Bene_CC_BH_Alz_NonAlzdem_V2_Pct"]) or row["Bene_CC_BH_Alz_NonAlzdem_V2_Pct"] >= 5:
                return "t2b_moderate_neuro"
            return "t2c_low_dementia_neuro"
        if ptype in ("Geriatric Medicine", "Geriatric Psychiatry"):
            return "t3_geriatrics_psych"
        if ptype == "Psychologist, Clinical":
            if row["bills_96132"] or row["bills_99483"] or (pd.notna(row["Bene_CC_BH_Alz_NonAlzdem_V2_Pct"]) and row["Bene_CC_BH_Alz_NonAlzdem_V2_Pct"] >= 15):
                return "t4_neuropsych_dementia"
            return "t4_psych_other"
        return "other"

    prov_df["tier"] = prov_df.apply(classify_tier, axis=1)

    # Also add NPPES Behavioral Neurologists NOT in CMS By-Provider (e.g., VA/MA-only/academic)
    cms_npis = set(prov_df["npi"])
    extra_bneuro = bneuro_df[~bneuro_df["npi"].isin(cms_npis)].copy()
    if len(extra_bneuro) > 0:
        extra_bneuro["Rndrng_Prvdr_Type"] = "Behavioral Neurology (NPPES)"
        extra_bneuro["tier"] = "t1_behavioral_neuro"
        extra_bneuro["bills_99483"] = extra_bneuro["npi"].isin(cpt_99483_npis)
        extra_bneuro["bills_96132"] = extra_bneuro["npi"].isin(cpt_96132_npis)
        extra_bneuro["Bene_CC_BH_Alz_NonAlzdem_V2_Pct"] = np.nan
        extra_bneuro["Tot_Benes"] = np.nan
        extra_bneuro["is_cms_verified"] = False
    prov_df["is_cms_verified"] = True

    combined_prov = pd.concat(
        [
            prov_df[["npi", "zip5", "tier", "bills_99483", "bills_96132", "Bene_CC_BH_Alz_NonAlzdem_V2_Pct", "Tot_Benes", "is_cms_verified"]],
            extra_bneuro[["npi", "zip5", "tier", "bills_99483", "bills_96132", "Bene_CC_BH_Alz_NonAlzdem_V2_Pct", "Tot_Benes", "is_cms_verified"]] if len(extra_bneuro) > 0 else pd.DataFrame(),
        ],
        ignore_index=True,
    )

    # Join ZIP5 -> 2024 County FIPS (area-weighted split for multi-county ZCTAs)
    prov_geo = combined_prov.merge(zip_to_county[["zip5", "fips", "weight"]], on="zip5", how="inner")
    prov_geo = prov_geo[prov_geo["fips"].str[:2].isin(US_STATES)].copy()
    # Weighted FTE contribution (1.0 for CMS-verified, 0.7 for NPPES-only behavioral neuro)
    prov_geo["fte_w"] = prov_geo["weight"] * np.where(prov_geo["is_cms_verified"], 1.0, 0.7)

    tier_piv = prov_geo.pivot_table(
        index="fips", columns="tier", values="fte_w", aggfunc="sum", fill_value=0.0
    ).reset_index()

    for col in [
        "t1_behavioral_neuro", "t2a_dementia_active_neuro", "t2b_moderate_neuro",
        "t2c_low_dementia_neuro", "t3_geriatrics_psych", "t4_neuropsych_dementia", "t4_psych_other"
    ]:
        if col not in tier_piv.columns:
            tier_piv[col] = 0.0

    # 99483 and 96132 biller counts by county
    b99483 = prov_geo[prov_geo["bills_99483"]].groupby("fips")["weight"].sum().rename("cpt_99483_billers")
    b96132 = prov_geo[prov_geo["bills_96132"]].groupby("fips")["weight"].sum().rename("cpt_96132_billers")

    # 4. Realized DMT Infusion (J0174/J0175) & Amyloid PET (A9586/Q9982/Q9983) Sites by County
    dmt_svc = svc_df[svc_df["HCPCS_Cd"].isin(["J0174", "J0175"])].copy()
    pet_svc = svc_df[svc_df["HCPCS_Cd"].isin(["A9586", "Q9982", "Q9983"])].copy()

    # Use primary county per ZIP5 for discrete site counts
    zip_primary = (
        zip_to_county.sort_values("weight", ascending=False)
        .drop_duplicates(subset=["zip5"])[["zip5", "fips"]]
    )
    dmt_geo = dmt_svc.merge(zip_primary, on="zip5", how="inner")
    dmt_sites_cnt = dmt_geo.groupby("fips")["Rndrng_NPI"].nunique().rename("dmt_infusion_sites")
    dmt_benes = dmt_geo.groupby("fips")["Tot_Benes"].sum().rename("dmt_infusion_benes")

    pet_geo = pet_svc.merge(zip_primary, on="zip5", how="inner")
    pet_sites_cnt = pet_geo.groupby("fips")["Rndrng_NPI"].nunique().rename("amyloid_pet_sites")

    # 5. CMS POS Hospitals (MRI, PET, Geriatric Psych)
    pos_df["fips_raw"] = (
        pos_df["FIPS_STATE_CD"].astype(str).str.strip().str.zfill(2)
        + pos_df["FIPS_CNTY_CD"].astype(str).str.strip().str.zfill(3)
    )
    pos_df["fips"] = remap_legacy_fips_series(pos_df["fips_raw"], ct_map)
    pos_df = pos_df[pos_df["fips"].str[:2].isin(US_STATES)].copy()
    pos_df["has_mri"] = pos_df["MGNTC_RSNC_IMG_SRVC_CD"].astype(str).isin(["1", "2", "3"]).astype(int)
    pos_df["has_pet"] = pos_df["PET_SCAN_SRVC_CD"].astype(str).isin(["1", "2", "3"]).astype(int)
    pos_df["has_geripsych"] = pos_df["GRTRC_PSYCH_SRVC_CD"].astype(str).isin(["1", "2", "3"]).astype(int)

    pos_agg = pos_df.groupby("fips").agg(
        pos_hospitals=("PRVDR_NUM", "count"),
        pos_mri_hospitals=("has_mri", "sum"),
        pos_pet_hospitals=("has_pet", "sum"),
        pos_geripsych_hospitals=("has_geripsych", "sum"),
    ).reset_index()

    # 6. HRSA HPSA Mental Health & Primary Care (Designated only)
    def agg_hpsa(csv_path: Path, prefix: str) -> pd.DataFrame:
        df = pd.read_csv(csv_path, dtype=str, low_memory=False)
        df = df[df["HPSA Status"].str.strip() == "Designated"].copy()
        df["fips_raw"] = df["Common State County FIPS Code"].astype(str).str.strip().str.zfill(5)
        df["fips"] = remap_legacy_fips_series(df["fips_raw"], ct_map)
        df = df[df["fips"].str[:2].isin(US_STATES)].copy()
        df["score"] = pd.to_numeric(df["HPSA Score"], errors="coerce").fillna(0.0)
        agg = df.groupby("fips").agg(
            **{
                f"hpsa_{prefix}_designated": ("score", lambda s: 1),
                f"hpsa_{prefix}_max_score": ("score", "max"),
            }
        ).reset_index()
        return agg

    hpsa_mh = agg_hpsa(RAW_DIR / "BCD_HPSA_FCT_DET_MH.csv", "mh")
    hpsa_pc = agg_hpsa(RAW_DIR / "BCD_HPSA_FCT_DET_PC.csv", "pc")

    # 7. Spatial index + Memory Centers (37 ADRCs + 20 GRECCs + 525 GUIDE sites)
    print("  [geo]    Building 2024 County spatial index for ADRC/GRECC/GUIDE geocoding...")
    tree, geoms, fips_list = build_county_spatial_index(RAW_DIR / "cb_2024_us_county_5m.zip")
    place_map, po_map, norm_city = build_place_geocoder(
        RAW_DIR / "2024_Gaz_place_national.zip",
        RAW_DIR / "2020-ruca-zips.csv",
        zip_to_county,
        counties_df,
    )

    adrc_records = []
    for a in NIA_ADRCS:
        f = point_to_fips(a["lon"], a["lat"], tree, geoms, fips_list)
        adrc_records.append({
            **a,
            "type": "ADRC",
            "fips": f,
            "telehealth": True,
        })

    grecc_records = []
    for g in VA_GRECCS:
        f = point_to_fips(g["lon"], g["lat"], tree, geoms, fips_list)
        grecc_records.append({
            **g,
            "type": "GRECC",
            "fips": f,
            "veteran_only": True,
            "telehealth": True,
        })

    guide_records = parse_guide_sites(
        RAW_DIR / "guide-participant-list.xlsx",
        place_map, po_map, norm_city, tree, geoms, fips_list,
    )

    memory_centers = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "counts": {
            "adrc_total": len(adrc_records),
            "adrc_p30": sum(1 for a in adrc_records if a["grant_type"] == "P30"),
            "adrc_p20": sum(1 for a in adrc_records if a["grant_type"] == "P20"),
            "guide_total": len(guide_records),
            "guide_geocoded": sum(1 for g in guide_records if g["fips"]),
            "guide_unique_orgs": len({g["guide_id"] for g in guide_records}),
            "grecc_total": len(grecc_records),
        },
        "adrcs": adrc_records,
        "guide_sites": guide_records,
        "greccs": grecc_records,
    }
    mc_path = PROC_DIR / "memory_centers.json"
    mc_path.write_text(json.dumps(memory_centers, indent=2))
    print(f"  [ok]     Saved {mc_path} ({mc_path.stat().st_size:,} bytes)")

    # Aggregate ADRC / GUIDE / GRECC counts per County FIPS
    adrc_cnt = pd.Series([a["fips"] for a in adrc_records if a["fips"]]).value_counts().rename("adrc_count")
    guide_cnt = pd.Series([g["fips"] for g in guide_records if g["fips"]]).value_counts().rename("guide_count")
    grecc_cnt = pd.Series([g["fips"] for g in grecc_records if g["fips"]]).value_counts().rename("grecc_count")

    # 8. Merge all supply metrics onto the complete 2024 US County backbone (~3,144 counties)
    supply = counties_df[["fips", "state_abbr", "county_name"]].copy()
    supply = supply.merge(tier_piv, on="fips", how="left")
    for s in [b99483, b96132, dmt_sites_cnt, dmt_benes, pet_sites_cnt, adrc_cnt, guide_cnt, grecc_cnt]:
        supply = supply.merge(s.reset_index().rename(columns={"index": "fips"}), on="fips", how="left")
    supply = supply.merge(pos_agg, on="fips", how="left")
    supply = supply.merge(hpsa_mh, on="fips", how="left")
    supply = supply.merge(hpsa_pc, on="fips", how="left")

    num_cols = [c for c in supply.columns if c not in ("fips", "state_abbr", "county_name")]
    for c in num_cols:
        supply[c] = supply[c].fillna(0.0)

    # Round float FTEs cleanly and cast integer facility/program counts
    int_cols = [
        "dmt_infusion_sites", "dmt_infusion_benes", "amyloid_pet_sites",
        "adrc_count", "guide_count", "grecc_count",
        "pos_hospitals", "pos_mri_hospitals", "pos_pet_hospitals", "pos_geripsych_hospitals",
        "hpsa_mh_designated", "hpsa_pc_designated",
    ]
    for c in int_cols:
        supply[c] = supply[c].round().astype(int)
    for c in [x for x in num_cols if x not in int_cols]:
        supply[c] = supply[c].round(3)

    supply["total_dementia_capable_spec"] = (
        supply["t1_behavioral_neuro"]
        + supply["t2a_dementia_active_neuro"]
        + supply["t2b_moderate_neuro"]
        + supply["t3_geriatrics_psych"]
    ).round(3)

    out_pq = PROC_DIR / "county_supply.parquet"
    out_csv = PROC_DIR / "county_supply.csv"
    supply.to_parquet(out_pq, index=False)
    supply.to_csv(out_csv, index=False)
    print(f"  [ok]     Saved {out_pq} ({len(supply):,} counties)")

    # 9. Write consolidated etl_sources_manifest.json
    dg_meta_path = RAW_DIR / "_demand_geo_fetch_meta.json"
    dg_meta = json.loads(dg_meta_path.read_text()) if dg_meta_path.exists() else {}
    manifest = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "county_count": int(len(supply)),
        "fips_vintage": "2024 US Census (includes CT 9 planning regions 09110-09190)",
        "demand_geo_sources": dg_meta.get("sources", {}),
        "supply_sources": {
            "cms_by_provider_cy2024": {
                "url": URLS["cms_by_provider_api"],
                "rows": int(len(prov_df)),
                "vintage": "CY 2024",
            },
            "cms_by_service_cy2024": {
                "url": URLS["cms_by_service_api"],
                "rows": int(len(svc_df)),
                "vintage": "CY 2024",
            },
            "nppes_behavioral_neuro_2084B0040X": {
                "url": URLS["nppes_api"],
                "rows": int(len(bneuro_df)),
                "vintage": "Live Dec 2026",
            },
            "cms_pos_hospitals_q3_2026": {
                "url": URLS["cms_pos_api"],
                "rows": int(len(pos_df)),
                "vintage": "Q3 2026",
            },
            "cms_guide_participants": {
                **guide_meta,
                "locations": len(guide_records),
                "unique_orgs": memory_centers["counts"]["guide_unique_orgs"],
                "vintage": "Oct 2026",
            },
            "hrsa_hpsa_mh": {**hpsa_mh_meta, "designated_counties": int(len(hpsa_mh))},
            "hrsa_hpsa_pc": {**hpsa_pc_meta, "designated_counties": int(len(hpsa_pc))},
            "nia_adrcs": {
                "source": "NIA / NACC Directory (curated 35 P30 + 2 P20)",
                "count": len(adrc_records),
            },
            "va_greccs": {
                "source": "VA GRECC Directory (curated 20 sites, Veteran-only overlay)",
                "count": len(grecc_records),
            },
        },
        "summary_totals": {
            "t1_behavioral_neuro_fte": round(float(supply["t1_behavioral_neuro"].sum()), 1),
            "t2a_dementia_active_neuro_fte": round(float(supply["t2a_dementia_active_neuro"].sum()), 1),
            "t2b_moderate_neuro_fte": round(float(supply["t2b_moderate_neuro"].sum()), 1),
            "t3_geriatrics_psych_fte": round(float(supply["t3_geriatrics_psych"].sum()), 1),
            "t4_neuropsych_dementia_fte": round(float(supply["t4_neuropsych_dementia"].sum()), 1),
            "cpt_99483_billers": round(float(supply["cpt_99483_billers"].sum()), 1),
            "dmt_infusion_sites": int(supply["dmt_infusion_sites"].sum()),
            "amyloid_pet_sites": int(supply["amyloid_pet_sites"].sum()),
            "pos_mri_hospitals": int(supply["pos_mri_hospitals"].sum()),
            "pos_pet_hospitals": int(supply["pos_pet_hospitals"].sum()),
            "counties_with_zero_dementia_spec": int((supply["total_dementia_capable_spec"] == 0).sum()),
        },
    }
    manifest_path = PROC_DIR / "etl_sources_manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2))
    print(f"=== Done! Manifest written to {manifest_path} ===")
    print(json.dumps(manifest["summary_totals"], indent=2))


if __name__ == "__main__":
    main()
