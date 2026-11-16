"""Geomagnetic coordinates, cutoff rigidity, Earth shadowing, magnetopause.

* McIlwain L and B/B0: IRBEM (via SpacePy) with IGRF at the chosen epoch (no external field).
  Fallback when SpacePy is absent: centered tilted dipole (IGRF-2025 g10,g11,h11).
* Vertical cutoff: Stormer, Rc = 14.5 GV / L^2 (Smart & Shea; see the Baldini (2014) review
  arXiv:1407.7631 eq. 33).  Storm-time weakening: cutoff latitude boundaries move equatorward
  by ~0.75 deg of invariant latitude per Kp step (Shea & Smart 2015, a workshop abstract), applied
  as Lambda -> Lambda + 0.75*Kp.
* ECSS-E-ST-10-04C 9.2.4 option: no geomagnetic shielding for L > 5 (Stassinopoulos & King).
* Penumbral transmission: smooth step 1/(1+(R/Rc)^-12) (Cumani et al. 2019, Exp. Astron.).
* Earth shadow: the solid angle subtended by the Earth + 100 km atmosphere is removed.
* Magnetopause: Shue et al. (1997, JGR 102, 9497) shape with user Dp, Bz.
"""
import numpy as np
from .constants import R_EARTH_KM

R0_STORMER_GV = 14.5
IGRF_MAX_EPOCH = 2024.99
KP_DEG_PER_STEP = 0.75
H_ATM_KM = 100.0

try:
    import spacepy.coordinates as _spc
    import spacepy.time as _spt
    import spacepy.irbempy as _ib
    HAVE_IRBEM = True
except Exception:  # pragma: no cover
    HAVE_IRBEM = False

# IGRF-14 (2025.0) dipole terms, nT; used only by the no-SpacePy fallback.
_G10, _G11, _H11 = -29350.0, -1410.3, 4545.5


def _dipole_axis():
    B0 = np.sqrt(_G10 ** 2 + _G11 ** 2 + _H11 ** 2)
    # unit vector of the dipole moment direction (points to geomagnetic south pole)
    m = np.array([_G11, _H11, _G10]) / B0
    return -m, B0  # north geomagnetic pole direction, B0 in nT


def dipole_L_BB0(alt_km, lat_deg, lon_deg):
    """Centered tilted dipole L, B/B0 and magnetic latitude (deg); the no-SpacePy fallback."""
    zhat, _ = _dipole_axis()
    r = (R_EARTH_KM + np.asarray(alt_km, float)) / R_EARTH_KM
    la, lo = np.radians(lat_deg), np.radians(lon_deg)
    x = np.stack([np.cos(la) * np.cos(lo), np.cos(la) * np.sin(lo), np.sin(la)], -1)
    sinlm = np.clip(x @ zhat, -1, 1)
    cos2 = 1 - sinlm ** 2
    L = r / np.maximum(cos2, 1e-9)
    bb0 = np.sqrt(1 + 3 * sinlm ** 2) / np.maximum(cos2, 1e-9) ** 3
    return L, bb0, np.degrees(np.arcsin(sinlm))


def _get_Lm_serial(ticks, coords):
    """IRBEM McIlwain L and field strengths for locally mirroring particles (IGRF, no external field),
    in this process.

    SpacePy otherwise starts a process pool for large inputs. Where processes are spawned (macOS,
    Windows) every worker re-imports the calling script, so a script without an
    ``if __name__ == '__main__'`` guard re-runs itself in each worker. The pool does not change the
    result and saves no time at our sizes, so we switch it off for the duration of the call.
    """
    import spacepy
    ncpus = spacepy.config.get('ncpus', 1)
    spacepy.config['ncpus'] = 1
    try:
        return _ib.get_Lm(ticks, coords, 90, extMag='0', intMag='IGRF')
    finally:
        spacepy.config['ncpus'] = ncpus


def L_BB0(alt_km, lat_deg, lon_deg, decimal_year=2025.0, use_irbem=True):
    """Return (L, B/B0, magnetic latitude[deg]) for geographic positions (arrays)."""
    alt = np.atleast_1d(np.asarray(alt_km, float))
    lat = np.atleast_1d(np.asarray(lat_deg, float)) * np.ones_like(alt)
    lon = np.atleast_1d(np.asarray(lon_deg, float)) * np.ones_like(alt)
    Ld, bd, mlat = dipole_L_BB0(alt, lat, lon)
    if not (use_irbem and HAVE_IRBEM):
        return Ld, bd, mlat
    # SpacePy 0.7's IRBEM carries IGRF-13 (definitive to 2020, secular variation to 2025);
    # later epochs are clamped to 2025.0 (the field changes ~0.1-0.2 %/yr, negligible here).
    decimal_year = min(max(decimal_year, 1900.0), IGRF_MAX_EPOCH)
    yr = int(decimal_year)
    iso = '%04d-%02d-01T00:00:00' % (yr, int((decimal_year - yr) * 12) + 1)
    n = len(alt)
    L = np.empty(n); bb0 = np.empty(n)
    chunk = 50000
    for i0 in range(0, n, chunk):
        sl = slice(i0, min(n, i0 + chunk))
        pts = np.c_[(R_EARTH_KM + alt[sl]) / R_EARTH_KM, lat[sl], lon[sl]]
        x = _spc.Coords(pts, 'GEO', 'sph', units=['Re', 'deg', 'deg'], use_irbem=True)
        t = _spt.Ticktock([iso] * len(pts), 'UTC')
        res = _get_Lm_serial(t, x)
        Lm = np.abs(res['Lm'].ravel())
        Bl, Bm = res['Blocal'].ravel(), res['Bmin'].ravel()
        bad = ~np.isfinite(Lm) | (Lm > 1e10) | (Bm <= 0)
        Lm[bad] = Ld[sl][bad]
        r = Bl / np.where(Bm > 0, Bm, np.nan)
        r[bad] = bd[sl][bad]
        L[sl], bb0[sl] = Lm, r
    return L, bb0, mlat


def cutoff_rigidity(L, kp=0.0, open_above_L5=True):
    """Vertical cutoff rigidity (GV) from McIlwain L: Stormer, 14.5 / L^2, with the cutoff latitude
    moved equatorward by 0.75 deg per Kp step, and no shielding above L = 5 if open_above_L5."""
    L = np.asarray(L, float)
    lam = np.arccos(np.sqrt(np.clip(1.0 / L, 0, 1)))  # invariant latitude
    lam = np.minimum(lam + np.radians(KP_DEG_PER_STEP * kp), np.radians(89.99))
    Rc = R0_STORMER_GV * np.cos(lam) ** 4
    Rc = np.where(L < 1.0, R0_STORMER_GV / np.maximum(L, 0.5) ** 2, Rc)  # L<1 occurs over SE Asia in IGRF
    if open_above_L5:
        Rc = np.where(L > 5.0, 0.0, Rc)
    return Rc


def transmission(R_GV, Rc_GV, sharpness=12.0):
    """Fraction of particles of rigidity R_GV that reach a point with vertical cutoff Rc_GV: the
    penumbra sigmoid 1 / (1 + (R/Rc)^-sharpness) of Cumani et al. (2019); 1 where Rc <= 0."""
    R = np.asarray(R_GV, float)
    with np.errstate(divide='ignore', over='ignore'):
        return np.where(Rc_GV <= 0, 1.0, 1.0 / (1.0 + (np.maximum(R, 1e-12) / np.maximum(Rc_GV, 1e-12)) ** -sharpness))


def earth_solid_angle(r_km):
    """Solid angle (sr) subtended by the Earth+atmosphere seen from geocentric distance r_km."""
    s = np.clip((R_EARTH_KM + H_ATM_KM) / np.asarray(r_km, float), 0, 1)
    return 2 * np.pi * (1 - np.sqrt(1 - s ** 2))


def open_sky_fraction(r_km):
    """Fraction of the sky not blocked by the Earth and its atmosphere at geocentric distance r_km."""
    return 1.0 - earth_solid_angle(r_km) / (4 * np.pi)


def magnetopause_r(theta_rad, Dp_nPa=2.0, Bz_nT=0.0):
    """Shue et al. (1997) magnetopause radius (Re) at angle theta from the Sun-Earth line."""
    if Bz_nT >= 0:
        r0 = (11.4 + 0.013 * Bz_nT) * Dp_nPa ** (-1 / 6.6)
    else:
        r0 = (11.4 + 0.14 * Bz_nT) * Dp_nPa ** (-1 / 6.6)
    a = (0.58 - 0.010 * Bz_nT) * (1 + 0.010 * Dp_nPa)
    return r0 * (2.0 / (1.0 + np.cos(theta_rad))) ** a
