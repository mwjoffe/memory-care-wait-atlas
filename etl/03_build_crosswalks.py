#!/usr/bin/env python3
"""
03_build_crosswalks.py
Standardizes all demand, demographic, rurality, and geographic datasets onto
2024 US Census County FIPS (~3,144 counties, 50 states + DC, including CT's 9
planning regions 09110-09190).

Outputs in etl/processed/:
  - counties_demand_geo.parquet (+ .csv)
  - zip_to_county_2024.parquet
  - ct_legacy_to_2024.json
  - us_counties_2024.topojson (<1 MB, 50 states + DC, id=5-digit FIPS)
"""

import json
import subprocess
import zipfile
from pathlib import Path

import numpy as np
import pandas as pd
import shapefile
import yaml
from shapely.geometry import shape

ROOT = Path(__file__).resolve().parent
CONFIG = yaml.safe_load((ROOT / "config.yaml").read_text())
RAW_DIR = Path(CONFIG["raw_dir"])
PROC_DIR = Path(CONFIG["processed_dir"])
PROC_DIR.mkdir(parents=True, exist_ok=True)
US_STATES = set(CONFIG["us_state_fips"])

STATE_FIPS_TO_ABBR = {
    "01": "AL", "02": "AK", "04": "AZ", "05": "AR", "06": "CA", "08": "CO",
    "09": "CT", "10": "DE", "11": "DC", "12": "FL", "13": "GA", "15": "HI",
    "16": "ID", "17": "IL", "18": "IN", "19": "IA", "20": "KS", "21": "KY",
    "22": "LA", "23": "ME", "24": "MD", "25": "MA", "26": "MI", "27": "MN",
    "28": "MS", "29": "MO", "30": "MT", "31": "NE", "32": "NV", "33": "NH",
    "34": "NJ", "35": "NM", "36": "NY", "37": "NC", "38": "ND", "39": "OH",
    "40": "OK", "41": "OR", "42": "PA", "44": "RI", "45": "SC", "46": "SD",
    "47": "TN", "48": "TX", "49": "UT", "50": "VT", "51": "VA", "53": "WA",
    "54": "WV", "55": "WI", "56": "WY",
}


def build_ct_crosswalk() -> dict[str, dict[str, float]]:
    """Build population-weighted legacy CT CountyFIPS20 -> 2024 CT CountyFIPS23 crosswalk from USDA RUCA tracts."""
    tracts = pd.read_csv(
        RAW_DIR / "2020-ruca-tracts.csv",
        usecols=["CountyFIPS20", "CountyFIPS23", "Population"],
        dtype={"CountyFIPS20": str, "CountyFIPS23": str},
        encoding="latin1",
    )
    tracts["CountyFIPS20"] = tracts["CountyFIPS20"].str.strip().str.zfill(5)
    tracts["CountyFIPS23"] = tracts["CountyFIPS23"].str.strip().str.zfill(5)
    tracts["Population"] = pd.to_numeric(tracts["Population"], errors="coerce").fillna(0.0)

    ct = tracts[tracts["CountyFIPS20"].str.startswith("09")].copy()
    agg = ct.groupby(["CountyFIPS20", "CountyFIPS23"])["Population"].sum().reset_index()
    ct_map: dict[str, dict[str, float]] = {}
    for old_f, grp in agg.groupby("CountyFIPS20"):
        tot = grp["Population"].sum()
        if tot <= 0:
            continue
        ct_map[old_f] = {
            row["CountyFIPS23"]: round(float(row["Population"] / tot), 6)
            for _, row in grp.iterrows()
            if row["Population"] > 0
        }
    out = PROC_DIR / "ct_legacy_to_2024.json"
    out.write_text(json.dumps(ct_map, indent=2))
    print(f"  [ok]     CT legacy->2024 crosswalk: {len(ct_map)} legacy counties -> 9 planning regions")
    return ct_map


def build_zip_to_county_2024(ct_map: dict[str, dict[str, float]]) -> pd.DataFrame:
    """Convert Census 2020 ZCTA->County relationship file to 2024 County FIPS weights."""
    zdf = pd.read_csv(
        RAW_DIR / "tab20_zcta520_county20_natl.txt",
        sep="|",
        usecols=["GEOID_ZCTA5_20", "GEOID_COUNTY_20", "AREALAND_ZCTA5_20", "AREALAND_PART"],
        dtype={"GEOID_ZCTA5_20": str, "GEOID_COUNTY_20": str},
    )
    zdf = zdf[zdf["GEOID_ZCTA5_20"].notna() & (zdf["GEOID_ZCTA5_20"].str.strip() != "")].copy()
    zdf["zip5"] = zdf["GEOID_ZCTA5_20"].str.strip().str.zfill(5).str[:5]
    zdf["fips20"] = zdf["GEOID_COUNTY_20"].str.strip().str.zfill(5)
    zdf["area_part"] = pd.to_numeric(zdf["AREALAND_PART"], errors="coerce").fillna(0.0)
    zdf["area_tot"] = pd.to_numeric(zdf["AREALAND_ZCTA5_20"], errors="coerce").fillna(0.0)

    # Weight by land area share (fallback to equal share if water-only ZCTA)
    zdf["weight"] = np.where(zdf["area_tot"] > 0, zdf["area_part"] / zdf["area_tot"], 1.0)
    # Normalize weights per zip5 so they sum to 1.0
    wsum = zdf.groupby("zip5")["weight"].transform("sum")
    zdf["weight"] = np.where(wsum > 0, zdf["weight"] / wsum, 1.0)

    # Expand legacy CT county FIPS20 -> 2024 CT planning regions
    non_ct = zdf[~zdf["fips20"].isin(ct_map)].rename(columns={"fips20": "fips"})[["zip5", "fips", "weight"]]
    ct_rows = []
    for _, row in zdf[zdf["fips20"].isin(ct_map)].iterrows():
        for new_f, frac in ct_map[row["fips20"]].items():
            ct_rows.append({"zip5": row["zip5"], "fips": new_f, "weight": row["weight"] * frac})
    ct_df = pd.DataFrame(ct_rows)

    out_df = pd.concat([non_ct, ct_df], ignore_index=True)
    out_df = out_df.groupby(["zip5", "fips"], as_index=False)["weight"].sum()
    # Map legacy Valdez-Cordova AK (02261) if any
    out_df["fips"] = out_df["fips"].replace({"02261": "02063"})
    out_df = out_df.groupby(["zip5", "fips"], as_index=False)["weight"].sum()

    out_path = PROC_DIR / "zip_to_county_2024.parquet"
    out_df.to_parquet(out_path, index=False)
    print(f"  [ok]     zip_to_county_2024.parquet: {len(out_df):,} rows ({out_df['zip5'].nunique():,} ZCTAs)")
    return out_df


def build_topojson_and_centroids() -> pd.DataFrame:
    """Extract cb_2024_us_county_5m.zip, compute polygon centroids, and export <1MB TopoJSON."""
    cb_zip = RAW_DIR / "cb_2024_us_county_5m.zip"
    shp_dir = RAW_DIR / "cb_2024_us_county_5m"
    if not shp_dir.exists():
        with zipfile.ZipFile(cb_zip) as zf:
            zf.extractall(shp_dir)
    shp_file = next(shp_dir.glob("*.shp"))

    # Read 2024 county shapes to get official 2024 FIPS list & fallback polygon centroids
    sf = shapefile.Reader(str(shp_file))
    fields = [f[0] for f in sf.fields[1:]]
    rows = []
    for sr in sf.iterShapeRecords():
        rec = dict(zip(fields, sr.record))
        geoid = str(rec["GEOID"]).zfill(5)
        st = geoid[:2]
        if st not in US_STATES:
            continue
        geom = shape(sr.shape.__geo_interface__)
        pt = geom.representative_point()
        rows.append({
            "fips": geoid,
            "state_fips": st,
            "state_abbr": str(rec.get("STUSPS") or STATE_FIPS_TO_ABBR.get(st, "")),
            "county_name": str(rec.get("NAMELSAD") or rec.get("NAME") or ""),
            "poly_lat": float(pt.y),
            "poly_lon": float(pt.x),
        })
    geo_df = pd.DataFrame(rows).drop_duplicates(subset=["fips"]).sort_values("fips").reset_index(drop=True)

    # Generate simplified <1MB TopoJSON via npx mapshaper (filtered to 50 states + DC)
    topo_path = PROC_DIR / "us_counties_2024.topojson"
    state_list_js = ",".join(f"'{s}'" for s in sorted(US_STATES))
    filter_expr = f"[{state_list_js}].includes(STATEFP)"
    cmd = [
        "npx", "--yes", "mapshaper",
        str(shp_file),
        "-filter", filter_expr,
        "-filter-fields", "GEOID,NAME,NAMELSAD,STUSPS",
        "-simplify", "12%", "keep-shapes",
        "-rename-layers", "counties",
        "-o", f"format=topojson", "id-field=GEOID", "quantization=1e4", str(topo_path),
    ]
    print("  [geo]    Running mapshaper -> us_counties_2024.topojson...")
    subprocess.run(cmd, check=True)
    size_kb = topo_path.stat().st_size / 1024
    print(f"  [ok]     us_counties_2024.topojson ({size_kb:.1f} KB)")
    return geo_df


def load_census_demographics() -> pd.DataFrame:
    """Load Census 2024 County Estimates (YEAR=6) for age brackets & 65+ race/ethnicity -> CHAP ADRD prevalence & phi_i."""
    agesex = pd.read_csv(RAW_DIR / "cc-est2024-agesex-all.csv", encoding="latin1")
    agesex = agesex[agesex["YEAR"] == 6].copy()
    agesex["fips"] = (
        agesex["STATE"].astype(str).str.zfill(2) + agesex["COUNTY"].astype(str).str.zfill(3)
    )
    agesex = agesex[agesex["fips"].str[:2].isin(US_STATES)].copy()
    agesex["pop_total"] = pd.to_numeric(agesex["POPESTIMATE"], errors="coerce").fillna(0).astype(int)
    agesex["pop_65_74"] = (
        pd.to_numeric(agesex["AGE6569_TOT"], errors="coerce").fillna(0)
        + pd.to_numeric(agesex["AGE7074_TOT"], errors="coerce").fillna(0)
    ).astype(int)
    agesex["pop_75_84"] = (
        pd.to_numeric(agesex["AGE7579_TOT"], errors="coerce").fillna(0)
        + pd.to_numeric(agesex["AGE8084_TOT"], errors="coerce").fillna(0)
    ).astype(int)
    agesex["pop_85_plus"] = pd.to_numeric(agesex["AGE85PLUS_TOT"], errors="coerce").fillna(0).astype(int)
    agesex["pop_65_plus"] = agesex["pop_65_74"] + agesex["pop_75_84"] + agesex["pop_85_plus"]

    # Race/Ethnicity among 65+ (AGEGRP 14..18) for YEAR=6 from cc-est2024-alldata.csv
    use_cols = [
        "STATE", "COUNTY", "YEAR", "AGEGRP", "TOT_POP",
        "NHWA_MALE", "NHWA_FEMALE", "NHBA_MALE", "NHBA_FEMALE",
        "H_MALE", "H_FEMALE", "NHAA_MALE", "NHAA_FEMALE",
    ]
    alldata = pd.read_csv(RAW_DIR / "cc-est2024-alldata.csv", usecols=use_cols, encoding="latin1")
    alldata = alldata[(alldata["YEAR"] == 6) & (alldata["AGEGRP"].isin([14, 15, 16, 17, 18]))].copy()
    alldata["fips"] = (
        alldata["STATE"].astype(str).str.zfill(2) + alldata["COUNTY"].astype(str).str.zfill(3)
    )
    alldata = alldata[alldata["fips"].str[:2].isin(US_STATES)].copy()
    alldata["nh_white"] = alldata["NHWA_MALE"] + alldata["NHWA_FEMALE"]
    alldata["nh_black"] = alldata["NHBA_MALE"] + alldata["NHBA_FEMALE"]
    alldata["hispanic"] = alldata["H_MALE"] + alldata["H_FEMALE"]
    alldata["nh_asian"] = alldata["NHAA_MALE"] + alldata["NHAA_FEMALE"]

    # Aggregate 65+ race counts by county
    race65 = alldata.groupby("fips", as_index=False)[["TOT_POP", "nh_white", "nh_black", "hispanic", "nh_asian"]].sum()
    denom = race65["TOT_POP"].replace(0, np.nan)
    race65["pct_nh_white_65"] = (race65["nh_white"] / denom).fillna(0.0).clip(0, 1).round(4)
    race65["pct_nh_black_65"] = (race65["nh_black"] / denom).fillna(0.0).clip(0, 1).round(4)
    race65["pct_hispanic_65"] = (race65["hispanic"] / denom).fillna(0.0).clip(0, 1).round(4)
    race65["pct_nh_asian_65"] = (race65["nh_asian"] / denom).fillna(0.0).clip(0, 1).round(4)

    # CHAP / Dhana et al. (2023) calibrated ADRD prevalence:
    # Age-specific base prevalence (NH White reference): 65-74: 4.5%, 75-84: 12.8%, 85+: 31.8%
    # Relative risk scalars from CHAP / Rajan & Dhana: NH White=1.00, NH Black=1.85, Hispanic=1.40, NH Asian=0.85, Other=1.05
    age_prev_map = {14: 0.036, 15: 0.056, 16: 0.105, 17: 0.160, 18: 0.318}
    alldata["base_rate"] = alldata["AGEGRP"].map(age_prev_map)
    alldata["other_pop"] = (
        alldata["TOT_POP"] - alldata["nh_white"] - alldata["nh_black"] - alldata["hispanic"] - alldata["nh_asian"]
    ).clip(lower=0)
    alldata["age_only_cases"] = alldata["TOT_POP"] * alldata["base_rate"]
    alldata["chap_cases"] = alldata["base_rate"] * (
        1.00 * alldata["nh_white"]
        + 1.85 * alldata["nh_black"]
        + 1.40 * alldata["hispanic"]
        + 0.85 * alldata["nh_asian"]
        + 1.05 * alldata["other_pop"]
    )
    chap_agg = alldata.groupby("fips", as_index=False)[["TOT_POP", "age_only_cases", "chap_cases"]].sum()
    chap_agg["adrd_prev_est"] = chap_agg["chap_cases"].round().astype(int)
    chap_agg["adrd_prev_rate_65"] = (chap_agg["chap_cases"] / chap_agg["TOT_POP"].replace(0, np.nan)).fillna(0.105).round(4)
    chap_agg["phi_i"] = (chap_agg["chap_cases"] / chap_agg["age_only_cases"].replace(0, np.nan)).fillna(1.0).round(4)

    demo = agesex[["fips", "STNAME", "CTYNAME", "pop_total", "pop_65_74", "pop_75_84", "pop_85_plus", "pop_65_plus"]].merge(
        race65[["fips", "pct_nh_white_65", "pct_nh_black_65", "pct_hispanic_65", "pct_nh_asian_65"]],
        on="fips",
        how="left",
    ).merge(
        chap_agg[["fips", "adrd_prev_est", "adrd_prev_rate_65", "phi_i"]],
        on="fips",
        how="left",
    )
    print(
        f"  [ok]     Census 2024 demographics: {len(demo):,} counties | "
        f"65+ pop: {demo['pop_65_plus'].sum():,} | Est ADRD prev: {demo['adrd_prev_est'].sum():,} "
        f"({demo['adrd_prev_est'].sum() / demo['pop_65_plus'].sum() * 100:.2f}%)"
    )
    return demo


def main():
    print("=== 03_build_crosswalks.py: Standardizing Demand, Demographics & Geo to 2024 FIPS ===")
    ct_map = build_ct_crosswalk()
    build_zip_to_county_2024(ct_map)
    geo_df = build_topojson_and_centroids()
    demo_df = load_census_demographics()

    # 1. Population-weighted centroids (CenPop2020_Mean_CO.txt + 2024 polygon centroids for CT 9 planning regions / AK)
    cenpop = pd.read_csv(RAW_DIR / "CenPop2020_Mean_CO.txt", dtype={"STATEFP": str, "COUNTYFP": str})
    cenpop["fips"] = cenpop["STATEFP"].str.zfill(2) + cenpop["COUNTYFP"].str.zfill(3)
    cenpop["cen_lat"] = pd.to_numeric(cenpop["LATITUDE"], errors="coerce")
    cenpop["cen_lon"] = pd.to_numeric(cenpop["LONGITUDE"], errors="coerce")

    df = geo_df.merge(cenpop[["fips", "cen_lat", "cen_lon"]], on="fips", how="left")
    df["lat"] = df["cen_lat"].fillna(df["poly_lat"]).round(5)
    df["lon"] = df["cen_lon"].fillna(df["poly_lon"]).round(5)
    df = df.drop(columns=["cen_lat", "cen_lon", "poly_lat", "poly_lon"])

    # Merge Census 2024 demographics
    df = df.merge(demo_df, on="fips", how="left")
    df["full_name"] = df["county_name"] + ", " + df["state_abbr"]

    # 2. NCHS 2023 Urban-Rural Classification (1..6)
    nchs = pd.read_csv(RAW_DIR / "NCHSUR2023_3156.csv", encoding="latin1")
    nchs["fips"] = (
        nchs["STFIPS"].astype(int).astype(str).str.zfill(2)
        + nchs["CTYFIPS"].astype(int).astype(str).str.zfill(3)
    )
    nchs["nchs_code"] = pd.to_numeric(nchs["CODE2023"], errors="coerce")
    nchs["cbsa_title"] = nchs["CBSATITLE"].fillna("").astype(str).str.strip()
    df = df.merge(nchs[["fips", "nchs_code", "cbsa_title"]].drop_duplicates("fips"), on="fips", how="left")

    # 3. USDA RUCC 2023 (1..9)
    rucc = pd.read_csv(RAW_DIR / "2023-rural-urban-continuum-codes.csv", encoding="latin1")
    rucc = rucc[rucc["Attribute"] == "RUCC_2023"].copy()
    rucc["fips"] = rucc["FIPS"].astype(str).str.strip().str.zfill(5)
    rucc["rucc_code"] = pd.to_numeric(rucc["Value"], errors="coerce")
    df = df.merge(rucc[["fips", "rucc_code"]].drop_duplicates("fips"), on="fips", how="left")

    # Fill any rare missing NCHS/RUCC codes cleanly
    df["nchs_code"] = df["nchs_code"].fillna(6).astype(int)
    df["rucc_code"] = df["rucc_code"].fillna(9).astype(int)
    df["cbsa_title"] = df["cbsa_title"].fillna("")

    # 4. CMS Medicare Geographic Variation PUF 2024 (MA_PRTCPTN_RATE, BENES_TOTAL_CNT, BENE_DUAL_PCT)
    gv_raw = json.loads((RAW_DIR / "cms_geovar_2024.json").read_text())
    gv = pd.DataFrame(gv_raw)
    gv["fips_raw"] = gv["BENE_GEO_CD"].astype(str).str.strip().str.zfill(5)
    for col in ["BENES_TOTAL_CNT", "BENES_OM_CNT", "BENES_MA_CNT", "MA_PRTCPTN_RATE", "BENE_DUAL_PCT", "BENE_AVG_AGE"]:
        if col in gv.columns:
            gv[col] = pd.to_numeric(gv[col], errors="coerce")
        else:
            gv[col] = np.nan

    # Check if CMS GeoVar uses legacy CT FIPS (09001..09015) and crosswalk if needed
    gv_has_legacy_ct = gv["fips_raw"].isin(ct_map).any() and not gv["fips_raw"].str.startswith("091").any()
    if gv_has_legacy_ct:
        print("  [info]   Crosswalking legacy CT FIPS in CMS GeoVar 2024 -> 9 CT planning regions")
        non_ct = gv[~gv["fips_raw"].isin(ct_map)].rename(columns={"fips_raw": "fips"})
        ct_rows = []
        for _, row in gv[gv["fips_raw"].isin(ct_map)].iterrows():
            for new_f, frac in ct_map[row["fips_raw"]].items():
                ct_rows.append({
                    "fips": new_f,
                    "BENES_TOTAL_CNT": (row["BENES_TOTAL_CNT"] or 0) * frac,
                    "BENES_OM_CNT": (row["BENES_OM_CNT"] or 0) * frac,
                    "BENES_MA_CNT": (row["BENES_MA_CNT"] or 0) * frac,
                    "w_ma": (row["MA_PRTCPTN_RATE"] if pd.notna(row["MA_PRTCPTN_RATE"]) else np.nan) * frac,
                    "w_dual": (row["BENE_DUAL_PCT"] if pd.notna(row["BENE_DUAL_PCT"]) else np.nan) * frac,
                    "w_age": (row["BENE_AVG_AGE"] if pd.notna(row["BENE_AVG_AGE"]) else np.nan) * frac,
                    "frac": frac,
                })
        ct_gv = pd.DataFrame(ct_rows).groupby("fips", as_index=False).sum()
        ct_gv["MA_PRTCPTN_RATE"] = ct_gv["w_ma"] / ct_gv["frac"].replace(0, np.nan)
        ct_gv["BENE_DUAL_PCT"] = ct_gv["w_dual"] / ct_gv["frac"].replace(0, np.nan)
        ct_gv["BENE_AVG_AGE"] = ct_gv["w_age"] / ct_gv["frac"].replace(0, np.nan)
        gv_clean = pd.concat(
            [
                non_ct[["fips", "BENES_TOTAL_CNT", "BENES_OM_CNT", "BENES_MA_CNT", "MA_PRTCPTN_RATE", "BENE_DUAL_PCT", "BENE_AVG_AGE"]],
                ct_gv[["fips", "BENES_TOTAL_CNT", "BENES_OM_CNT", "BENES_MA_CNT", "MA_PRTCPTN_RATE", "BENE_DUAL_PCT", "BENE_AVG_AGE"]],
            ],
            ignore_index=True,
        )
    else:
        gv_clean = gv.rename(columns={"fips_raw": "fips"})[
            ["fips", "BENES_TOTAL_CNT", "BENES_OM_CNT", "BENES_MA_CNT", "MA_PRTCPTN_RATE", "BENE_DUAL_PCT", "BENE_AVG_AGE"]
        ]

    gv_clean = gv_clean.drop_duplicates("fips").rename(
        columns={
            "BENES_TOTAL_CNT": "benes_total",
            "BENES_OM_CNT": "benes_om",
            "BENES_MA_CNT": "benes_ma",
            "MA_PRTCPTN_RATE": "ma_pct_raw",
            "BENE_DUAL_PCT": "bene_dual_pct_raw",
            "BENE_AVG_AGE": "bene_avg_age",
        }
    )
    # Normalize MA_PRTCPTN_RATE and BENE_DUAL_PCT to 0..1 float (CMS stores percentages like 52.3 or 0.523)
    if gv_clean["ma_pct_raw"].dropna().median() > 1.0:
        gv_clean["ma_pct"] = (gv_clean["ma_pct_raw"] / 100.0).clip(0, 1)
    else:
        gv_clean["ma_pct"] = gv_clean["ma_pct_raw"].clip(0, 1)
    if gv_clean["bene_dual_pct_raw"].dropna().median() > 1.0:
        gv_clean["bene_dual_pct"] = (gv_clean["bene_dual_pct_raw"] / 100.0).clip(0, 1)
    else:
        gv_clean["bene_dual_pct"] = gv_clean["bene_dual_pct_raw"].clip(0, 1)

    df = df.merge(
        gv_clean[["fips", "benes_total", "benes_om", "benes_ma", "ma_pct", "bene_dual_pct", "bene_avg_age"]],
        on="fips",
        how="left",
    )
    # Impute missing MA% with state median, then national median
    df["ma_pct"] = df["ma_pct"].fillna(df.groupby("state_abbr")["ma_pct"].transform("median")).fillna(df["ma_pct"].median()).round(4)
    df["bene_dual_pct"] = df["bene_dual_pct"].fillna(df.groupby("state_abbr")["bene_dual_pct"].transform("median")).fillna(df["bene_dual_pct"].median()).round(4)
    df["bene_avg_age"] = df["bene_avg_age"].fillna(72.0).round(1)
    df["benes_total"] = df["benes_total"].fillna(df["pop_65_plus"]).round().astype(int)
    df["benes_om"] = df["benes_om"].fillna(df["benes_total"] * (1 - df["ma_pct"])).round().astype(int)
    df["benes_ma"] = df["benes_ma"].fillna(df["benes_total"] * df["ma_pct"]).round().astype(int)

    # 5. CDC PLACES 2025 (COGNITION, INDEPLIVE, LONELINESS, LACKTRPT)
    pl_raw = json.loads((RAW_DIR / "cdc_places_2025.json").read_text())
    pl = pd.DataFrame(pl_raw)
    pl["fips"] = pl["locationid"].astype(str).str.strip().str.zfill(5)
    pl["val"] = pd.to_numeric(pl["data_value"], errors="coerce")
    pl_piv = pl.pivot_table(index="fips", columns="measureid", values="val", aggfunc="mean").reset_index()
    pl_piv = pl_piv.rename(
        columns={
            "COGNITION": "places_cognition",
            "INDEPLIVE": "places_indeplive",
            "LONELINESS": "places_loneliness",
            "LACKTRPT": "places_lacktrpt",
        }
    )
    df = df.merge(pl_piv, on="fips", how="left")
    for col in ["places_cognition", "places_indeplive", "places_loneliness", "places_lacktrpt"]:
        if col not in df.columns:
            df[col] = np.nan
        df[col] = df[col].round(2)

    # Verify zero NaNs in core demographic/geo columns
    core_cols = ["fips", "state_abbr", "county_name", "lat", "lon", "pop_total", "pop_65_74", "pop_75_84", "pop_85_plus", "pop_65_plus", "adrd_prev_est", "phi_i", "nchs_code", "rucc_code", "ma_pct"]
    nulls = df[core_cols].isna().sum()
    if nulls.any():
        print("  [warn]   Nulls in core columns:", nulls[nulls > 0].to_dict())
        df["pop_total"] = df["pop_total"].fillna(0).astype(int)
        for c in ["pop_65_74", "pop_75_84", "pop_85_plus", "pop_65_plus", "adrd_prev_est"]:
            df[c] = df[c].fillna(0).astype(int)
        df["phi_i"] = df["phi_i"].fillna(1.0)

    out_pq = PROC_DIR / "counties_demand_geo.parquet"
    out_csv = PROC_DIR / "counties_demand_geo.csv"
    df.to_parquet(out_pq, index=False)
    df.to_csv(out_csv, index=False)
    ct_regions = df[df["state_abbr"] == "CT"]["fips"].tolist()
    print(f"  [ok]     Saved {out_pq} ({len(df):,} counties, CT regions={ct_regions})")


if __name__ == "__main__":
    main()
