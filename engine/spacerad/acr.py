"""Anomalous cosmic rays (ACRs): singly-charged interstellar pickup ions accelerated in the outer
heliosphere; dominate He, N, O, Ne at ~2-30 MeV/n near solar minimum.

Oxygen spectrum at 1 AU (reference epoch 1975-77, qA>0 minimum, phi = 516 MV on the Usoskin scale):
    j_O(E) = 3.452e-5 / (1 + (E/6 MeV/n)^3.594)   [cm^-2 s^-1 sr^-1 (MeV/n)^-1],  1-100 MeV/n
  fitted here to HELIOS E6 'far' (~1 AU) oxygen intensities 9-13 and 13-28 MeV/n
  (Marquardt et al. 2018, A&A 610, A42, Table 1) after subtracting this package's GCR O at the
  same phi.  Below ~9 MeV/n the flattening at 6 MeV/n is an assumption (the 1 AU peak lies at a
  few MeV/n; Leske et al. 2007 ICRC; Reames 1999 ApJ 518, 473 describe a flat-to-gently-rising
  spectrum below ~8 MeV/amu).  The 1975-77 level equals the 2018-21 (SC24/25) level within errors
  (Rankin et al. 2022, arXiv:2110.03601).
Other elements: Reames (1999) Table 1 ACR abundances at ~5 MeV/amu, O = 1000:
    He 5000, N 120, Ne 70, Ar 4.2, Si 1.7, Mg 1.2, S 0.6 (C < 10: omitted).  Applied as constant
  ratios at equal MeV/n (ignores species-dependent modulation; adequate within ~x2).
Solar-cycle dependence: ACR O scales as the neutron-monitor rate to the ~25th power (Leske et al.
  2005, ICRC 29), with NM rate N = 2.49e5/(phi + 1597 MV) (Usoskin et al. 2017, Eq. 4), giving
  x~100 (phi 950) to x~450 (phi 1100) suppression, consistent with CREME96's "factor ~500 between
  solar minimum and maximum" (Tylka et al. 1997).  Capped at the 1975-77 level for phi < 516 MV
  (2009's record GCR minimum did not produce record ACRs; Leske et al. 2013).
Radial dependence (piecewise gradients, %/AU): 49 inside 1 AU (Rankin et al. 2022; Marquardt et al.
  2018), 35 for 1-5 AU (between 25, qA>0, Webber 1977 / Marsden 1999 and ~50, qA<0, Cummings
  2009), 13 for 5-15 AU (Webber et al. 1977/1981), 4 beyond 15 AU (Cummings et al. 1987 report a
  ~4x smaller gradient at 21-39 AU), stopped at 90 AU.
Charge state: singly ionized below 20 MeV/n, multiply charged above (SAMPEX; Tylka et al. 1997).
  Used for geomagnetic transmission (Q=1 rigidity is A times larger than for a bare proton per
  nucleon, so ACRs reach far deeper into the magnetosphere than GCRs).  Geomagnetically trapped
  ACRs are not modeled here (as in CREME96); see trapped.trapped_acr.
"""
import numpy as np
from .constants import M_U
from .gcr import HELIOPAUSE_AU

ACR_RATIO = {2: 5.0, 7: 0.12, 8: 1.0, 10: 0.07, 12: 0.0012, 14: 0.0017, 16: 0.0006, 18: 0.0042}
K_O, EB, S = 3.452e-5, 6.0, 3.594
PHI_REF = 516.0
NM_B = 1597.0
Q1_MAX_MEVN = 20.0
GRAD = [(1.0, 0.49), (5.0, 0.35), (15.0, 0.13), (90.0, 0.04)]   # (outer edge AU, gradient /AU)


def solar_factor(phi_MV):
    """Solar-cycle scaling of the ACR intensity relative to the 1975-77 reference (phi = 516 MV):
    (neutron-monitor rate)^25 (Leske et al. 2005; Usoskin et al. 2017, Eq. 4), capped at 1."""
    return min(1.0, ((PHI_REF + NM_B) / (phi_MV + NM_B)) ** 25)


def radial_factor(r_AU):
    """Radial scaling relative to 1 AU: exp(integral of the gradient G dr) from 1 AU to r_AU, with
    the piecewise gradients of GRAD (negative integral inside 1 AU); constant from 90 AU, zero beyond the heliopause."""
    r = float(r_AU)
    if r >= HELIOPAUSE_AU:   # accelerated inside the heliosphere; gone beyond it (Stone et al. 2013)
        return 0.0
    if r < 1.0:
        return float(np.exp(-0.49 * (1.0 - r)))
    lnf, r0 = 0.0, 1.0
    for edge, g in GRAD[1:]:
        hi = min(r, edge)
        if hi > r0:
            lnf += g * (hi - r0)
            r0 = hi
    return float(np.exp(lnf))


def intensity(Z, E_MeVn, phi_MV, r_AU=1.0):
    """ACR intensity of element Z, cm^-2 s^-1 sr^-1 (MeV/n)^-1, for 1-100 MeV/n (zero outside):
    oxygen fit to HELIOS E6 (Marquardt et al. 2018) times the Reames (1999) abundance ratio."""
    if Z not in ACR_RATIO:
        return np.zeros_like(np.asarray(E_MeVn, float))
    E = np.asarray(E_MeVn, float)
    j = K_O / (1.0 + (E / EB) ** S)
    j = np.where((E < 1.0) | (E > 100.0), 0.0, j)
    return j * ACR_RATIO[Z] * solar_factor(phi_MV) * radial_factor(r_AU)


def rigidity(Z, A, E_MeVn):
    """Rigidity (GV) with charge Q=1 below 20 MeV/n, fully stripped above."""
    E = np.asarray(E_MeVn, float)
    pc = np.sqrt(E * (E + 2 * M_U)) * A * 1e-3     # GeV/c per ion
    return np.where(E < Q1_MAX_MEVN, pc / 1.0, pc / Z)
