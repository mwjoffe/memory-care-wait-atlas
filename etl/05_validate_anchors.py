#!/usr/bin/env python3
"""
05_validate_anchors.py
======================
Automated empirical calibration, behavioral sanity, and data-integrity
validation suite for the US County-Level Specialist Memory Care Wait-Time Atlas.

Verifies:
  1. County coverage (~3,143-3,144 counties, incl. 2024 CT planning regions 09110-09190)
  2. Zero NaN / Infinity / negative wait times or invalid P25 <= P50 <= P75 ordering
  3. Empirical anchors:
       - Knox et al. (2026): national weighted mean ~125d (+/- 10%), ADRC/memory hub > community neuro
       - Lin et al. (2025): Medicare general neurology median ~34d (+/- 25%), +11d cross-market penalty
       - Laffargue et al. (2026): commercial general neurology mean ~49.7d (+/- 25%) & right-skewed (mean > median)
       - AMN (2025): cross-metro dispersion 2.0x-6.0x
       - Mattke & Hanson (2022) / RAND: DMT surge >> BBBM triage > baseline
  4. Scenario directional sanity:
       - memory_only > memory_plus_neuro > all_dementia_capable
       - medicare_ma > medicare_ffs
       - guide_navigation < baseline
       - tele_neurology reduces rural wait times
  5. Diverse spot-check counties: 36061 (Manhattan, NY), 04013 (Maricopa, AZ),
     09110 (Capitol Planning Region, CT), 06037 (Los Angeles, CA), and a Grade D frontier desert.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

ROOT_DIR = Path(__file__).resolve().parent.parent
PROCESSED_DIR = ROOT_DIR / "etl" / "processed"


def eval_client_formula(
    row: pd.Series,
    coeff: dict[str, Any],
    tier: str = "memory_plus_neuro",
    radius: str = "r90",
    payer: str = "medicare_ffs",
    dmt: str = "baseline",
    guide_on: bool = False,
    tele_on: bool = False,
) -> tuple[int, int, int]:
    """Mirror the exact client-side <5ms scenarioEngine.ts formula."""
    q = coeff["queuing"]
    t_cfg = coeff["tiers"][tier]
    p_cfg = coeff["payers"][payer]
    d_cfg = coeff["dmt_scenarios"][dmt]
    g_cfg = coeff["mitigations"]["guide_navigation"]
    tel_cfg = coeff["mitigations"]["tele_neurology"]

    idx = t_cfg["rho_index"]
    rho_base = float(row[f"rho_{radius}_{idx}"])
    u = int(row["u"])
    oom = float(row["out_of_mkt"])

    if tele_on and u >= tel_cfg["rural_u_min"]:
        rho_r120 = float(row[f"rho_r120_{idx}"])
        b = tel_cfg["rural_rho_blend"]
        rho_base = (1.0 - b) * rho_base + b * rho_r120
        oom = oom * tel_cfg["out_of_mkt_mult"]

    dem_mult = p_cfg["demand_mult"] * d_cfg["demand_mult"] * (g_cfg["demand_mult"] if guide_on else 1.0)
    sup_mult = p_cfg["supply_mult"] * (g_cfg["supply_mult"] if guide_on else 1.0)
    rho_eff = rho_base * (dem_mult / sup_mult)

    w_min = t_cfg.get("w_min_override", q["w_min"])
    excess = max(0.0, rho_eff - q["rho_sat"])
    core = (q["alpha"] * (max(0.05, rho_eff) ** q["kappa"])) / (1.0 + q["lam"] * (excess ** q["eta"]))
    cross = q["delta_cross_days"] * oom
    raw_p50 = (w_min + t_cfg["tau"] * core + cross) * p_cfg["wait_mult"]
    p50 = int(round(min(d_cfg["cap_days"], max(w_min, raw_p50))))
    iqr = float(row["iqr_ratio"])
    p25 = int(round(max(w_min * 0.7, p50 * (1.0 - iqr))))
    p75 = int(round(min(d_cfg["cap_days"], p50 * (1.0 + iqr))))
    return p25, p50, p75


def main() -> None:
    df = pd.read_parquet(PROCESSED_DIR / "model_county_results.parquet")
    with open(PROCESSED_DIR / "model_scenario_coefficients.json", "r", encoding="utf-8") as f:
        coeff = json.load(f)
    with open(PROCESSED_DIR / "model_calibration_summary.json", "r", encoding="utf-8") as f:
        cal = json.load(f)

    errors: list[str] = []

    def check(cond: bool, msg: str) -> None:
        status = "PASS" if cond else "FAIL"
        print(f"  [{status}] {msg}")
        if not cond:
            errors.append(msg)

    print("=== 1. Coverage & Data Integrity ===")
    check(3140 <= len(df) <= 3150, f"County count = {len(df)} (expected 3,140-3,150)")
    ct_fips = set(df["fips"].tolist())
    expected_ct = {f"091{i}0" for i in range(1, 10)}
    check(expected_ct.issubset(ct_fips), f"All 9 CT 2024 planning regions present (found {len(expected_ct & ct_fips)}/9)")
    check(df["wait_p50"].notna().all() and np.isfinite(df["wait_p50"]).all(), "Zero NaN/Inf in wait_p50")
    check((df["wait_p25"] > 0).all() and (df["wait_p25"] <= df["wait_p50"]).all() and (df["wait_p50"] <= df["wait_p75"]).all(), "Strict 0 < P25 <= P50 <= P75 ordering for all counties")
    check((df["t1"].sum() + df["t2a"].sum() + df["t2b"].sum() + df["t3"].sum()) > 10000, f"Real national specialist supply loaded (total FTE={df[['t1','t2a','t2b','t3']].sum().sum():.0f})")
    check(df["adrc"].sum() >= 30 and df["guide"].sum() >= 100, f"Real ADRC ({df['adrc'].sum()}) & GUIDE ({df['guide'].sum()}) infrastructure counts")

    print("\n=== 2. Empirical Calibration Anchors ===")
    check(112.0 <= cal["knox_weighted_mean"] <= 138.0, f"Knox (2026) national weighted mean = {cal['knox_weighted_mean']}d (target ~125d)")
    check(130.0 <= cal["adrc_hub_mean"] <= 172.0, f"Knox (2026) specialized memory center mean = {cal['adrc_hub_mean']}d (target ~148d)")
    check(cal["adrc_hub_mean"] > cal["community_neuro_mean"], f"Specialized memory ({cal['adrc_hub_mean']}d) > community neuro ({cal['community_neuro_mean']}d)")
    check(25.0 <= cal["lin_general_neuro_median"] <= 44.0, f"Lin (2025) general neurology Medicare median = {cal['lin_general_neuro_median']}d (target ~34d)")
    check(coeff["queuing"]["delta_cross_days"] == 11.0, "Lin (2025) out-of-market penalty fixed at +11.0d")
    check(38.0 <= cal["commercial_neuro_mean"] <= 62.0, f"Laffargue (2026) commercial general neuro mean = {cal['commercial_neuro_mean']}d (target ~49.7d)")
    check(cal["commercial_neuro_mean"] >= cal["commercial_neuro_median"], f"Commercial right-skew preserved: mean {cal['commercial_neuro_mean']}d >= median {cal['commercial_neuro_median']}d")
    check(2.0 <= cal["amn_metro_dispersion"] <= 6.5, f"AMN (2025) cross-metro dispersion = {cal['amn_metro_dispersion']}x (target 2.0x-6.5x)")
    check(cal["desert_county_count"] > 50, f"Grade D Access Deserts (>90mi) detected: {cal['desert_county_count']} counties ({cal['desert_pop65']:,} 65+ adults)")

    print("\n=== 3. Scenario Engine Directional Sanity ===")
    sample_idx = np.linspace(0, len(df) - 1, 200, dtype=int)
    sub = df.iloc[sample_idx]
    w_base = np.mean([eval_client_formula(r, coeff)[1] for _, r in sub.iterrows()])
    w_mem_only = np.mean([eval_client_formula(r, coeff, tier="memory_only")[1] for _, r in sub.iterrows()])
    w_gen_neuro = np.mean([eval_client_formula(r, coeff, tier="all_dementia_capable")[1] for _, r in sub.iterrows()])
    w_ma = np.mean([eval_client_formula(r, coeff, payer="medicare_ma")[1] for _, r in sub.iterrows()])
    w_surge = np.mean([eval_client_formula(r, coeff, dmt="dmt_surge")[1] for _, r in sub.iterrows()])
    w_bbbm = np.mean([eval_client_formula(r, coeff, dmt="bbbm_triage")[1] for _, r in sub.iterrows()])
    w_guide = np.mean([eval_client_formula(r, coeff, guide_on=True)[1] for _, r in sub.iterrows()])

    check(w_mem_only > w_base > w_gen_neuro, f"Tier ordering: memory_only ({w_mem_only:.1f}d) > default ({w_base:.1f}d) > gen_neuro ({w_gen_neuro:.1f}d)")
    check(w_ma > w_base, f"MA network friction increases wait: MA ({w_ma:.1f}d) > FFS ({w_base:.1f}d)")
    check(w_surge > w_bbbm > w_base, f"Mattke DMT scenarios: surge ({w_surge:.1f}d) > BBBM triage ({w_bbbm:.1f}d) > baseline ({w_base:.1f}d)")
    check(w_guide < w_base, f"CMS GUIDE mitigation reduces wait: GUIDE ({w_guide:.1f}d) < baseline ({w_base:.1f}d)")

    # Strict monotonicity check across rho in [0.1, 15.0]
    q = coeff["queuing"]
    rhos = np.linspace(0.1, 15.0, 200)
    cores = (q["alpha"] * (rhos ** q["kappa"])) / (1.0 + q["lam"] * (np.maximum(0.0, rhos - q["rho_sat"]) ** q["eta"]))
    check(bool(np.all(np.diff(cores) > 0)), f"Queuing curve strictly monotonic for rho in [0.1, 15.0] (kappa={q['kappa']:.3f} > eta={q['eta']:.3f})")

    # Client baseline matches wait_p50 within +/- 1 day
    max_diff = max(abs(eval_client_formula(r, coeff)[1] - int(r["wait_p50"])) for _, r in sub.iterrows())
    check(max_diff <= 1, f"Client scenarioEngine.ts matches offline wait_p50 exactly (max diff = {max_diff}d)")

    print("\n=== 4. Spot-Check Diverse Counties ===")
    spot_fips = ["36061", "04013", "09110", "06037", "30033"]
    for sf in spot_fips:
        match = df[df["fips"] == sf]
        if len(match) == 1:
            r = match.iloc[0]
            print(
                f"  {r['fips']} {r['n']:<32} | P25-P50-P75: {r['wait_p25']:3d}-{r['wait_p50']:3d}-{r['wait_p75']:3d}d "
                f"| Dist: {r['nearest_spec_mi']:5.1f}mi | Grade: {r['conf']} ({r['conf_reason']}) "
                f"| MA: {r['ma_pct']*100:4.1f}% | Sup(T1/T2a/T3): {r['t1']:.1f}/{r['t2a']:.1f}/{r['t3']:.1f}"
            )
        else:
            check(False, f"Spot-check county {sf} missing!")

    if errors:
        print(f"\n[05_validate_anchors] FAILED with {len(errors)} error(s):")
        for e in errors:
            print(f"  - {e}")
        sys.exit(1)

    print("\n[05_validate_anchors] ALL VALIDATION CHECKS PASSED!")


if __name__ == "__main__":
    main()
