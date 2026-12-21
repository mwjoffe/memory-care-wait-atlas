#!/usr/bin/env python3
"""
06_export_web_assets.py
=======================
Exports compact, production-ready static JSON & TopoJSON assets to
web/public/data/ conforming strictly to the locked @web-app schema contract:
  - us_counties_2024.topojson
  - county_metrics.json
  - memory_centers.json
  - scenario_coefficients.json
  - metadata_manifest.json
"""

from __future__ import annotations

import gzip
import hashlib
import json
import math
import shutil
import subprocess
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import pandas as pd

ROOT_DIR = Path(__file__).resolve().parent.parent
PROCESSED_DIR = ROOT_DIR / "etl" / "processed"
WEB_DATA_DIR = ROOT_DIR / "web" / "public" / "data"


def clean_num(val: Any, digits: int = 1) -> float | None:
    if val is None or (isinstance(val, float) and (math.isnan(val) or math.isinf(val))):
        return None
    if pd.isna(val):
        return None
    return round(float(val), digits)


def file_stats(path: Path) -> dict[str, Any]:
    raw = path.read_bytes()
    gz = gzip.compress(raw, compresslevel=9)
    sha = hashlib.sha256(raw).hexdigest()
    return {
        "bytes": len(raw),
        "gzip_bytes": len(gz),
        "sha256": sha,
    }


def export_topojson() -> Path:
    """Copy or convert us_counties_2024.topojson into web/public/data/."""
    dst = WEB_DATA_DIR / "us_counties_2024.topojson"
    src_topo = PROCESSED_DIR / "us_counties_2024.topojson"
    src_geo = PROCESSED_DIR / "us_counties_2024.geojson"

    if src_topo.exists():
        shutil.copy2(src_topo, dst)
        return dst

    if src_geo.exists():
        # Convert GeoJSON -> simplified TopoJSON via npx mapshaper
        cmd = [
            "npx", "--yes", "mapshaper",
            str(src_geo),
            "-simplify", "12%", "keep-shapes",
            "-o", f"format=topojson", "id-field=GEOID", "quantization=1e4",
            str(dst),
        ]
        print(f"[06_export_web_assets] Converting GeoJSON to TopoJSON: {' '.join(cmd)}")
        subprocess.run(cmd, check=True)
        return dst

    raise FileNotFoundError(f"Neither {src_topo} nor {src_geo} found in {PROCESSED_DIR}")


def main() -> None:
    WEB_DATA_DIR.mkdir(parents=True, exist_ok=True)
    print(f"[06_export_web_assets] Exporting static web assets to {WEB_DATA_DIR}...")

    df = pd.read_parquet(PROCESSED_DIR / "model_county_results.parquet")
    with open(PROCESSED_DIR / "model_scenario_coefficients.json", "r", encoding="utf-8") as f:
        scenario_coeff = json.load(f)
    with open(PROCESSED_DIR / "model_calibration_summary.json", "r", encoding="utf-8") as f:
        cal_summary = json.load(f)
    with open(PROCESSED_DIR / "memory_centers.json", "r", encoding="utf-8") as f:
        raw_centers = json.load(f)

    # 1. Export county_metrics.json (compact minified JSON)
    county_metrics: dict[str, Any] = {}
    for _, r in df.iterrows():
        fips = str(r["fips"]).zfill(5)
        county_metrics[fips] = {
            "n": str(r["n"]),
            "st": str(r["st"]),
            "u": int(r["u"]),
            "lat": round(float(r["lat"]), 4),
            "lon": round(float(r["lon"]), 4),
            "p65": int(r["p65"]),
            "d_prev": int(r["d_prev"]),
            "d_inc_eval": int(r["d_inc_eval"]),
            "phi": round(float(r["phi"]), 3),
            "ma_pct": round(float(r["ma_pct"]), 3),
            "sup": {
                "t1": round(float(r["t1"]), 2),
                "t2a": round(float(r["t2a"]), 2),
                "t2b": round(float(r["t2b"]), 2),
                "t3": round(float(r["t3"]), 2),
                "np_psy": round(float(r["np_psy"]), 2),
                "slots": int(r["slots"]),
            },
            "catch_sup": {
                "t1": round(float(r["catch_t1"]), 1),
                "t2a": round(float(r["catch_t2a"]), 1),
                "t2b": round(float(r["catch_t2b"]), 1),
                "t3": round(float(r["catch_t3"]), 1),
                "np_psy": round(float(r["catch_np_psy"]), 1),
            },
            "infra": {
                "adrc": int(r["adrc"]),
                "guide": int(r["guide"]),
                "grecc": int(r["grecc"]),
                "mri": int(r["mri"]),
                "pet": int(r["pet"]),
                "dmt_sites": int(r["dmt_sites"]),
                "dmt_ready": int(r["dmt_ready"]),
            },
            "dist": {
                "nearest_spec_mi": round(float(r["nearest_spec_mi"]), 1),
                "nearest_adrc_mi": round(float(r["nearest_adrc_mi"]), 1),
                "drive_min": int(r["drive_min"]),
                "out_of_mkt": round(float(r["out_of_mkt"]), 3),
            },
            "rho": {
                "r30": [round(float(r["rho_r30_0"]), 3), round(float(r["rho_r30_1"]), 3), round(float(r["rho_r30_2"]), 3)],
                "r60": [round(float(r["rho_r60_0"]), 3), round(float(r["rho_r60_1"]), 3), round(float(r["rho_r60_2"]), 3)],
                "r90": [round(float(r["rho_r90_0"]), 3), round(float(r["rho_r90_1"]), 3), round(float(r["rho_r90_2"]), 3)],
                "r120": [round(float(r["rho_r120_0"]), 3), round(float(r["rho_r120_1"]), 3), round(float(r["rho_r120_2"]), 3)],
            },
            "wait_base": {
                "p25": int(r["wait_p25"]),
                "p50": int(r["wait_p50"]),
                "p75": int(r["wait_p75"]),
                "iqr_ratio": round(float(r["iqr_ratio"]), 3),
            },
            "conf": str(r["conf"]),
            "conf_reason": str(r["conf_reason"]),
            "hpsa_mh": int(r["hpsa_mh"]),
            "hpsa_pc": int(r["hpsa_pc"]),
            "places": {
                "cog": clean_num(r["places_cog"], 1),
                "indep": clean_num(r["places_indep"], 1),
                "lone": clean_num(r["places_lone"], 1),
                "trpt": clean_num(r["places_trpt"], 1),
            },
            "nearest_centers": json.loads(str(r["nearest_centers_json"])),
        }

    metrics_path = WEB_DATA_DIR / "county_metrics.json"
    metrics_path.write_text(json.dumps(county_metrics, separators=(",", ":")), encoding="utf-8")

    # 2. Export memory_centers.json (flattened & normalized to locked contract)
    if isinstance(raw_centers, dict):
        flat_centers = (
            list(raw_centers.get("adrcs", []))
            + list(raw_centers.get("guide_sites", []))
            + list(raw_centers.get("greccs", []))
        )
    else:
        flat_centers = list(raw_centers)

    clean_centers: list[dict[str, Any]] = []
    skipped_no_coords = 0
    for idx, c in enumerate(flat_centers):
        lat_val = c.get("lat")
        lon_val = c.get("lon")
        if lat_val is None or lon_val is None:
            skipped_no_coords += 1
            continue
        lat_f, lon_f = float(lat_val), float(lon_val)
        if math.isnan(lat_f) or math.isnan(lon_f) or (lat_f == 0.0 and lon_f == 0.0):
            skipped_no_coords += 1
            continue
        clean_centers.append({
            "id": str(c.get("id", f"mc-{idx}")),
            "name": str(c.get("name", "Memory Center")),
            "type": str(c.get("type", "GUIDE")).upper(),
            "sub_type": c.get("sub_type") or c.get("grant_type") or None,
            "city": str(c.get("city", "")),
            "state": str(c.get("state", "")),
            "fips": str(c.get("fips", "")).zfill(5) if c.get("fips") else "",
            "lat": round(lat_f, 4),
            "lon": round(lon_f, 4),
            "telehealth": bool(c.get("telehealth", False)),
        })
    print(f"[06_export_web_assets] Exported {len(clean_centers)} memory centers (skipped {skipped_no_coords} without coords)")
    centers_path = WEB_DATA_DIR / "memory_centers.json"
    centers_path.write_text(json.dumps(clean_centers, separators=(",", ":")), encoding="utf-8")

    # 3. Export scenario_coefficients.json
    coeff_path = WEB_DATA_DIR / "scenario_coefficients.json"
    coeff_path.write_text(json.dumps(scenario_coeff, indent=2), encoding="utf-8")

    # 4. Export us_counties_2024.topojson
    topo_path = export_topojson()

    # Verify TopoJSON join rate against county_metrics.json
    topo_obj = json.loads(topo_path.read_text(encoding="utf-8"))
    obj_key = "counties" if "counties" in topo_obj.get("objects", {}) else next(iter(topo_obj["objects"].keys()))
    geoms = topo_obj["objects"][obj_key]["geometries"]
    topo_ids = {str(g.get("id") or g.get("properties", {}).get("GEOID", "")).zfill(5) for g in geoms}
    matched = len(topo_ids & set(county_metrics.keys()))
    join_rate = matched / max(len(county_metrics), 1) * 100.0
    print(f"[06_export_web_assets] TopoJSON ({obj_key}) features={len(geoms)}, matched={matched}/{len(county_metrics)} ({join_rate:.2f}%)")

    # 5. Export metadata_manifest.json
    sources_path = PROCESSED_DIR / "etl_sources_manifest.json"
    sources: list[dict[str, Any]] = []
    if sources_path.exists():
        raw_sources = json.loads(sources_path.read_text(encoding="utf-8"))
        if isinstance(raw_sources, list):
            sources = raw_sources
        elif isinstance(raw_sources.get("sources"), list):
            sources = raw_sources["sources"]
        else:
            # Flatten nested demand_geo_sources & supply_sources dicts into contract array
            pretty_names = {
                "census_agesex_2024": ("US Census 2024 County Population Estimates (Age/Sex)", "2024"),
                "census_alldata_2024": ("US Census 2024 County Population Estimates (Race/Ethnicity)", "2024"),
                "cms_geovar_2024": ("CMS Medicare Geographic Variation PUF", "2024"),
                "cdc_places_2025": ("CDC PLACES County Data (BRFSS)", "2025 (2023 BRFSS)"),
                "nchs_2023": ("NCHS Urban-Rural Classification Scheme", "2023"),
                "usda_rucc_2023": ("USDA Rural-Urban Continuum Codes", "2023"),
                "usda_ruca_2020_tracts": ("USDA RUCA Census Tracts (CT FIPS Crosswalk)", "2020"),
                "usda_ruca_2020_zips": ("USDA RUCA ZIP Codes", "2020"),
                "census_zcta_county_2020": ("US Census ZCTA-to-County Crosswalk", "2020"),
                "census_cenpop_2020": ("US Census County Centers of Population", "2020"),
                "census_cb_2024_5m": ("US Census Cartographic Boundary Counties (5m)", "2024"),
                "census_gaz_places_2024": ("US Census Places Gazetteer", "2024"),
                "cms_by_provider_cy2024": ("CMS Medicare Physician & Other Practitioners — By Provider", "CY 2024"),
                "cms_by_service_cy2024": ("CMS Medicare By Provider & Service (99483/96132/J0174/J0175/PET)", "CY 2024"),
                "nppes_behavioral_neuro_2084B0040X": ("NPPES Registry — Behavioral Neurology (2084B0040X)", "Live Dec 2026"),
                "cms_pos_hospitals_q3_2026": ("CMS Provider of Services (QIES Hospitals: MRI/PET/GeriPsych)", "Q3 2026"),
                "cms_guide_participants": ("CMS GUIDE Model Participants", "Oct 2026"),
                "hrsa_hpsa_mh": ("HRSA Mental Health HPSA Designations", "Dec 2026"),
                "hrsa_hpsa_pc": ("HRSA Primary Care HPSA Designations", "Dec 2026"),
            }
            for section in ("supply_sources", "demand_geo_sources"):
                sec_dict = raw_sources.get(section, {})
                if not isinstance(sec_dict, dict):
                    continue
                for key, info in sec_dict.items():
                    if not isinstance(info, dict):
                        continue
                    label, default_vintage = pretty_names.get(key, (key, "2024-2026"))
                    rec_cnt = info.get("rows") or info.get("locations") or info.get("designated_counties") or info.get("bytes")
                    sources.append({
                        "name": label,
                        "vintage": str(info.get("vintage") or default_vintage),
                        "url": str(info.get("url", "")),
                        "record_count": int(rec_cnt) if isinstance(rec_cnt, (int, float)) else 0,
                    })

    exported_files = {
        p.name: file_stats(p)
        for p in [topo_path, metrics_path, centers_path, coeff_path]
    }
    total_gz = sum(v["gzip_bytes"] for v in exported_files.values())

    manifest = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "model_version": "1.0.0-3sfca-kingman-mc1000",
        "county_count": len(county_metrics),
        "topojson_join_rate_pct": round(join_rate, 2),
        "total_gzip_bytes": total_gz,
        "calibration_summary": cal_summary,
        "sources": sources,
        "files": exported_files,
    }
    manifest_path = WEB_DATA_DIR / "metadata_manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")

    print(f"[06_export_web_assets] Export complete! Total gzipped payload: {total_gz / 1024:.1f} KB")
    for fname, st in exported_files.items():
        print(f"  - {fname:<28} {st['bytes']/1024:7.1f} KB raw | {st['gzip_bytes']/1024:6.1f} KB gz")


if __name__ == "__main__":
    main()
