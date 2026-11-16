"""Earth-atmosphere secondaries seen from orbit: albedo neutrons, albedo photons, and
splash/re-entrant protons, electrons, positrons.

Albedo neutrons: Kole, Pearce & Munoz Salinas (2015, Astropart. Phys. 62, 230; arXiv:1410.1364),
upward-moving component evaluated at h = 0 hPa (top of the simulated atmosphere, ~100 km), then
scaled to orbit by the inverse-square law prescribed in ECSS-E-ST-10-04C Annex I.5.
  A = b + d (h -> 0), b = 1.4e-2 + (1.4-0.9S)e-1 [1 - tanh(180 - 3.5 lam)],
  d = -8e-3 + (6.0-1.0S)e-3 [1 - tanh(180 - 4.4 lam)], lam = |magnetic latitude| in degrees,
  S = (phi - 250 MV)/859 MV; slopes alpha..delta at h=0: 0.445, 1.153, 0.50, 2.07, breaks at
  0.9, 15, 70 MeV; valid 8 keV - 1 GeV; units n cm^-2 s^-1 MeV^-1.
  CAVEAT: as published, the tanh terms make the latitude dependence a near-step at ~45-50 deg
  magnetic latitude (flat equatorward of ~44 deg).  This reproduces the model's equator and
  high-latitude anchor points but not a smooth cutoff dependence in between; flagged in output.

Albedo photons / reflected CXB / secondary p, e-, e+: formulas compiled by Cumani et al.
(2019, Exp. Astron. 47, 273; arXiv:1902.06944) from: Sazonov et al. (2007) [<1.85 MeV atmospheric
emission], Churazov et al. (2008) [reflected CXB albedo A(E)], Mizuno et al. (2004) [1.85-200 MeV
gamma and secondary charged particles, AMS-01 based], Abdo et al. (2009) [>200 MeV].
Secondary charged particle spectra are the Mizuno low-latitude (Rc >~ 10 GV) set; outside that
range they are held at the Rc = 10.4 GV values and flagged.
"""
import numpy as np
from .constants import R_EARTH_KM
from .geomag import earth_solid_angle
from . import photons

H_TOA_KM = 100.0

# ---------------------------------------------------------------- neutrons -----------

def kole_upward_toa(E_MeV, mlat_deg, phi_MV):
    """Kole et al. (2015) upward neutron flux at the top of the atmosphere (cm^-2 s^-1 MeV^-1)."""
    E = np.atleast_1d(np.asarray(E_MeV, float))
    lam = np.abs(np.atleast_1d(np.asarray(mlat_deg, float)))[:, None]
    S = (phi_MV - 250.0) / 859.0
    b = 1.4e-2 + (1.4 - 0.9 * S) * 1e-1 * (1 - np.tanh(180 - 3.5 * lam))
    d = -8.0e-3 + (6.0 - 1.0 * S) * 1e-3 * (1 - np.tanh(180 - 4.4 * lam))
    A = b + d
    al, be, ga, de = 0.445, 1.153, 0.50, 2.07   # slopes at h = 0
    B = A * 0.9 ** (-al + be)
    C = B * 15.0 ** (-be + ga)
    D = C * 70.0 ** (-ga + de)
    F = np.where(E < 0.9, A * E ** -al, np.where(E < 15, B * E ** -be, np.where(E < 70, C * E ** -ga, D * E ** -de)))
    F = np.where((E < 0.008) | (E > 1000.0), 0.0, F)
    return F


def albedo_neutrons_kole(E_MeV, alt_km, mlat_deg, phi_MV):
    """Kole et al. (2015) as published, ECSS inverse-square scaling (cm^-2 s^-1 MeV^-1)."""
    alt = np.atleast_1d(np.asarray(alt_km, float))
    s = ((R_EARTH_KM + H_TOA_KM) / (R_EARTH_KM + alt)) ** 2
    return kole_upward_toa(E_MeV, mlat_deg, phi_MV) * s[:, None]


# ---- measurement-anchored model (default) ---------------------------------------------------
# Spectral shape: Kole et al. (2015) upward spectrum at h -> 0 (lambda-independent slopes),
# extended below 8 keV as dN/dE ~ 1/E (slowing-down spectrum) to 1 eV.  Its 1-10 MeV fraction
# of the 0.01-10 MeV flux (0.52) matches OGO-6 (0.50-0.54; Jenkins et al. 1971).
# Cutoff and solar-cycle dependence: neutron production taken proportional to the yield integral
#   P(Rc, phi) = sum_{H,He} A * Int_{R > Rc} J(E; phi) (E/GeV)^kappa dE,
# with J the force-field GCR spectra of this package; kappa fitted so that P(12 GV)/P(0.3 GV)
# equals the OGO-6 1-10 MeV ratio 0.035/0.28 = 0.125 (Jenkins et al. 1971, JGR 76, 7470; June-Sep
# 1969, phi ~ 840 MV).  Normalization: 0.28 n cm^-2 s^-1 (1-10 MeV) at Rc <= 0.3 GV, phi = 839 MV.
# Cross-checks (see validation): Salyut-6 1975-80 (0.06 / 0.43 / 0.58 n cm^-2 s^-1 at 0/45/60 deg),
# COMPTEL factor 3.7 between 4.5 and 15.5 GV (Morris et al. 1995; includes local production).
OGO6_REF = dict(Rc_hi=12.0, Rc_lo=0.3, ratio=0.035 / 0.28, flux_1_10=0.28, phi=839.0)
_YE = np.logspace(0, 6, 1500)   # MeV/n
_kappa = None
_cum_cache = {}


def _yield_cum(phi, kappa):
    """Cumulative yield integral from the top: returns (R_grid ascending, P(>R))."""
    from .constants import rigidity_GV, MASS_NUMBER
    from . import gcr
    Rg = np.logspace(-2, 3, 400)
    P = np.zeros_like(Rg)
    for Z in (1, 2):
        A = MASS_NUMBER[Z]
        R = rigidity_GV(_YE, Z, A)
        f = gcr.force_field(Z, _YE, phi) * A * (_YE / 1e3) ** kappa
        c = np.concatenate([[0], np.cumsum(0.5 * (f[1:] + f[:-1]) * np.diff(_YE))])
        tot = c[-1]
        P += tot - np.interp(Rg, R, c)          # integral over R > Rg
    return Rg, P


def yield_integral(Rc, phi):
    """Neutron-production yield integral P(Rc, phi) (arbitrary units) above cutoff rigidity Rc (GV)
    at modulation potential phi (MV); see the comment block above. The exponent kappa is solved
    once from the OGO-6 high/low cutoff ratio (Jenkins et al. 1971)."""
    global _kappa
    if _kappa is None:
        from scipy.optimize import brentq
        def f(k):
            Rg, P = _yield_cum(OGO6_REF['phi'], k)
            return np.interp(OGO6_REF['Rc_hi'], Rg, P) / np.interp(OGO6_REF['Rc_lo'], Rg, P) - OGO6_REF['ratio']
        _kappa = brentq(f, 0.0, 1.0)
    key = round(float(phi), 1)
    if key not in _cum_cache:
        _cum_cache[key] = _yield_cum(phi, _kappa)
    Rg, P = _cum_cache[key]
    return np.interp(np.maximum(np.asarray(Rc, float), Rg[0]), Rg, P)


def neutron_shape(E_MeV):
    """Kole (2015) h=0 spectral shape with A = 1, plus a 1/E extension 1 eV - 8 keV."""
    E = np.atleast_1d(np.asarray(E_MeV, float))
    al, be, ga, de = 0.445, 1.153, 0.50, 2.07
    A = 1.0
    B = A * 0.9 ** (-al + be); C = B * 15.0 ** (-be + ga); D = C * 70.0 ** (-ga + de)
    F = np.where(E < 0.9, A * E ** -al, np.where(E < 15, B * E ** -be, np.where(E < 70, C * E ** -ga, D * E ** -de)))
    F = np.where(E < 0.008, A * 0.008 ** -al * (0.008 / E), F)
    return np.where((E < 1e-6) | (E > 1000.0), 0.0, F)


_SHAPE_1_10 = None


def disk_yield(mlat_deg, alt_km, phi_MV, kp=0.0, n_psi=16, n_beta=24):
    """Yield integral averaged over the Earth disk visible from (|magnetic latitude|, altitude):
    each surface element weighted by the solid angle it subtends (isotropic upward radiance),
    surface cutoff from a dipole, Rc = 14.5 cos^4(lambda) with the Kp shift of geomag."""
    from .geomag import cutoff_rigidity
    ml = np.radians(np.atleast_1d(np.asarray(mlat_deg, float)))
    alt = np.atleast_1d(np.asarray(alt_km, float)) * np.ones_like(ml)
    R = R_EARTH_KM + H_TOA_KM
    out = np.empty_like(ml)
    for k, (lam, h) in enumerate(zip(ml, alt)):
        key = (round(float(np.degrees(lam)) * 4) / 4, round(float(h) / 25) * 25, round(float(phi_MV), 1), float(kp))
        if key in _DISK_CACHE:
            out[k] = _DISK_CACHE[key]; continue
        r = R_EARTH_KM + max(h, H_TOA_KM + 1.0)
        pmax = np.arccos(R / r)
        psi = (np.arange(n_psi) + 0.5) / n_psi * pmax
        beta = (np.arange(n_beta) + 0.5) / n_beta * 2 * np.pi
        P, B = np.meshgrid(psi, beta, indexing='ij')
        d2 = R * R + r * r - 2 * R * r * np.cos(P)
        cos_e = (r * np.cos(P) - R) / np.sqrt(d2)
        w = np.sin(P) * np.maximum(cos_e, 0) / d2
        sl = np.clip(np.sin(lam) * np.cos(P) + np.cos(lam) * np.sin(P) * np.cos(B), -1, 1)
        Lsurf = 1.0 / np.maximum(1 - sl ** 2, 1e-6)
        Y = yield_integral(cutoff_rigidity(Lsurf, kp, False), phi_MV)
        out[k] = _DISK_CACHE[key] = np.sum(w * Y) / np.sum(w)
    return out


_DISK_CACHE = {}


def albedo_neutrons_orbit(E_MeV, alt_km, mlat_deg, phi_MV, kp=0.0, model='ogo6'):
    """Albedo neutrons at a spacecraft: OGO-6-anchored leakage averaged over the visible disk,
    ECSS inverse-square scaling from 100 km. (cm^-2 s^-1 MeV^-1), shape (npos, nE)."""
    if model == 'kole2015':
        return albedo_neutrons_kole(E_MeV, alt_km, mlat_deg, phi_MV)
    global _SHAPE_1_10
    if _SHAPE_1_10 is None:
        Eg = np.logspace(0, 1, 400)
        _SHAPE_1_10 = np.trapezoid(neutron_shape(Eg), Eg)
    alt = np.atleast_1d(np.asarray(alt_km, float))
    Yd = disk_yield(np.abs(mlat_deg), alt, phi_MV, kp)
    norm = OGO6_REF['flux_1_10'] * Yd / yield_integral(OGO6_REF['Rc_lo'], OGO6_REF['phi'])
    s = ((R_EARTH_KM + H_TOA_KM) / (R_EARTH_KM + alt)) ** 2
    return (norm * s)[:, None] * neutron_shape(E_MeV)[None, :] / _SHAPE_1_10


def albedo_neutrons(E_MeV, alt_km, Rc_GV, phi_MV, model='ogo6', mlat_deg=None):
    """Albedo neutron omni flux at altitude (cm^-2 s^-1 MeV^-1), ECSS inverse-square from 100 km."""
    if model == 'kole2015':
        return albedo_neutrons_kole(E_MeV, alt_km, mlat_deg, phi_MV)
    global _SHAPE_1_10
    if _SHAPE_1_10 is None:
        Eg = np.logspace(0, 1, 400)
        _SHAPE_1_10 = np.trapezoid(neutron_shape(Eg), Eg)
    alt = np.atleast_1d(np.asarray(alt_km, float))
    Rc = np.atleast_1d(np.asarray(Rc_GV, float)) * np.ones_like(alt)
    norm = OGO6_REF['flux_1_10'] * yield_integral(Rc, phi_MV) / yield_integral(OGO6_REF['Rc_lo'], OGO6_REF['phi'])
    s = ((R_EARTH_KM + H_TOA_KM) / (R_EARTH_KM + alt)) ** 2
    return (norm * s)[:, None] * neutron_shape(E_MeV)[None, :] / _SHAPE_1_10

# ---------------------------------------------------------------- photons ------------

def _disk_integral(r_km, mu_weight, n=64):
    """Integrate an intensity pattern I(mu) over the Earth disk seen from r. mu = cos(emission
    zenith angle at the surface). Returns integral of weight(mu) dOmega (sr)."""
    R = R_EARTH_KM + H_TOA_KM
    amax = np.arcsin(np.clip(R / r_km, 0, 1))
    a = np.linspace(0, amax, n)
    sinpsi = np.clip(r_km / R * np.sin(a), 0, 1)
    mu = np.sqrt(1 - sinpsi ** 2)
    return np.trapezoid(2 * np.pi * np.sin(a) * mu_weight(mu), a)


def albedo_photons(E_MeV, alt_km, Rc_GV, phi_MV):
    """Omni photon flux from the Earth (cm^-2 s^-1 MeV^-1), shape (npos, nE)."""
    E = np.atleast_1d(np.asarray(E_MeV, float))
    alt = np.atleast_1d(np.asarray(alt_km, float))
    Rc = np.maximum(np.atleast_1d(np.asarray(Rc_GV, float)) * np.ones_like(alt), 0.5)
    phi = phi_MV / 1e3
    out = np.zeros((len(alt), len(E)))
    Ek = E * 1e3
    for i, (h, rc) in enumerate(zip(alt, Rc)):
        r = R_EARTH_KM + h
        Om = earth_solid_angle(r)
        # (1) Sazonov et al. 2007 atmospheric hard X-ray emission, angular pattern 3mu(1+mu)/(5pi)
        Ftot = 1.47 * 0.0178 / ((phi / 2.8) ** 0.4 + (phi / 2.8) ** 1.5) / \
            np.sqrt(1 + (rc / (1.3 * phi ** 0.25 * (1 + 2.5 * phi ** 0.4))) ** 2)   # keV^-1 cm^-2 s^-1
        ang = _disk_integral(r, lambda mu: 3 * mu * (1 + mu) / (5 * np.pi))
        saz = Ftot * ang / ((Ek / 44.0) ** -5 + (Ek / 44.0) ** 1.4)          # per keV
        # (2) reflected CXB (Churazov et al. 2008 albedo)
        A = (1.22 / ((Ek / 28.5) ** -2.54 + (Ek / 51.3) ** 1.57 - 0.37)
             * (2.93 + (Ek / 3.08) ** 4) / (1 + (Ek / 3.08) ** 4)
             * (0.123 + (Ek / 91.83) ** 3.44) / (1 + (Ek / 91.83) ** 3.44))
        refl = photons.cxb_intensity(E) * 1e-3 * A * Om                      # per keV
        low = np.where(Ek < 1850.0, saz + refl, 0.0) * 1e3                   # -> per MeV
        # (3) Mizuno et al. 2004 (SAS-2 based), per m^2 s sr MeV -> per cm^2 s sr MeV
        sc = (rc / 4.5) ** -1.13
        mid = np.where((E >= 1.85) & (E < 20), 1010.0 * E ** -1.34 * sc,
                       np.where((E >= 20) & (E < 200), 7290.0 * E ** -2.0 * sc, 0.0)) * 1e-4 * Om
        # (4) Fermi-LAT (Abdo et al. 2009) above 200 MeV, normalized to (3) at 200 MeV
        n200 = 7290.0 * 200.0 ** -2.0 * sc * 1e-4
        hiE = np.where(E >= 200, n200 * (E / 200.0) ** -2.8, 0.0) * Om
        out[i] = low + mid + hiE
    return out

# ---------------------------------------------------------------- secondary charged -----

def secondary_protons(E_MeV):
    """Mizuno et al. (2004) low-latitude secondary (splash+reentrant) protons,
    intensity cm^-2 s^-1 sr^-1 MeV^-1 (per Cumani et al. 2019 eqs.)."""
    E = np.atleast_1d(np.asarray(E_MeV, float))
    lo = 0.136 * (E / 100.0) ** -1
    hi = 0.123 * (E / 1000.0) ** -0.155 * np.exp(-(E / 510.0) ** 0.845)  # Mizuno cutoff-PL, exponent 1-a
    j = np.where(E < 100, lo, hi)
    return np.where(E < 1, 0, j) * 1e-4  # m^-2 -> cm^-2


def secondary_electrons(E_MeV, positron=False):
    """Mizuno et al. (2004) low-latitude secondary electrons (or positrons, 3.33 times as many),
    intensity cm^-2 s^-1 sr^-1 MeV^-1 (per Cumani et al. 2019 eqs.); zero below 1 MeV."""
    E = np.atleast_1d(np.asarray(E_MeV, float))
    j = np.where(E < 100, 0.3 * (E / 100.0) ** -1,
                 np.where(E < 3000, 0.3 * (E / 100.0) ** -2.2,
                          0.3 * (E / 100.0) ** -2.2 * (E / 3000.0) ** -4))
    j = np.where(E < 1, 0, j) * 1e-4
    return j * (3.33 if positron else 1.0)
