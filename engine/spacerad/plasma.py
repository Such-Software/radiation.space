"""Low-energy plasma populations (eV-keV): solar wind and the GEO hot plasma.

* Solar wind at 1 AU (ECSS-E-ST-10-04C Table 8-2, means): V = 468 km/s, n_p = 8.7 cm^-3,
  T_p = 1.2e5 K, T_e = 1.0e5 K, n_alpha/n_p = 0.047; n ~ r^-2, T_e ~ r^-0.64 (ECSS 8.1.5);
  alpha temperature T_a = 1.94 T_p (median ratio, Wilson et al. 2018, ApJS 236, 41).
  Present only outside the magnetopause (Shue et al. 1997), and inside the termination shock:
  the Voyagers crossed it at 94 and 84 AU (Stone et al. 2005, 2008), the model uses 90 AU. The
  heliosheath and interstellar plasma beyond it are not modeled; both lie below a few keV.
* GEO plasma (inside magnetosphere, 5 < L < 10): ECSS-E-ST-10-04C Table 8-1 worst-case
  bi-Maxwellian: electrons 0.2 cm^-3 @ 0.4 keV + 1.2 cm^-3 @ 27.5 keV; ions (H+)
  0.6 cm^-3 @ 0.2 keV + 1.3 cm^-3 @ 28.0 keV.  This is a *design worst case* for surface
  charging, not a typical day.
Fluxes are omnidirectional, cm^-2 s^-1 MeV^-1.
"""
import numpy as np
from .constants import M_P, M_E, K_B_KEV

C_KM_S = 299792.458


def drifting_maxwellian_flux(E_MeV, n_cm3, kT_keV, V_kms, m_MeV):
    """Omni differential flux of an isotropic Maxwellian drifting at V (non-relativistic)."""
    E = np.atleast_1d(np.asarray(E_MeV, float))
    v = np.sqrt(2 * E / m_MeV) * C_KM_S * 1e5          # cm/s
    V = V_kms * 1e5
    kT = kT_keV * 1e-3                                  # MeV
    vth2 = 2 * kT / m_MeV * (C_KM_S * 1e5) ** 2         # 2kT/m in (cm/s)^2
    pref = n_cm3 * (np.pi * vth2) ** -1.5               # f normalization
    # flux per dE: F = v * f_angle-integrated * v^2 dv/dE ; dv/dE = c^2/(m v)
    if V <= 0:
        ang = 4 * np.pi * np.exp(-v ** 2 / vth2)
    else:
        x = 2 * v * V / vth2
        y = (v ** 2 + V ** 2) / vth2
        ang = 2 * np.pi * (vth2 / (2 * v * V)) * (np.exp(np.minimum(x - y, 700)) - np.exp(-x - y))
    dvdE = (C_KM_S * 1e5) ** 2 / (m_MeV * v)
    return pref * ang * v ** 3 * dvdE


TERMINATION_SHOCK_AU = 90.0


def solar_wind(E_MeV, r_AU=1.0):
    """Return dict species -> omni flux for solar-wind p, alpha (per MeV/n), e; zero beyond the termination shock."""
    if r_AU >= TERMINATION_SHOCK_AU:
        z = np.zeros_like(np.asarray(E_MeV, dtype=float))
        return {'H': z, 'He': z.copy(), 'e-': z.copy()}
    n = 8.7 / r_AU ** 2
    Tp = 1.2e5 * K_B_KEV
    Te = 1.0e5 * K_B_KEV * r_AU ** -0.64
    out = {
        'H': drifting_maxwellian_flux(E_MeV, n, Tp, 468.0, M_P),
        # alphas: per MeV/n -> use per-nucleon energy with m = M_P, T per nucleon = T_a/4
        'He': drifting_maxwellian_flux(E_MeV, 0.047 * n, 1.94 * Tp / 4.0, 468.0, M_P),
        'e-': drifting_maxwellian_flux(E_MeV, n * 1.094, Te, 468.0, M_E),
    }
    return out


GEO_WORST = {'e-': [(0.2, 0.4), (1.2, 27.5)], 'H': [(0.6, 0.2), (1.3, 28.0)]}


def geo_plasma(E_MeV, case='worst'):
    """ECSS-E-ST-10-04C Table 8-1 worst-case GEO plasma: dict species -> omni flux, cm^-2 s^-1 MeV^-1.
    `case` is reserved; only the worst case is available."""
    out = {}
    for sp, comps in GEO_WORST.items():
        m = M_E if sp == 'e-' else M_P
        out[sp] = sum(drifting_maxwellian_flux(E_MeV, n, T, 0.0, m) for n, T in comps)
    return out
