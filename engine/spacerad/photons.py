"""Photon backgrounds: cosmic X-/gamma-ray background, solar continuum, solar flare soft X-rays.

* CXB 3 keV - 100 GeV: Gruber et al. (1999, ApJ 520, 124) analytic fit, isotropic.
  (INTEGRAL/Swift-BAT find ~8-10 % higher normalization near the 30 keV peak: Churazov et al.
  2007; Ajello et al. 2008.)
* Quiet-Sun continuum: Planck spectrum at T_eff = 5772 K for a disk of radius 695 700 km
  (IAU 2015 B3 nominal values; integrates to 1361 W m^-2 at 1 AU), scaled r^-2.  Real solar
  UV/EUV/X-ray deviates strongly from a blackbody below ~300 nm; use for photon counting in
  the IR-visible only.
* Flare soft X-ray: isothermal free-free continuum shape E^-1 exp(-E/kT) (Gaunt factor ~1),
  T from the Feldman et al. (1996) relation F_GOES = 3.5e-9 10^(0.185 T_MK) W m^-2 (quoted in
  Battaglia et al. 2005, A&A 439, 737), normalized so the 1-8 A (1.55-12.4 keV) energy flux
  equals the GOES class.  Soft X-ray line emission is not modeled (continuum only => ~x1.5-2
  uncertainty below 10 keV).
* Flare non-thermal hard X-rays (component 'flare_hxr'): peak-time power law
  I(e) = F35 (e/35 keV)^-g  [ph cm^-2 s^-1 keV^-1 at 1 AU] with the RHESSI scalings of Battaglia et al.
  (2005, A&A 439, 737) for 85 B-M flares: F_GOES = 1.8e-5 F35^0.83 W m^-2 and g = 3.0 F35^-0.13 (fit to
  all events); g clamped to [2.3, 6] outside the fitted range. Applied above
  15 keV (index 1.5 below, down to 3 keV); measured ~15-100 keV, extrapolated to 10 MeV.
* Flare gamma-ray lines (component 'flare_lines'), peak fluxes at 1 AU:
  2.223 MeV n-capture: F = 1.35 (F_SXR / erg cm^-2 s^-1)^3.02 ph cm^-2 s^-1 (fit to the RHESSI flares of
  Shih et al. 2009, ApJL 698, L152, in arXiv:2607.11716 Eq. 7; scatter ~x3-10);
  0.511 MeV annihilation: F = 0.65 F_2.223^1.22 (Vestrand et al. 1999 SMM/GRS, same paper Eq. 8);
  nuclear de-excitation total = F_2.223 / 0.4 (2.223/de-excitation ratio ~0.4 in nuclear-line flares,
  Share et al. 2025, arXiv:2412.19586), split approximately as SMM averages (Share & Murphy 1995):
  4.44 C 18 %, 6.13 O 16 %, 1.634 Ne 19 %, 1.369 Mg 13 %, 1.779 Si 10 %, 0.847 Fe 10 %, 0.45 alpha 15 %
  (the split is approximate). Lines are drawn as Gaussians with sigma = 3 % of E (the 50-per-decade
  grid; real 2.223 MeV width < 1 keV, de-excitation lines ~1-2 %); integrated fluxes are preserved.
Solar photons are a directed beam (not isotropic); their 'omni' value = on-axis flux.
"""
import numpy as np
from .constants import (T_SUN_K, R_SUN_KM, AU_KM, K_B_KEV, H_KEV_S, C_CM_S, KEV_TO_ERG)


def cxb_intensity(E_MeV):
    """Cosmic X-ray and gamma-ray background intensity, photons cm^-2 s^-1 sr^-1 MeV^-1, for
    3 keV - 100 GeV (zero outside); Gruber et al. (1999) fit."""
    E = np.atleast_1d(np.asarray(E_MeV, float)) * 1e3  # keV
    lo = 7.877 * E ** -0.29 * np.exp(-E / 41.13)
    x = E / 60.0
    hi = 0.0259 * x ** -5.5 + 0.504 * x ** -1.58 + 0.0288 * x ** -1.05
    EF = np.where(E < 60, lo, hi)              # keV keV^-1 cm^-2 s^-1 sr^-1
    j = EF / E * 1e3                           # photons per MeV
    return np.where((E < 3) | (E > 1e8), 0.0, j)


def solar_blackbody(E_MeV, r_AU=1.0):
    """Photon flux from the solar disk (cm^-2 s^-1 MeV^-1) at r_AU (no eclipse)."""
    E = np.atleast_1d(np.asarray(E_MeV, float)) * 1e3  # keV
    kT = K_B_KEV * T_SUN_K
    with np.errstate(over='ignore'):
        # spectral photon radiance  B_E = 2 E^2 / (h^3 c^2) / (exp(E/kT)-1)  [ph cm^-2 s^-1 sr^-1 keV^-1]
        Bn = 2 * E ** 2 / (H_KEV_S ** 3 * C_CM_S ** 2) / np.expm1(E / kT)
    dil = np.pi * (R_SUN_KM / (r_AU * AU_KM)) ** 2      # solid angle of the disk
    return np.nan_to_num(Bn * dil * 1e3)


def flare_temperature_MK(goes_wm2):
    """Flare plasma temperature (MK) for a GOES 1-8 A flux in W m^-2 (Feldman et al. 1996, as quoted
    in Battaglia et al. 2005, Eq. 1)."""
    return (np.log10(goes_wm2 / 3.5) + 9.0) / 0.185


def goes_flux(cls):
    """'X2.5' -> 2.5e-4 W m^-2."""
    s = cls.strip().upper()
    base = {'A': 1e-8, 'B': 1e-7, 'C': 1e-6, 'M': 1e-5, 'X': 1e-4}[s[0]]
    return base * float(s[1:] or 1.0)


def flare_xray(E_MeV, goes, r_AU=1.0, T_MK=None):
    """Isothermal continuum photon flux (cm^-2 s^-1 MeV^-1) for a GOES class (str or W m^-2)."""
    F = goes_flux(goes) if isinstance(goes, str) else float(goes)
    T = flare_temperature_MK(F) if T_MK is None else T_MK
    kT = K_B_KEV * T * 1e6
    E = np.atleast_1d(np.asarray(E_MeV, float)) * 1e3
    shape = lambda e: np.exp(-e / kT) / e
    eg = np.linspace(1.55, 12.4, 400)
    band_keV = np.trapezoid(eg * shape(eg), eg)              # keV cm^-2 s^-1 per unit norm
    norm = (F * 1e3 / KEV_TO_ERG) / band_keV                 # W m^-2 -> erg cm^-2 s^-1 -> keV
    return norm * shape(E) * 1e3 / r_AU ** 2                 # per MeV


FLARE_LINES = [  # (energy MeV, fraction of nuclear de-excitation total)
    (4.438, 0.18), (6.129, 0.16), (1.634, 0.19), (1.369, 0.13), (1.779, 0.10), (0.847, 0.10), (0.45, 0.15)]
LINE_SIGMA = 0.03


def battaglia_params(goes_wm2):
    """(F35 ph cm^-2 s^-1 keV^-1, photon index) at HXR peak."""
    F35 = (goes_wm2 / 1.8e-5) ** (1 / 0.83)
    g = 3.0 * F35 ** -0.13
    return F35, float(np.clip(g, 2.3, 6.0))


def flare_hxr(E_MeV, goes, r_AU=1.0):
    """Non-thermal bremsstrahlung, photons cm^-2 s^-1 MeV^-1."""
    F = goes_flux(goes) if isinstance(goes, str) else float(goes)
    F35, g = battaglia_params(F)
    e = np.atleast_1d(np.asarray(E_MeV, float)) * 1e3
    I = F35 * np.where(e >= 15.0, (e / 35.0) ** -g, (15.0 / 35.0) ** -g * (e / 15.0) ** -1.5)
    I = np.where((e < 3.0) | (e > 1e4), 0.0, I)
    return I * 1e3 / r_AU ** 2


def line_fluxes(goes):
    """Peak line fluxes at 1 AU, ph cm^-2 s^-1: dict energy_MeV -> flux."""
    F = goes_flux(goes) if isinstance(goes, str) else float(goes)
    f2223 = 1.35 * (F * 1e3) ** 3.02
    out = {2.223: f2223, 0.511: 0.65 * f2223 ** 1.22}
    nuc = f2223 / 0.4
    for e, fr in FLARE_LINES:
        out[e] = out.get(e, 0.0) + nuc * fr
    return out


def flare_lines(E_MeV, goes, r_AU=1.0):
    """Flare gamma-ray lines as Gaussians of fractional width LINE_SIGMA, photons cm^-2 s^-1 MeV^-1
    at r_AU; the integrated line fluxes are those of line_fluxes()."""
    E = np.atleast_1d(np.asarray(E_MeV, float))
    out = np.zeros_like(E)
    for e0, f in line_fluxes(goes).items():
        x = np.log(E / e0) / LINE_SIGMA
        out += f / (np.sqrt(2 * np.pi) * LINE_SIGMA * E) * np.exp(-0.5 * x * x)
    return out / r_AU ** 2
