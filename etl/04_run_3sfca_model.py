#!/usr/bin/env python3
"""
04_run_3sfca_model.py
=====================
3-Layer Huff-Modified 3SFCA + Calibrated Bounded Kingman Queuing Model +
1,000-Draw Vectorized Monte Carlo Uncertainty Engine for the
US County-Level Specialist Memory Care Wait-Time Atlas.

Inputs (from etl/processed/):
  - counties_demand_geo.parquet (or .csv)
  - county_supply.parquet (or .csv)
  - memory_centers.json

Outputs (to etl/processed/):
  - model_county_results.parquet
  - model_scenario_coefficients.json
  - model_calibration_summary.json
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from scipy.optimize import least_squares

# ---------------------------------------------------------------------------
# Paths
# ---------------------------------------------------------------------------
ROOT_DIR = Path(__file__).resolve().parent.parent
PROCESSED_DIR = ROOT_DIR / "etl" / "processed"

# ---------------------------------------------------------------------------
# Constants & Epidemiological Priors (verified in 04_modeling_and_blueprint.md)
# ---------------------------------------------------------------------------
EARTH_RADIUS_MI = 3958.7613
BOSCOE_CIRCUITY = 1.417  # Boscoe et al. (2012) road-circuity factor

# CHAP age-specific annual ADRD incidence per 1,000
CHAP_INC_65_74 = 0.004
CHAP_INC_75_84 = 0.032
CHAP_INC_85_PLUS = 0.076

# MCI / non-AD cognitive referral expansion factor
GAMMA_MCI_BASE = 0.65

# Annual new-patient cognitive evaluation slots per active provider (after accounting for follow-up panel load)
SLOTS_T1 = 220.0   # Behavioral Neurology / ADRC-affiliated (heavy academic/research/follow-up load)
SLOTS_T2A = 58.0   # Dementia-Active General Neurology (new cognitive eval share of outpatient panel)
SLOTS_T2B = 22.0   # Moderate / MA-suppressed General Neurology
SLOTS_T3 = 36.0    # Geriatric Medicine + Geriatric Psychiatry (longitudinal primary/geriatric care)

# Travel radii (miles, road-circuity adjusted)
RADII_MI = (30, 60, 90, 120)

# NCHS 2023 urban-rural PCP-to-specialist referral propensity (0.24 - 0.40)
REFERRAL_RATE_BY_NCHS = {
    1: 0.38,  # Large Central Metro
    2: 0.35,  # Large Fringe Metro
    3: 0.32,  # Medium Metro
    4: 0.29,  # Small Metro
    5: 0.26,  # Micropolitan
    6: 0.24,  # Noncore Rural
}

# NCHS urban-rural average road speeds (mph) for drive-time estimation
ROAD_SPEED_BY_NCHS = {
    1: 32.0,
    2: 45.0,
    3: 45.0,
    4: 50.0,
    5: 55.0,
    6: 55.0,
}

# Intra-county default drive time (minutes) when local specialist exists
INTRA_COUNTY_DRIVE_MIN = {
    1: 14,
    2: 16,
    3: 16,
    4: 18,
    5: 20,
    6: 22,
}

# Empirical calibration targets
ANCHOR_KNOX_OVERALL = 125.0       # Knox et al. (2026) 17.9 wks
ANCHOR_KNOX_MEMORY_CTR = 148.0    # Knox et al. (2026) 21.1 wks
ANCHOR_KNOX_COMMUNITY = 109.0     # Knox et al. (2026) 15.6 wks
ANCHOR_LIN_MEDICARE_MED = 34.0    # Lin et al. (2025) 34d median
ANCHOR_LIN_CROSS_PENALTY = 11.0   # Lin et al. (2025) +11d out-of-HRR
ANCHOR_LAFFARGUE_COMM_MEAN = 49.7 # Laffargue et al. (2026) commercial mean


def load_table(stem: str) -> pd.DataFrame:
    """Load parquet or csv table from etl/processed/."""
    pq_path = PROCESSED_DIR / f"{stem}.parquet"
    csv_path = PROCESSED_DIR / f"{stem}.csv"
    if pq_path.exists():
        return pd.read_parquet(pq_path)
    if csv_path.exists():
        return pd.read_csv(csv_path, dtype={"fips": str, "FIPS": str, "GEOID": str})
    raise FileNotFoundError(f"Neither {pq_path} nor {csv_path} found.")


def pick_col(df: pd.DataFrame, candidates: list[str], default: Any = 0.0) -> pd.Series:
    """Return first matching column from candidates (case-insensitive) or a default Series."""
    lower_map = {c.lower(): c for c in df.columns}
    for cand in candidates:
        if cand in df.columns:
            return df[cand]
        if cand.lower() in lower_map:
            return df[lower_map[cand.lower()]]
    return pd.Series(default, index=df.index)


def normalize_fips(series: pd.Series) -> pd.Series:
    """Standardize 5-digit zero-padded FIPS strings."""
    return (
        series.astype(str)
        .str.replace(r"\.0$", "", regex=True)
        .str.strip()
        .str.zfill(5)
    )


def compute_haversine_road_matrix(lat_deg: np.ndarray, lon_deg: np.ndarray) -> np.ndarray:
    """
    Compute pairwise Boscoe-adjusted road miles matrix (N x N, float32).
    Diagonal is 0.0.
    """
    lat = np.radians(lat_deg.astype(np.float64))
    lon = np.radians(lon_deg.astype(np.float64))

    dlat = lat[:, None] - lat[None, :]
    dlon = lon[:, None] - lon[None, :]

    sin_dlat = np.sin(dlat * 0.5)
    sin_dlon = np.sin(dlon * 0.5)
    cos_lat = np.cos(lat)

    a = sin_dlat * sin_dlat + (cos_lat[:, None] * cos_lat[None, :]) * (sin_dlon * sin_dlon)
    a = np.clip(a, 0.0, 1.0)
    gc_mi = 2.0 * EARTH_RADIUS_MI * np.arcsin(np.sqrt(a))
    road_mi = (gc_mi * BOSCOE_CIRCUITY).astype(np.float32)
    np.fill_diagonal(road_mi, 0.0)
    return road_mi


def huff_3sfca_rho(
    dist_mi: np.ndarray,
    demand: np.ndarray,
    supply_slots: np.ndarray,
    is_adrc: np.ndarray,
    d_max: float,
    theta: float = 0.85,
    psi_adrc: float = 0.50,
    adrc_dmax_floor: float = 150.0,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """
    Huff-modified 3SFCA (Wan et al., 2012; Luo, 2014).
    Returns:
      - resident_rho: (N,) Huff-weighted hub utilization ratio for each resident county i
      - out_of_mkt:   (N,) fraction of demand routed outside county i (1 - G_ii)
      - hub_rho:      (N,) destination hub utilization ratio rho_j (0 where supply_slots==0)
    """
    n = len(demand)
    has_sup = supply_slots > 0.0
    sup_idx = np.where(has_sup)[0]

    if len(sup_idx) == 0:
        return np.ones(n, dtype=np.float64), np.ones(n, dtype=np.float64), np.zeros(n, dtype=np.float64)

    # Restrict columns to counties with positive supply (typically ~1,200-1,800 of 3,144)
    d_sub = dist_mi[:, sup_idx].astype(np.float64)
    s_sub = supply_slots[sup_idx].astype(np.float64)
    adrc_sub = is_adrc[sup_idx].astype(np.float64)

    # Effective cutoff & Gaussian impedance beta per destination j
    dmax_j = np.where(adrc_sub > 0.5, max(d_max, adrc_dmax_floor), float(d_max))
    beta_j = np.where(adrc_sub > 0.5, 60.0, max(18.0, 0.40 * float(d_max)))

    # Gaussian distance decay f(d_ij), zero outside dmax_j
    in_catch = d_sub <= dmax_j[None, :]
    ratio_sq = (d_sub / beta_j[None, :]) ** 2
    max_sq = (dmax_j / beta_j) ** 2
    num = np.exp(-0.5 * ratio_sq) - np.exp(-0.5 * max_sq)[None, :]
    den = 1.0 - np.exp(-0.5 * max_sq)[None, :]
    f_w = np.where(in_catch, np.maximum(0.0, num / np.maximum(den, 1e-9)), 0.0)

    # Destination attractiveness A_j = S_j^theta * (1 + psi * I_ADRC)
    attract_j = (s_sub ** theta) * (1.0 + psi_adrc * adrc_sub)
    raw_w = f_w * attract_j[None, :]
    row_sum = raw_w.sum(axis=1)

    # Fallback: counties with zero reachable supply within d_max route 100% to nearest supply county
    zero_rows = row_sum <= 1e-12
    if np.any(zero_rows):
        nearest_col = np.argmin(d_sub[zero_rows], axis=1)
        raw_w[zero_rows, :] = 0.0
        raw_w[np.where(zero_rows)[0], nearest_col] = 1.0
        row_sum[zero_rows] = 1.0

    # Step 1: Huff selection probability matrix G_ij (rows sum to 1.0 -> zero double-counting)
    G = raw_w / row_sum[:, None]

    # Step 2: Hub utilization ratio rho_j = (sum_i G_ij * D_i) / S_j
    routed_demand_j = (G * demand[:, None]).sum(axis=0)
    hub_rho_sub = routed_demand_j / np.maximum(s_sub, 1.0)
    hub_rho_sub = np.clip(hub_rho_sub, 0.08, 6.0)

    # Step 3: Resident county effective utilization ratio = sum_j G_ij * rho_j
    resident_rho = G @ hub_rho_sub

    # Out-of-county fraction = 1 - G_ii
    local_share = np.zeros(n, dtype=np.float64)
    # Map sup_idx back to diagonal
    for col_k, county_i in enumerate(sup_idx):
        local_share[county_i] = G[county_i, col_k]
    out_of_mkt = np.clip(1.0 - local_share, 0.0, 1.0)

    hub_rho_full = np.zeros(n, dtype=np.float64)
    hub_rho_full[sup_idx] = hub_rho_sub

    return resident_rho, out_of_mkt, hub_rho_full


def queuing_wait(
    rho: np.ndarray,
    out_of_mkt: np.ndarray,
    w_min: float,
    tau: float,
    alpha: float,
    kappa: float,
    rho_sat: float,
    lam: float,
    eta: float,
    delta_cross: float = ANCHOR_LIN_CROSS_PENALTY,
    max_days: float = 1500.0,
) -> np.ndarray:
    """Bounded Kingman queuing-saturation curve."""
    rho_safe = np.maximum(0.05, rho)
    excess = np.maximum(0.0, rho_safe - rho_sat)
    core = (alpha * (rho_safe ** kappa)) / (1.0 + lam * (excess ** eta))
    wait = w_min + tau * core + delta_cross * out_of_mkt
    return np.clip(wait, w_min, max_days)


def calibrate_queuing_parameters(
    rho_r90_p0: np.ndarray,
    rho_r90_p1: np.ndarray,
    rho_r90_p2: np.ndarray,
    out_of_mkt: np.ndarray,
    demand: np.ndarray,
    is_adrc_hub: np.ndarray,
    is_comm_neuro: np.ndarray,
    urban_code: np.ndarray,
) -> dict[str, Any]:
    """
    Calibrate bounded Kingman queuing parameters via constrained non-linear least squares
    to simultaneously match:
      - Knox (2026) overall weighted mean (~125d)
      - Knox (2026) specialized memory center mean (~148d)
      - Knox (2026) community neurology mean (~109d)
      - Lin (2025) Medicare general neurology median (~34d) + 11d out-of-market penalty
      - AMN (2025) realistic cross-metro dispersion (~3.0x-4.5x p95/p05 across metros)
    """
    w_dem = demand / np.maximum(demand.sum(), 1.0)
    metro_mask = urban_code <= 2
    adrc_mask = is_adrc_hub
    comm_mask = is_comm_neuro

    # Fixed structural parameters grounded in queuing theory.
    # Setting eta = 1.0 (linear denominator damping) with kappa > 1.0 and modest lam
    # guarantees finite, strictly positive dW/drho everywhere on [0.05, inf).
    w_min_mem = 21.0       # 3-week minimum intake/scheduling floor for dedicated memory care
    w_min_gen = 10.0       # Lower scheduling floor for general neurology claims
    rho_sat = 1.65         # Saturation inflection point (panel closure / reneging onset)
    eta = 1.0              # Linear saturation damping (strictly monotonic for all rho)

    # Optimize [alpha, kappa, lam, tau_mem_only, tau_gen_neuro]
    # Note: tau for default pool (memory_plus_neuro) is fixed to 1.0 for identifiability
    def residuals(params: np.ndarray) -> np.ndarray:
        alpha, kappa, lam, tau_p0, tau_p2 = params

        w_p1 = queuing_wait(rho_r90_p1, out_of_mkt, w_min_mem, 1.0, alpha, kappa, rho_sat, lam, eta)
        w_p0 = queuing_wait(rho_r90_p0, out_of_mkt, w_min_mem, tau_p0, alpha, kappa, rho_sat, lam, eta)
        w_p2 = queuing_wait(rho_r90_p2, out_of_mkt, w_min_gen, tau_p2, alpha, kappa, rho_sat, lam, eta)

        # 1. Knox overall demand-weighted mean (125d)
        knox_overall = float(np.sum(w_p1 * w_dem))

        # 2. Knox specialized memory center mean (148d)
        if np.any(adrc_mask):
            w_adrc_dem = demand[adrc_mask] / np.maximum(demand[adrc_mask].sum(), 1.0)
            knox_adrc = float(np.sum(w_p0[adrc_mask] * w_adrc_dem))
        else:
            knox_adrc = float(np.sum(w_p0 * w_dem))

        # 3. Knox community neurology mean (109d)
        if np.any(comm_mask):
            w_comm_dem = demand[comm_mask] / np.maximum(demand[comm_mask].sum(), 1.0)
            knox_comm = float(np.sum(w_p1[comm_mask] * w_comm_dem))
        else:
            knox_comm = knox_overall * 0.87

        # 4. Lin (2025) general neurology weighted median (34d)
        order = np.argsort(w_p2)
        cdf = np.cumsum(w_dem[order])
        lin_med = float(w_p2[order[np.searchsorted(cdf, 0.50)]])

        # 5. AMN (2025) cross-metro dispersion target (~3.4x between 95th and 5th pct of metros)
        if np.sum(metro_mask) >= 20:
            p95 = float(np.percentile(w_p1[metro_mask], 95))
            p05 = float(np.percentile(w_p1[metro_mask], 5))
            disp = p95 / max(p05, 1.0)
        else:
            disp = 3.4

        # 6. Knox share >= 180d (~27% of clinics/demand)
        pct_180 = float(np.sum(w_dem[w_p1 >= 180.0]))

        # 7. Preserve right-skewness in general neurology (mean > median, matching Laffargue 2026)
        gen_mean = float(np.sum(w_p2 * w_dem))
        skew_gap = gen_mean - lin_med

        return np.array([
            (knox_overall - ANCHOR_KNOX_OVERALL) / 4.0,
            (knox_adrc - ANCHOR_KNOX_MEMORY_CTR) / 6.0,
            (knox_comm - ANCHOR_KNOX_COMMUNITY) / 10.0,
            (lin_med - ANCHOR_LIN_MEDICARE_MED) / 2.5,
            (disp - 3.4) / 0.5,
            (pct_180 - 0.27) / 0.15,
            (min(skew_gap, 4.0) - 4.0) / 3.0,
        ])

    x0 = np.array([110.0, 1.32, 0.20, 0.72, 0.35])
    bounds = (
        np.array([40.0, 1.22, 0.05, 0.45, 0.08]),
        np.array([240.0, 1.85, 0.40, 1.40, 0.75]),
    )
    res = least_squares(residuals, x0, bounds=bounds, max_nfev=400)
    alpha, kappa, lam, tau_p0, tau_p2 = [float(v) for v in res.x]

    # Calibrate commercial payer multiplier on general neurology pool to Laffargue (2026) 49.7d mean
    w_p2_medicare = queuing_wait(rho_r90_p2, out_of_mkt, w_min_gen, tau_p2, alpha, kappa, rho_sat, lam, eta)
    medicare_gen_mean = float(np.sum(w_p2_medicare * w_dem))
    comm_wait_mult = float(np.clip(ANCHOR_LAFFARGUE_COMM_MEAN / max(medicare_gen_mean, 10.0), 0.90, 1.45))

    return {
        "w_min": round(w_min_mem, 2),
        "w_min_gen": round(w_min_gen, 2),
        "alpha": round(alpha, 4),
        "kappa": round(kappa, 4),
        "rho_sat": round(rho_sat, 3),
        "lam": round(lam, 4),
        "eta": round(eta, 3),
        "delta_cross_days": ANCHOR_LIN_CROSS_PENALTY,
        "tau_memory_only": round(tau_p0, 4),
        "tau_memory_plus_neuro": 1.0,
        "tau_all_dementia_capable": round(tau_p2, 4),
        "commercial_wait_mult": round(comm_wait_mult, 4),
    }


def run_monte_carlo(
    rho_base: np.ndarray,
    out_of_mkt: np.ndarray,
    ma_pct: np.ndarray,
    has_local_spec: np.ndarray,
    cal: dict[str, Any],
    n_draws: int = 1000,
    seed: int = 20261220,
) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """
    1,000-draw vectorized NumPy Monte Carlo uncertainty engine per county.
    Samples supply capacity, referral propensity, MCI factor, MA suppression variance,
    and queuing elasticity.
    Returns (p25, p50, p75, iqr_ratio).
    """
    rng = np.random.default_rng(seed)
    n = len(rho_base)

    # Parameter uncertainty draws: shape (n, n_draws)
    # 1. Supply capacity noise (+/- 20% SD ~ 0.13)
    eps_supply = np.clip(rng.normal(1.0, 0.13, size=(n, n_draws)), 0.65, 1.45).astype(np.float32)

    # 2. PCP referral propensity noise (+/- 25% SD ~ 0.15)
    eps_ref = np.clip(rng.normal(1.0, 0.15, size=(n, n_draws)), 0.65, 1.45).astype(np.float32)

    # 3. MCI / non-AD ratio (Uniform 0.45..0.90 relative to baseline 0.65)
    gamma_draws = rng.uniform(0.45, 0.90, size=(1, n_draws)).astype(np.float32)
    mci_mult = (1.0 + gamma_draws) / (1.0 + GAMMA_MCI_BASE)

    # 4. High-MA FFS suppression uncertainty (scales with county ma_pct)
    ma_sd = (0.04 + 0.18 * np.clip(ma_pct, 0.0, 0.85))[:, None].astype(np.float32)
    eps_ma = np.clip(rng.normal(1.0, ma_sd, size=(n, n_draws)), 0.65, 1.45).astype(np.float32)

    # 5. Cross-county routing uncertainty for counties without local specialists
    cross_sd = np.where(has_local_spec, 0.04, 0.14)[:, None].astype(np.float32)
    eps_cross = np.clip(rng.normal(1.0, cross_sd, size=(n, n_draws)), 0.70, 1.40).astype(np.float32)

    # 6. Queuing elasticity noise (+/- 15% SD ~ 0.09)
    kappa_draws = (cal["kappa"] * np.clip(rng.normal(1.0, 0.09, size=(1, n_draws)), 0.80, 1.25)).astype(np.float32)

    rho_mc = rho_base[:, None].astype(np.float32) * (eps_ref * mci_mult * eps_cross) / (eps_supply * eps_ma)
    rho_mc = np.maximum(0.05, rho_mc)

    excess = np.maximum(0.0, rho_mc - np.float32(cal["rho_sat"]))
    core = (np.float32(cal["alpha"]) * np.power(rho_mc, kappa_draws)) / (
        1.0 + np.float32(cal["lam"]) * np.power(excess, np.float32(cal["eta"]))
    )
    wait_mc = (
        np.float32(cal["w_min"])
        + np.float32(cal["tau_memory_plus_neuro"]) * core
        + np.float32(cal["delta_cross_days"]) * out_of_mkt[:, None].astype(np.float32)
    )
    wait_mc = np.clip(wait_mc, np.float32(cal["w_min"]), np.float32(1500.0))

    p25 = np.percentile(wait_mc, 25, axis=1)
    p50_mc = np.percentile(wait_mc, 50, axis=1)
    p75 = np.percentile(wait_mc, 75, axis=1)

    # Align p50 with deterministic baseline so client-side scenarioEngine matches baseline cleanly
    p50_det = queuing_wait(
        rho_base,
        out_of_mkt,
        cal["w_min"],
        cal["tau_memory_plus_neuro"],
        cal["alpha"],
        cal["kappa"],
        cal["rho_sat"],
        cal["lam"],
        cal["eta"],
        cal["delta_cross_days"],
    )
    iqr_ratio = np.clip((p75 - p25) / (2.0 * np.maximum(p50_mc, 1.0)), 0.14, 0.48)
    p25_aligned = np.maximum(cal["w_min"] * 0.7, p50_det * (1.0 - iqr_ratio))
    p75_aligned = np.minimum(1500.0, p50_det * (1.0 + iqr_ratio))

    return (
        np.round(p25_aligned).astype(int),
        np.round(p50_det).astype(int),
        np.round(p75_aligned).astype(int),
        np.round(iqr_ratio, 3),
    )


def build_scenario_coefficients(cal: dict[str, Any]) -> dict[str, Any]:
    """Build scenario_coefficients.json matching the locked @web-app contract."""
    return {
        "queuing": {
            "w_min": cal["w_min"],
            "alpha": cal["alpha"],
            "kappa": cal["kappa"],
            "rho_sat": cal["rho_sat"],
            "lam": cal["lam"],
            "eta": cal["eta"],
            "delta_cross_days": cal["delta_cross_days"],
            "max_wait_days": 1500,
        },
        "tiers": {
            "memory_only": {
                "rho_index": 0,
                "tau": cal["tau_memory_only"],
                "label": "Dedicated Memory Center / Behavioral Neurology",
                "anchor_note": "Anchored to Knox et al. (2026) specialized memory center mean (~148 days / 21.1 wks).",
            },
            "memory_plus_neuro": {
                "rho_index": 1,
                "tau": cal["tau_memory_plus_neuro"],
                "label": "Memory-Active Neurology + Geriatrics (Default)",
                "anchor_note": "Anchored to Knox et al. (2026) national memory clinic mean (~125 days / 17.9 wks).",
            },
            "all_dementia_capable": {
                "rho_index": 2,
                "tau": cal["tau_all_dementia_capable"],
                "w_min_override": cal["w_min_gen"],
                "label": "Any General Neurologist (Claims Baseline)",
                "anchor_note": "Anchored to Lin et al. (2025) Medicare FFS 34d median & Laffargue et al. (2026) commercial 49.7d mean / 25.0d median (right-skewed).",
            },
        },
        "payers": {
            "medicare_ffs": {
                "demand_mult": 1.0,
                "supply_mult": 1.0,
                "wait_mult": 1.0,
                "label": "Traditional Medicare FFS",
                "note": "Broadest specialist acceptance; baseline reference pathway.",
            },
            "medicare_ma": {
                "demand_mult": 1.0,
                "supply_mult": 0.87,
                "wait_mult": 1.05,
                "label": "Medicare Advantage (+Network Friction)",
                "note": "Models narrower specialist networks (~13% effective supply friction) & prior-authorization scheduling drag.",
            },
            "commercial": {
                "demand_mult": 1.0,
                "supply_mult": 0.95,
                "wait_mult": cal["commercial_wait_mult"],
                "label": "Commercial Insurance",
                "note": "Calibrated to Laffargue et al. (2026): 49.7d mean vs 25.0d median (right-skewed commercial distribution).",
            },
            "veteran": {
                "demand_mult": 0.92,
                "supply_mult": 1.05,
                "wait_mult": 0.85,
                "label": "Veteran (VHA / GRECC Context)",
                "note": "Contextual VHA/Community Care overlay (MISSION Act 28d community-care trigger; not 1:1 Medicare proxy).",
            },
        },
        "dmt_scenarios": {
            "baseline": {
                "demand_mult": 1.0,
                "cap_days": 540,
                "label": "Current Baseline (2026)",
                "note": "Current 2025-2026 referral volume without mass DMT screening surge.",
            },
            "dmt_surge": {
                "demand_mult": 3.0,
                "cap_days": 1500,
                "label": "DMT Surge — Unscreened Brief Screen (Mattke/USC)",
                "note": "Mattke & Hanson (2022) / RAND upper-bound scenario: unscreened primary-care cognitive triage floods specialist queues (up to ~50 mos in saturated hubs).",
            },
            "bbbm_triage": {
                "demand_mult": 1.35,
                "cap_days": 650,
                "label": "DMT Surge + Blood-Based Biomarker (BBBM) Triage",
                "note": "Mattke & Hanson (2022): primary-care blood biomarker triage cuts DMT specialist backlog by ~65-75% vs unscreened surge.",
            },
        },
        "mitigations": {
            "guide_navigation": {
                "demand_mult": 0.85,
                "supply_mult": 1.18,
                "label": "CMS GUIDE Navigation & APC Triage",
                "note": "Interdisciplinary GUIDE teams & NP/PA intake triage deflect ~15% routine referrals and expand effective intake throughput by ~18%.",
            },
            "tele_neurology": {
                "rural_rho_blend": 0.65,
                "out_of_mkt_mult": 0.50,
                "rural_u_min": 5,
                "label": "Expanded Tele-Neurology Access",
                "note": "Blends rural/micropolitan counties (NCHS 5-6) toward 120-mile regional virtual catchments and halves cross-county coordination delay.",
            },
        },
        "benchmarks": {
            "knox_overall_mean": 125,
            "knox_memory_center_mean": 148,
            "knox_community_neuro_mean": 109,
            "lin_medicare_neuro_median": 34,
            "lin_out_of_hrr_penalty": 11,
            "laffargue_commercial_mean": 49.7,
            "laffargue_commercial_median": 25.0,
            "statutory_timely_access_days": 21,
        },
    }


def main() -> None:
    print("[04_run_3sfca_model] Loading processed national datasets...")
    dem_df = load_table("counties_demand_geo")
    sup_df = load_table("county_supply")

    dem_df["fips"] = normalize_fips(pick_col(dem_df, ["fips", "GEOID", "county_fips"]))
    sup_df["fips"] = normalize_fips(pick_col(sup_df, ["fips", "GEOID", "county_fips"]))

    # Deduplicate by FIPS and left-join supply onto all ~3,144 demand/geo counties
    dem_df = dem_df.drop_duplicates(subset=["fips"]).reset_index(drop=True)
    sup_df = sup_df.drop_duplicates(subset=["fips"]).reset_index(drop=True)
    df = dem_df.merge(sup_df, on="fips", how="left", suffixes=("", "_sup"))

    n = len(df)
    print(f"[04_run_3sfca_model] Loaded {n} US counties (CT 091xx count: {df['fips'].str.startswith('091').sum()})")

    # Load memory centers (ADRCs, GUIDE, GRECCs) — supports dict {adrcs, guide_sites, greccs} or flat list
    centers_path = PROCESSED_DIR / "memory_centers.json"
    with open(centers_path, "r", encoding="utf-8") as f:
        raw_centers_data: Any = json.load(f)
    if isinstance(raw_centers_data, dict):
        centers: list[dict[str, Any]] = (
            list(raw_centers_data.get("adrcs", []))
            + list(raw_centers_data.get("guide_sites", []))
            + list(raw_centers_data.get("greccs", []))
        )
    else:
        centers = list(raw_centers_data)
    print(f"[04_run_3sfca_model] Loaded {len(centers)} memory centers (ADRC/GUIDE/GRECC)")

    # Extract coordinates & urbanity
    lat = pd.to_numeric(pick_col(df, ["lat", "centroid_lat", "LATITUDE", "intptlat"]), errors="coerce").fillna(39.8).to_numpy(dtype=np.float64)
    lon = pd.to_numeric(pick_col(df, ["lon", "centroid_lon", "LONGITUDE", "intptlon"]), errors="coerce").fillna(-98.5).to_numpy(dtype=np.float64)
    u_code = pd.to_numeric(pick_col(df, ["nchs_code", "u", "nchs_2023", "CODE2023"]), errors="coerce").fillna(4).clip(1, 6).astype(int).to_numpy()
    ma_pct = pd.to_numeric(pick_col(df, ["ma_pct", "ma_prtcptn_rate", "MA_PRTCPTN_RATE"]), errors="coerce").fillna(0.48).to_numpy(dtype=np.float64)
    # Normalize ma_pct if stored as 0..100
    if np.nanmedian(ma_pct) > 1.5:
        ma_pct = ma_pct / 100.0
    ma_pct = np.clip(ma_pct, 0.0, 0.90)

    # Extract populations & demographic risk scalar phi_i
    pop_65_74 = pd.to_numeric(pick_col(df, ["pop_65_74", "p65_74"]), errors="coerce").fillna(0.0).to_numpy(dtype=np.float64)
    pop_75_84 = pd.to_numeric(pick_col(df, ["pop_75_84", "p75_84"]), errors="coerce").fillna(0.0).to_numpy(dtype=np.float64)
    pop_85_plus = pd.to_numeric(pick_col(df, ["pop_85_plus", "p85_plus", "pop_85p"]), errors="coerce").fillna(0.0).to_numpy(dtype=np.float64)
    pop_65_raw = pd.to_numeric(pick_col(df, ["pop_65_plus", "p65", "pop65"]), errors="coerce")
    pop_65 = pop_65_raw.fillna(pd.Series(pop_65_74 + pop_75_84 + pop_85_plus, index=df.index)).to_numpy(dtype=np.float64)
    # Ensure pop_65 >= sum of age bands
    band_sum = pop_65_74 + pop_75_84 + pop_85_plus
    if np.all(band_sum == 0) and np.any(pop_65 > 0):
        # Fallback age split if only total 65+ provided
        pop_65_74 = pop_65 * 0.56
        pop_75_84 = pop_65 * 0.31
        pop_85_plus = pop_65 * 0.13
    pop_65 = np.maximum(pop_65, band_sum)

    phi = pd.to_numeric(pick_col(df, ["phi", "phi_i", "demo_risk_scalar"]), errors="coerce").fillna(1.0).clip(0.80, 1.80).to_numpy(dtype=np.float64)
    d_prev_raw = pd.to_numeric(pick_col(df, ["adrd_prev_est", "d_prev", "adrd_prev", "est_adrd_cases"]), errors="coerce")
    d_prev = d_prev_raw.fillna(pd.Series(pop_65 * 0.108 * phi, index=df.index)).to_numpy(dtype=np.float64)

    # Extract Layer 1 specialist supply counts
    t1 = pd.to_numeric(pick_col(df, ["t1_behavioral_neuro", "t1", "tier1_fte", "behav_neuro", "t1_behav_neuro"]), errors="coerce").fillna(0.0).to_numpy(dtype=np.float64)
    t2a = pd.to_numeric(pick_col(df, ["t2a_dementia_active_neuro", "t2a", "tier2a_fte", "neuro_dem_active", "t2a_neuro_active"]), errors="coerce").fillna(0.0).to_numpy(dtype=np.float64)
    t2b = pd.to_numeric(pick_col(df, ["t2b_moderate_neuro", "t2b", "tier2b_fte", "neuro_moderate", "t2b_neuro_mod"]), errors="coerce").fillna(0.0).to_numpy(dtype=np.float64)
    t3 = pd.to_numeric(pick_col(df, ["t3_geriatrics_psych", "t3", "tier3_fte", "geriatrics_psych", "t3_geri"]), errors="coerce").fillna(0.0).to_numpy(dtype=np.float64)
    np_psy = pd.to_numeric(pick_col(df, ["t4_neuropsych_dementia", "np_psy", "neuropsych", "psych_clinical"]), errors="coerce").fillna(0.0).to_numpy(dtype=np.float64)

    # Extract infrastructure counts (and cross-check with memory_centers.json)
    adrc_cnt = pd.to_numeric(pick_col(df, ["adrc_count", "adrc"]), errors="coerce").fillna(0).astype(int).to_numpy()
    guide_cnt = pd.to_numeric(pick_col(df, ["guide_count", "guide"]), errors="coerce").fillna(0).astype(int).to_numpy()
    grecc_cnt = pd.to_numeric(pick_col(df, ["grecc_count", "grecc"]), errors="coerce").fillna(0).astype(int).to_numpy()
    mri_cnt = pd.to_numeric(pick_col(df, ["pos_mri_hospitals", "mri", "mri_sites", "pos_mri_count"]), errors="coerce").fillna(0).astype(int).to_numpy()
    pet_cnt = pd.to_numeric(pick_col(df, ["amyloid_pet_sites", "pos_pet_hospitals", "pet", "pet_sites", "pos_pet_count"]), errors="coerce").fillna(0).astype(int).to_numpy()
    dmt_cnt = pd.to_numeric(pick_col(df, ["dmt_infusion_sites", "dmt_sites", "dmt_count"]), errors="coerce").fillna(0).astype(int).to_numpy()

    # Reconcile ADRC / GUIDE / GRECC counts directly from memory_centers.json if missing in supply table
    fips_to_idx = {f: idx for idx, f in enumerate(df["fips"].tolist())}
    if adrc_cnt.sum() == 0 or guide_cnt.sum() == 0 or grecc_cnt.sum() == 0:
        adrc_from_mc = np.zeros(n, dtype=int)
        guide_from_mc = np.zeros(n, dtype=int)
        grecc_from_mc = np.zeros(n, dtype=int)
        for c in centers:
            cfips = str(c.get("fips", "")).zfill(5)
            if cfips in fips_to_idx:
                ci = fips_to_idx[cfips]
                ctype = str(c.get("type", "")).upper()
                if ctype == "ADRC":
                    adrc_from_mc[ci] += 1
                elif ctype == "GUIDE":
                    guide_from_mc[ci] += 1
                elif ctype == "GRECC":
                    grecc_from_mc[ci] += 1
        if adrc_cnt.sum() == 0:
            adrc_cnt = adrc_from_mc
        if guide_cnt.sum() == 0:
            guide_cnt = guide_from_mc
        if grecc_cnt.sum() == 0:
            grecc_cnt = grecc_from_mc

    is_adrc = (adrc_cnt > 0).astype(np.float64)

    # Compute pairwise Boscoe-adjusted road distance matrix (N x N)
    print("[04_run_3sfca_model] Computing 3,144 x 3,144 Boscoe (1.417x) road-distance matrix...")
    dist_mi = compute_haversine_road_matrix(lat, lon)

    # Distance to nearest NIA ADRC
    adrc_indices = np.where(adrc_cnt > 0)[0]
    if len(adrc_indices) > 0:
        nearest_adrc_mi = dist_mi[:, adrc_indices].min(axis=1).astype(np.float64)
    else:
        nearest_adrc_mi = np.full(n, 999.0, dtype=np.float64)

    # -----------------------------------------------------------------------
    # LAYER 1: Effective Annual New-Patient Memory Evaluation Slots (S_j)
    # -----------------------------------------------------------------------
    # MA penetration correction for FFS-suppressed clinicians in high-MA counties
    ma_boost = np.clip(1.0 + 0.30 * np.maximum(0.0, ma_pct - 0.35), 1.0, 1.20)

    # Pool 0: memory_only (Tier 1 Behavioral Neuro + ADRC hubs + 35% of Dementia-Active Neuro)
    slots_p0 = (
        SLOTS_T1 * t1
        + 350.0 * adrc_cnt
        + 0.35 * SLOTS_T2A * t2a * ma_boost
    )
    # Pool 1: memory_plus_neuro (Default: Tier 1 + Tier 2A + Tier 2B + Tier 3)
    slots_p1 = (
        SLOTS_T1 * t1
        + 220.0 * adrc_cnt * (t1 < 1.0)
        + SLOTS_T2A * t2a * ma_boost
        + SLOTS_T2B * t2b * ma_boost
        + SLOTS_T3 * t3 * ma_boost
    )
    # Pool 2: all_dementia_capable (broader general neurology + geriatrics claims pool)
    slots_p2 = (
        SLOTS_T1 * t1
        + 220.0 * adrc_cnt * (t1 < 1.0)
        + 105.0 * t2a * ma_boost
        + 68.0 * t2b * ma_boost
        + 60.0 * t3 * ma_boost
    )

    # Distance to nearest dementia-capable specialist (Pool 1 > 0)
    spec_indices = np.where(slots_p1 > 0.0)[0]
    nearest_spec_mi = dist_mi[:, spec_indices].min(axis=1).astype(np.float64)

    # Drive time to nearest dementia-capable specialist
    speeds = np.array([ROAD_SPEED_BY_NCHS[u] for u in u_code], dtype=np.float64)
    intra_min = np.array([INTRA_COUNTY_DRIVE_MIN[u] for u in u_code], dtype=np.float64)
    drive_min = np.where(
        slots_p1 > 0.0,
        intra_min,
        np.round((nearest_spec_mi / speeds) * 60.0),
    ).astype(int)

    # -----------------------------------------------------------------------
    # LAYER 2: Annual New-Evaluation Demand (D_i)
    # -----------------------------------------------------------------------
    incident_adrd = (
        pop_65_74 * CHAP_INC_65_74
        + pop_75_84 * CHAP_INC_75_84
        + pop_85_plus * CHAP_INC_85_PLUS
    ) * phi

    base_ref_rate = np.array([REFERRAL_RATE_BY_NCHS[u] for u in u_code], dtype=np.float64)
    # Urban/academic induced demand bump within 30 mi of an NIA ADRC
    adrc_proximity_bump = np.where(nearest_adrc_mi <= 30.0, 0.025, 0.0)
    ref_rate = np.clip(base_ref_rate + adrc_proximity_bump, 0.24, 0.40)

    d_inc_eval = np.maximum(1.0, incident_adrd * (1.0 + GAMMA_MCI_BASE) * ref_rate)

    # -----------------------------------------------------------------------
    # LAYER 3: Huff-Modified 3SFCA across 4 radii x 3 specialist pools
    # -----------------------------------------------------------------------
    print("[04_run_3sfca_model] Running Huff-modified 3SFCA across 4 radii x 3 pools...")
    rho_grid: dict[int, list[np.ndarray]] = {}
    out_of_mkt_r90 = np.zeros(n, dtype=np.float64)

    for rad in RADII_MI:
        r_p0, _, _ = huff_3sfca_rho(dist_mi, d_inc_eval, slots_p0, is_adrc, d_max=float(rad), psi_adrc=0.75)
        r_p1, oom_p1, _ = huff_3sfca_rho(dist_mi, d_inc_eval, slots_p1, is_adrc, d_max=float(rad), psi_adrc=0.55)
        r_p2, _, _ = huff_3sfca_rho(dist_mi, d_inc_eval, slots_p2, is_adrc, d_max=float(rad), psi_adrc=0.25)
        rho_grid[rad] = [r_p0, r_p1, r_p2]
        if rad == 90:
            out_of_mkt_r90 = oom_p1

    # 90-mile catchment specialist sums (for CountyDrawer breakdown)
    in_90 = (dist_mi <= 90.0).astype(np.float32)
    catch_t1 = (in_90 @ t1.astype(np.float32)).astype(np.float64)
    catch_t2a = (in_90 @ t2a.astype(np.float32)).astype(np.float64)
    catch_t2b = (in_90 @ t2b.astype(np.float32)).astype(np.float64)
    catch_t3 = (in_90 @ t3.astype(np.float32)).astype(np.float64)
    catch_np_psy = (in_90 @ np_psy.astype(np.float32)).astype(np.float64)

    # 30-mile and 60-mile verified dementia-active specialist counts for Confidence Grades
    verified_active = t1 + t2a + t3
    spec_within_30 = ((dist_mi <= 30.0).astype(np.float32) @ verified_active.astype(np.float32)).astype(np.float64)
    spec_within_60 = ((dist_mi <= 60.0).astype(np.float32) @ verified_active.astype(np.float32)).astype(np.float64)

    # -----------------------------------------------------------------------
    # CALIBRATION: Bounded Kingman Queuing Curve via scipy.optimize
    # -----------------------------------------------------------------------
    print("[04_run_3sfca_model] Calibrating bounded Kingman queuing curve to Knox/Lin/Laffargue/AMN...")
    is_adrc_hub = (adrc_cnt > 0) | (nearest_adrc_mi <= 25.0)
    is_comm_neuro = (~is_adrc_hub) & (t2a + t2b >= 1.0)

    cal = calibrate_queuing_parameters(
        rho_r90_p0=rho_grid[90][0],
        rho_r90_p1=rho_grid[90][1],
        rho_r90_p2=rho_grid[90][2],
        out_of_mkt=out_of_mkt_r90,
        demand=d_inc_eval,
        is_adrc_hub=is_adrc_hub,
        is_comm_neuro=is_comm_neuro,
        urban_code=u_code,
    )
    print(f"[04_run_3sfca_model] Calibrated params: {json.dumps(cal)}")

    # -----------------------------------------------------------------------
    # MONTE CARLO: 1,000-draw vectorized uncertainty simulation
    # -----------------------------------------------------------------------
    print("[04_run_3sfca_model] Running 1,000-draw vectorized Monte Carlo simulation...")
    p25, p50, p75, iqr_ratio = run_monte_carlo(
        rho_base=rho_grid[90][1],
        out_of_mkt=out_of_mkt_r90,
        ma_pct=ma_pct,
        has_local_spec=(slots_p1 > 0.0),
        cal=cal,
        n_draws=1000,
    )

    # Compute Data-Confidence Grades A / B / C / D
    conf_grade = np.full(n, "C", dtype=object)
    conf_reason = np.full(n, "cross_county", dtype=object)

    for i in range(n):
        if nearest_spec_mi[i] > 90.0:
            conf_grade[i] = "D"
            conf_reason[i] = "access_desert"
        elif spec_within_30[i] >= 5.0 and ma_pct[i] < 0.55:
            conf_grade[i] = "A"
            conf_reason[i] = "verified_local"
        elif spec_within_60[i] >= 1.0:
            conf_grade[i] = "B"
            conf_reason[i] = "high_ma" if ma_pct[i] >= 0.55 else "verified_local"
        else:
            conf_grade[i] = "C"
            conf_reason[i] = "cross_county"

    # Composite DMT & Diagnostic Readiness Score (0-100)
    dmt_ready = np.clip(
        np.minimum(30.0, mri_cnt * 10.0)
        + np.minimum(25.0, pet_cnt * 12.5)
        + np.minimum(25.0, dmt_cnt * 12.5)
        + np.where(adrc_cnt > 0, 12.0, np.where(nearest_adrc_mi <= 60.0, 6.0, 0.0))
        + np.where(t1 + t2a >= 2.0, 8.0, np.where(t1 + t2a >= 1.0, 4.0, 0.0)),
        0.0,
        100.0,
    ).astype(int)

    # Also compute nearest_centers indices against the exported (coord-bearing) flat list
    centers_with_coords = [
        c for c in centers
        if c.get("lat") is not None and c.get("lon") is not None
        and not (float(c["lat"]) == 0.0 and float(c["lon"]) == 0.0)
    ]
    centers = centers_with_coords

    # Top 3 nearest ADRC / GUIDE centers per county (indices into exported memory_centers.json)
    eligible_center_idx = [
        idx for idx, c in enumerate(centers)
        if str(c.get("type", "")).upper() in ("ADRC", "GUIDE")
    ]
    if eligible_center_idx:
        c_lat = np.radians(np.array([float(centers[idx]["lat"]) for idx in eligible_center_idx]))
        c_lon = np.radians(np.array([float(centers[idx]["lon"]) for idx in eligible_center_idx]))
        lat_r = np.radians(lat)
        lon_r = np.radians(lon)
        dlat = lat_r[:, None] - c_lat[None, :]
        dlon = lon_r[:, None] - c_lon[None, :]
        a = np.sin(dlat * 0.5) ** 2 + np.cos(lat_r)[:, None] * np.cos(c_lat)[None, :] * (np.sin(dlon * 0.5) ** 2)
        c_dist = 2.0 * EARTH_RADIUS_MI * np.arcsin(np.sqrt(np.clip(a, 0.0, 1.0))) * BOSCOE_CIRCUITY
        top3_local = np.argsort(c_dist, axis=1)[:, :3]
        nearest_centers_list = [
            [int(eligible_center_idx[j]) for j in row] for row in top3_local
        ]
    else:
        nearest_centers_list = [[] for _ in range(n)]

    # Assemble output dataframe
    out = pd.DataFrame({
        "fips": df["fips"],
        "n": pick_col(df, ["full_name", "name", "county_name", "display_name", "NAME"], default="Unknown County").astype(str),
        "st": pick_col(df, ["state_abbr", "st", "STUSPS", "state"], default="").astype(str),
        "u": u_code,
        "lat": np.round(lat, 4),
        "lon": np.round(lon, 4),
        "p65": np.round(pop_65).astype(int),
        "d_prev": np.round(d_prev).astype(int),
        "d_inc_eval": np.round(d_inc_eval).astype(int),
        "phi": np.round(phi, 3),
        "ma_pct": np.round(ma_pct, 3),
        "t1": np.round(t1, 2),
        "t2a": np.round(t2a, 2),
        "t2b": np.round(t2b, 2),
        "t3": np.round(t3, 2),
        "np_psy": np.round(np_psy, 2),
        "slots": np.round(slots_p1).astype(int),
        "catch_t1": np.round(catch_t1, 1),
        "catch_t2a": np.round(catch_t2a, 1),
        "catch_t2b": np.round(catch_t2b, 1),
        "catch_t3": np.round(catch_t3, 1),
        "catch_np_psy": np.round(catch_np_psy, 1),
        "adrc": adrc_cnt,
        "guide": guide_cnt,
        "grecc": grecc_cnt,
        "mri": mri_cnt,
        "pet": pet_cnt,
        "dmt_sites": dmt_cnt,
        "dmt_ready": dmt_ready,
        "nearest_spec_mi": np.round(nearest_spec_mi, 1),
        "nearest_adrc_mi": np.round(nearest_adrc_mi, 1),
        "drive_min": drive_min,
        "out_of_mkt": np.round(out_of_mkt_r90, 3),
        "rho_r30_0": np.round(rho_grid[30][0], 3),
        "rho_r30_1": np.round(rho_grid[30][1], 3),
        "rho_r30_2": np.round(rho_grid[30][2], 3),
        "rho_r60_0": np.round(rho_grid[60][0], 3),
        "rho_r60_1": np.round(rho_grid[60][1], 3),
        "rho_r60_2": np.round(rho_grid[60][2], 3),
        "rho_r90_0": np.round(rho_grid[90][0], 3),
        "rho_r90_1": np.round(rho_grid[90][1], 3),
        "rho_r90_2": np.round(rho_grid[90][2], 3),
        "rho_r120_0": np.round(rho_grid[120][0], 3),
        "rho_r120_1": np.round(rho_grid[120][1], 3),
        "rho_r120_2": np.round(rho_grid[120][2], 3),
        "wait_p25": p25,
        "wait_p50": p50,
        "wait_p75": p75,
        "iqr_ratio": iqr_ratio,
        "conf": conf_grade,
        "conf_reason": conf_reason,
        "hpsa_mh": pd.to_numeric(pick_col(df, ["hpsa_mh_max_score", "hpsa_mh", "hpsa_mh_score"]), errors="coerce").fillna(0).round().astype(int),
        "hpsa_pc": pd.to_numeric(pick_col(df, ["hpsa_pc_max_score", "hpsa_pc", "hpsa_pc_score"]), errors="coerce").fillna(0).round().astype(int),
        "places_cog": pd.to_numeric(pick_col(df, ["places_cognition", "places_cog", "cognition", "COGNITION"], default=np.nan), errors="coerce"),
        "places_indep": pd.to_numeric(pick_col(df, ["places_indeplive", "places_indep", "indeplive", "INDEPLIVE"], default=np.nan), errors="coerce"),
        "places_lone": pd.to_numeric(pick_col(df, ["places_loneliness", "places_lone", "loneliness", "LONELINESS"], default=np.nan), errors="coerce"),
        "places_trpt": pd.to_numeric(pick_col(df, ["places_lacktrpt", "places_trpt", "lacktrpt", "LACKTRPT"], default=np.nan), errors="coerce"),
        "nearest_centers_json": [json.dumps(x) for x in nearest_centers_list],
    })

    # Ensure display name includes ", ST" if not already present
    missing_st = (~out["n"].str.contains(",", na=False)) & (out["st"].str.len() == 2)
    out.loc[missing_st, "n"] = out.loc[missing_st, "n"] + ", " + out.loc[missing_st, "st"]

    # Headline calibration summary
    w_dem = d_inc_eval / d_inc_eval.sum()
    w_p0 = queuing_wait(rho_grid[90][0], out_of_mkt_r90, cal["w_min"], cal["tau_memory_only"], cal["alpha"], cal["kappa"], cal["rho_sat"], cal["lam"], cal["eta"])
    w_p2 = queuing_wait(rho_grid[90][2], out_of_mkt_r90, cal["w_min_gen"], cal["tau_all_dementia_capable"], cal["alpha"], cal["kappa"], cal["rho_sat"], cal["lam"], cal["eta"])
    w_p2_comm = w_p2 * cal["commercial_wait_mult"]

    order_p2 = np.argsort(w_p2)
    lin_med = float(w_p2[order_p2[np.searchsorted(np.cumsum(w_dem[order_p2]), 0.50)]])
    order_comm = np.argsort(w_p2_comm)
    comm_med = float(w_p2_comm[order_comm[np.searchsorted(np.cumsum(w_dem[order_comm]), 0.50)]])

    metro_mask = u_code <= 2
    amn_disp = float(np.percentile(p50[metro_mask], 95) / max(np.percentile(p50[metro_mask], 5), 1.0))

    adrc_w = d_inc_eval[is_adrc_hub] / np.maximum(d_inc_eval[is_adrc_hub].sum(), 1.0)
    comm_w = d_inc_eval[is_comm_neuro] / np.maximum(d_inc_eval[is_comm_neuro].sum(), 1.0)

    desert_mask = conf_grade == "D"
    cal_summary = {
        "knox_weighted_mean": round(float(np.sum(p50 * w_dem)), 1),
        "adrc_hub_mean": round(float(np.sum(w_p0[is_adrc_hub] * adrc_w)), 1),
        "community_neuro_mean": round(float(np.sum(p50[is_comm_neuro] * comm_w)), 1),
        "lin_general_neuro_median": round(lin_med, 1),
        "commercial_neuro_mean": round(float(np.sum(w_p2_comm * w_dem)), 1),
        "commercial_neuro_median": round(comm_med, 1),
        "amn_metro_dispersion": round(amn_disp, 2),
        "pct_demand_ge_180d": round(float(np.sum(w_dem[p50 >= 180]) * 100.0), 1),
        "desert_county_count": int(desert_mask.sum()),
        "desert_pop65": int(pop_65[desert_mask].sum()),
        "grade_counts": {g: int((conf_grade == g).sum()) for g in ("A", "B", "C", "D")},
    }

    # Save outputs
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    out.to_parquet(PROCESSED_DIR / "model_county_results.parquet", index=False)
    with open(PROCESSED_DIR / "model_scenario_coefficients.json", "w", encoding="utf-8") as f:
        json.dump(build_scenario_coefficients(cal), f, indent=2)
    with open(PROCESSED_DIR / "model_calibration_summary.json", "w", encoding="utf-8") as f:
        json.dump(cal_summary, f, indent=2)

    print("[04_run_3sfca_model] Calibration Summary:")
    print(json.dumps(cal_summary, indent=2))
    print("[04_run_3sfca_model] Saved model_county_results.parquet, model_scenario_coefficients.json, model_calibration_summary.json")


if __name__ == "__main__":
    main()
