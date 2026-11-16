"""Solar-flare neutrons (event option).

Emission spectrum at the Sun, neutrons sr^-1 MeV^-1 (Chupp 1990, derived for the 1982 June 3 flare;
as quoted by Bieber et al. 2005, GRL 32, L03S02, Eq. 1):
    Q(E) = 1.293e30 E^(3/8) exp[-(E/0.016 MeV)^(1/4)]
  * integral above 50 MeV = 1.7e29 sr^-1, consistent with the ~2.2e29 sr^-1 implied by Dunphy et al.
    (as reported in Chupp 1998, NTRS 19990028009: 1991 June 11 upper limit 2.2e28 sr^-1 ">10x less than 1982 June 3");
  * 2003 October 28 (X17): 0.93 x this spectrum (Bieber et al. 2005);
  * measured range ~50-1000 MeV; below ~50 MeV it is an extrapolation.
Transport to distance r: fluence = Q / r^2 x exp(-t/(gamma tau)), t = r/(beta c), tau = 878.4 s
  (PDG 2024 neutron lifetime). Neutrons reach only the sunward hemisphere (Earth shadow applied).
Flux modes: 'fluence' (cm^-2 MeV^-1), 'peak' = fluence / 600 s (1982 June 3: 65 s impulsive phase
  followed by >1000 s extended emission; Forrest et al. 1986), 'average' = fluence / duration.
  All energies are shown simultaneously; in reality they arrive spread over ~0.15-3 h (velocity
  dispersion), so 'peak' over-states the instantaneous breadth of the spectrum.
"""
import numpy as np
from .constants import M_N

TAU_N = 878.4
C_CM_S = 2.99792458e10
AU_CM = 1.495978707e13
PRESETS = {'1982jun03': 1.0, '2003oct28': 0.93}
PEAK_DURATION_S = 600.0


def emission(E_MeV):
    """Neutron emission spectrum at the Sun for the 1982 June 3 flare, neutrons sr^-1 MeV^-1
    (Chupp 1990, as given in Bieber et al. 2005, Eq. 1); zero outside 1 MeV - 10 GeV."""
    E = np.asarray(E_MeV, float)
    q = 1.293e30 * E ** 0.375 * np.exp(-(E / 0.016) ** 0.25)
    return np.where((E < 1.0) | (E > 1e4), 0.0, q)


def survival(E_MeV, r_AU):
    """Fraction of neutrons of kinetic energy E_MeV that survive the flight to r_AU without decaying
    (mean lifetime 878.4 s, time-dilated)."""
    E = np.asarray(E_MeV, float)
    g = 1 + E / M_N
    b = np.sqrt(1 - 1 / g ** 2)
    t = r_AU * AU_CM / (b * C_CM_S)
    return np.exp(-t / (g * TAU_N))


def scale_of(preset):
    """Scale factor on the Chupp (1990) spectrum: a key of PRESETS, a number, or None (no neutrons)."""
    if preset is None:
        return 0.0
    if isinstance(preset, (int, float)):
        return float(preset)
    return PRESETS[preset]


def spectrum(E_MeV, preset='1982jun03', r_AU=1.0, mode='peak', duration_h=None):
    """Neutron spectrum at r_AU: cm^-2 s^-1 MeV^-1 (or cm^-2 MeV^-1 for mode='fluence')."""
    s = scale_of(preset)
    F = s * emission(E_MeV) / (r_AU * AU_CM) ** 2 * survival(E_MeV, r_AU)
    if mode == 'fluence':
        return F
    if mode == 'average':
        return F / ((duration_h or 24.0) * 3600.0)
    return F / PEAK_DURATION_S
