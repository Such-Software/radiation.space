"""Trapped protons/electrons: NASA AP8 / AE8 (MIN, MAX) evaluated in (B/B0, L) through IRBEM.

References: Sawyer & Vette (1976) NSSDC/WDC-A-R&S 76-06 (AP8); Vette (1991) NSSDC/WDC-A-R&S
91-24 (AE8); IRBEM library (Boscher, Bourdarie, O'Brien, Guild, Shumko).  Energy ranges:
AP8 0.1-400 MeV, AE8 0.04-7 MeV; outside these the model returns nothing (no extrapolation).

Notes
* Output is omnidirectional differential flux, cm^-2 s^-1 MeV^-1 (AP8/AE8 native).
* B/B0, L are computed from IGRF at the epoch passed to geomag.L_BB0. Using a modern epoch
  places the SAA where it is today; AP8/AE8 themselves were built with 1960s-70s field models
  (Jensen-Cain 1960 / GSFC 12/66), and are known to under-predict low-altitude proton flux by
  up to ~x2 when combined with a modern field.  Treat LEO trapped values as factor-of-2.
* Requires SpacePy (IRBEM). Without it the trapped component is skipped (flagged in output).
"""
import os
import ctypes
import numpy as np

AP8_RANGE = (0.1, 400.0)
AE8_RANGE = (0.04, 7.0)
_WHICH = {('e', 'min'): 1, ('e', 'max'): 2, ('p', 'min'): 3, ('p', 'max'): 4}
_TABLE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'aep8_table.npz')

try:
    from spacepy.irbempy import irbemlib, prep_irbem, int4, real8
    _d = prep_irbem(omnivals={k: [0] for k in ['Kp', 'Dst', 'dens', 'velo', 'Pdyn', 'ByIMF', 'BzIMF',
                                               'G1', 'G2', 'G3', 'W1', 'W2', 'W3', 'W4', 'W5', 'W6']})
    HAVE_IRBEM = True
except Exception:  # pragma: no cover
    HAVE_IRBEM = False


def _aep8_irbem(which, E, bb0, L):
    ntime_max, nene_max, bad = _d['ntime_max'], _d['nalp_max'], _d['badval']
    E = np.atleast_1d(np.asarray(E, float))
    bb0 = np.atleast_1d(np.asarray(bb0, float)); L = np.atleast_1d(np.asarray(L, float))
    n = len(bb0)
    out = np.full((n, len(E)), np.nan)
    for i0 in range(0, n, ntime_max):
        sl = slice(i0, min(n, i0 + ntime_max)); m = sl.stop - sl.start
        for j0 in range(0, len(E), nene_max):
            ee = E[j0:j0 + nene_max]; ne = len(ee)
            # IRBEM expects energy(2, nene_max) in Fortran (column-major) order
            Ea = np.zeros((2, nene_max)); Ea[0, :ne] = ee; Ea[1, :ne] = ee
            Ea = np.asfortranarray(Ea)
            Ba = np.zeros(ntime_max); Ba[:m] = bb0[sl]
            La = np.zeros(ntime_max); La[:m] = L[sl]
            fl = np.zeros((nene_max, ntime_max))
            irbemlib.get_ae8_ap8_flux(int4(m), int4(which), int4(1), int4(ne),
                                      Ea.ctypes.data_as(ctypes.POINTER((real8 * 2) * nene_max)),
                                      Ba.ctypes.data_as(ctypes.POINTER(real8 * ntime_max)),
                                      La.ctypes.data_as(ctypes.POINTER(real8 * ntime_max)),
                                      fl.ctypes.data_as(ctypes.POINTER((real8 * ntime_max) * nene_max)))
            out[sl, j0:j0 + ne] = fl[:ne, :m].T
    out[np.isclose(out, bad) | (out < 0)] = np.nan
    return out


_tab = None


def _aep8_table(which, E, bb0, L):
    global _tab
    if _tab is None:
        _tab = dict(np.load(_TABLE))
    from scipy.interpolate import RegularGridInterpolator
    key = {1: 'e_min', 2: 'e_max', 3: 'p_min', 4: 'p_max'}[which]
    Eg = _tab['E_' + key[0]]
    lf = _tab[key]  # log10 flux [L, logbb0, E], -99 for zero
    interp = RegularGridInterpolator((_tab['L'], _tab['logbb0'], np.log10(Eg)), lf,
                                     bounds_error=False, fill_value=-99.0)
    E = np.atleast_1d(E)
    P = np.stack(np.broadcast_arrays(np.asarray(L)[:, None], np.log10(np.asarray(bb0))[:, None],
                                     np.log10(E)[None, :]), -1)
    v = interp(P)
    out = 10.0 ** v
    out[v < -50] = np.nan
    return out


# ---- low-altitude correction -------------------------------------------------------------
# Armstrong, T.W. & Colborn, B.L. (2000), "Evaluation of trapped radiation model uncertainties
# for spacecraft design", SAIC-TN-99020 / NASA CR (NTRS 20000021571): flux, dose and activation
# data (APEX, CRRES, NOAA, LDEF, DMSP; 28.5, 51.6, 90 deg; < ~2000 km) give measured/AP8 ~ 2
# (+-25 %), energy independent above ~15 MeV, for AP8MIN with the 1964 field and AP8MAX with
# the 1970 field; not validated below ~15 MeV.  Implemented as x2 for E >= 15 MeV, log-ramped
# from x1 at 10 MeV, applied below 2000 km and ramped linearly to x1 at 3000 km (the ramps are
# ours, to avoid discontinuities).
SAA_DRIFT_DEG_PER_YR = 0.3      # westward (Armstrong & Colborn 2000; Fung 1996)


def armstrong_factor(E_MeV, alt_km):
    """Flight-data correction to AP8 protons (Armstrong & Colborn 2000), shape (npos, nE): x2 at
    E >= 15 MeV below 2000 km, ramped to x1 at 10 MeV and at 3000 km."""
    E = np.atleast_1d(np.asarray(E_MeV, float))
    alt = np.atleast_1d(np.asarray(alt_km, float))
    fe = np.clip(np.log(E / 10.0) / np.log(1.5), 0, 1)                 # 0 at 10 MeV, 1 at 15 MeV
    fa = np.clip((3000.0 - alt) / 1000.0, 0, 1)                         # 1 below 2000 km
    return 1.0 + fe[None, :] * fa[:, None]


def trapped_flux(species, E_MeV, bb0, L, solar='min'):
    """Omni differential flux (cm^-2 s^-1 MeV^-1), shape (npos, nE); 0 where not trapped.

    species: 'p' or 'e'; solar: 'min' or 'max'.
    """
    which = _WHICH[(species, solar)]
    lo, hi = AP8_RANGE if species == 'p' else AE8_RANGE
    E = np.atleast_1d(np.asarray(E_MeV, float))
    inr = (E >= lo) & (E <= hi)
    out = np.zeros((len(np.atleast_1d(bb0)), len(E)))
    if inr.any():
        f = (_aep8_irbem if HAVE_IRBEM else _aep8_table)(which, E[inr], bb0, L)
        out[:, inr] = np.nan_to_num(f, nan=0.0)
    return out


# ---------------------------------------------------------------- trapped anomalous cosmic rays
# Geomagnetically trapped ACRs (SAMPEX: Cummings et al. 1993 GRL 20, 2003; Selesnick et al. 1995 JGR
# 100, 9503; Leske et al. 1999, 26th ICRC): mainly O, N, Ne at >~15 MeV/n confined to a
# narrow shell near L = 2; ~100x the interplanetary ACR O intensity at ~20 MeV/n and following its solar-
# cycle variation (x~5 from 1992 to 1997). N/O and Ne/O (and especially C/O) are below interplanetary
# values (Selesnick 1995): half the interplanetary ratios assumed. Model:
#   j(Z,E,L) = 100 * ratio_Z * j_ACR,O(E, phi) * exp(-(L-2)^2 / (2*0.12^2)) * a(alt),  8-100 MeV/n,
#   omni flux = 2 pi j (pitch angles near 90 deg dominate), a(alt) = clip((alt-300 km)/300 km, 0, 1)
#   (normalized at SAMPEX's ~600 km; the altitude/B dependence is an assumption).
# Trapped He (>15 MeV/n, origin unclear) and the 1-4 MeV/n trapped ACR population at L~2.3
# (Mazur et al. 2000) are not included.
TACR_RATIO = {8: 1.0, 7: 0.06, 10: 0.035}
TACR_K, TACR_L0, TACR_SIGL = 100.0, 2.0, 0.12


def trapped_acr(Z, E_MeVn, L, alt_km, phi_MV):
    """Trapped anomalous cosmic rays (O, N, Ne) near L = 2: omni flux cm^-2 s^-1 (MeV/n)^-1,
    shape (npos, nE), for 8-100 MeV/n. SAMPEX-based; see the comment block above."""
    from . import acr
    E = np.asarray(E_MeVn, float)
    if Z not in TACR_RATIO:
        return np.zeros((np.size(L), E.size))
    jO = acr.K_O / (1.0 + (E / acr.EB) ** acr.S) * acr.solar_factor(phi_MV)
    jO = np.where((E < 8.0) | (E > 100.0), 0.0, jO)
    L = np.atleast_1d(np.asarray(L, float))
    a = np.clip((np.atleast_1d(np.asarray(alt_km, float)) - 300.0) / 300.0, 0, 1)
    g = np.exp(-(L - TACR_L0) ** 2 / (2 * TACR_SIGL ** 2)) * a
    return 2 * np.pi * TACR_K * TACR_RATIO[Z] * g[:, None] * jO[None, :]
