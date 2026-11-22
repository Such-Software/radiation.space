"""Galactic cosmic rays: LIS + force-field modulation, Z = 1..28 plus electrons.

Model chain
-----------
* Proton LIS: Vos & Potgieter (2015, ApJ 815:119), the LIS against which the Usoskin et al.
  (2017) modulation potential was calibrated (so phi values from that series are consistent).
* Z = 2..28 LIS (above 346 MeV/n; below, the Voyager 1 proton shape, Cummings et al. 2016):
  Badhwar-O'Neill 2014 boundary spectra (O'Neill, Golge & Slaba 2015,
  NASA/TP-2015-218569; Table 1 of the ICRC2015 description), form
      U0 = j0 * ((T+E0)/(TN+E0))^-gamma * (beta/betaN)^delta,  T in MeV/n, TN = 35 GeV/n,
  units m^-2 s^-1 sr^-1 (MeV/n)^-1 (verified against AMS-02 He at 72 GV).
* Electron LIS: Potgieter & Nndanganeni (2013, Astropart. Phys. 48, 25), Eq. 2.
* Modulation: force-field (Gleeson & Axford 1968) in the Usoskin et al. (2005) formalism,
  Phi_i = phi * Z_i/A_i.
* Modulation potential phi(t): Usoskin et al. (2017) monthly series (Table 2 to 2016, then the
  continuously updated Oulu series; see engine/scripts/build_phi_monthly.py), or user value.
* Radial dependence: phi(r) = phi0 * [1 - g (r - 1 AU)] (floored at 0 at the heliopause, 122 AU),
  with g calibrated so 1.7 GV protons show the PAMELA/Ulysses radial gradient of 2.7 %/AU
  (De Simone et al. 2011). This is an engineering approximation, not a transport solution.

Known limitations: force-field is a 1-parameter fit, not physics; it is least accurate below
~100 MeV/n and for electrons (charge-sign dependent drifts).  ACRs and Jovian electrons are
not included.
"""
import os
from datetime import datetime, timezone
import numpy as np
from .constants import M_P, M_U, M_E, MASS_NUMBER
from .orbit import decimal_year

_HERE = os.path.dirname(os.path.abspath(__file__))
_DATA = os.path.join(_HERE, 'data')

# BON14 LIS parameters (Z: gamma, delta, j0[m^-2 s^-1 sr^-1 (MeV/n)^-1 at 35 GeV/n])
BON14 = {
    1: (2.75, -2.82, 9.50e-4), 2: (2.80, -2.00, 4.53e-5), 3: (3.21, -0.69, 6.37e-8),
    4: (2.93, 1.50, 1.20e-7), 5: (3.00, -0.40, 2.40e-7), 6: (2.70, -2.00, 1.60e-6),
    7: (2.95, -0.60, 2.65e-7), 8: (2.73, -1.90, 1.50e-6), 9: (3.08, 0.40, 1.63e-8),
    10: (2.75, -1.60, 2.35e-7), 11: (2.73, -1.80, 4.60e-8), 12: (2.70, -2.40, 3.03e-7),
    13: (2.75, -1.40, 5.30e-8), 14: (2.65, -2.40, 2.65e-7), 15: (3.15, 2.00, 5.68e-9),
    16: (2.70, -1.00, 5.78e-8), 17: (3.13, 2.00, 5.99e-9), 18: (2.90, 0.60, 1.68e-8),
    19: (3.13, 0.80, 7.90e-9), 20: (2.75, -1.60, 3.23e-8), 21: (3.15, 0.40, 3.50e-9),
    22: (3.00, -0.50, 1.44e-8), 23: (3.00, -0.50, 7.14e-9), 24: (2.90, -1.00, 1.78e-8),
    25: (2.80, -1.00, 1.39e-8), 26: (2.60, -2.40, 2.00e-7), 27: (2.60, -2.50, 1.11e-9),
    28: (2.55, -2.40, 1.19e-8),
}
BON_E0 = 938.0        # MeV/n
BON_TN = 35000.0      # MeV/n
HELIOPAUSE_AU = 122.0

# ---------------------------------------------------------------- LIS -----------------

def lis_proton_vp2015(T_MeV):
    """Vos & Potgieter (2015) proton LIS; returns j in cm^-2 s^-1 sr^-1 MeV^-1."""
    T = np.asarray(T_MeV, float) / 1e3  # GeV
    g = 1.0 + T * 1e3 / M_P
    b2 = 1.0 - 1.0 / g ** 2
    j = 2.70 * T ** 1.12 / b2 * ((T + 0.67) / 1.67) ** -3.93   # m^-2 s^-1 sr^-1 MeV^-1
    return j * 1e-4


def lis_bon14(Z, T_MeVn):
    """BON14 boundary spectrum for nucleus Z; j in cm^-2 s^-1 sr^-1 (MeV/n)^-1."""
    gam, dlt, j0 = BON14[Z]
    T = np.asarray(T_MeVn, float)
    b = np.sqrt(1.0 - (BON_E0 / (T + BON_E0)) ** 2)
    bN = np.sqrt(1.0 - (BON_E0 / (BON_TN + BON_E0)) ** 2)
    U = j0 * ((T + BON_E0) / (BON_TN + BON_E0)) ** (-gam) * (b / bN) ** dlt
    return U * 1e-4


def lis_electron_pn2013(T_MeV):
    """Potgieter & Nndanganeni (2013) electron heliopause spectrum; cm^-2 s^-1 sr^-1 MeV^-1."""
    E = np.asarray(T_MeV, float) / 1e3  # GeV
    out = np.empty_like(E)
    lo = E <= 1.0
    hi = E > 10.0
    mid = ~lo & ~hi
    out[lo] = np.exp(-2.0 - 1.511 * np.log(E[lo]))
    Em = E[mid]
    out[mid] = (0.1349 - 6.6e-3 * Em + 15.49e-5 * Em ** 2) / (1 - 1.3187 * Em + 1.0810 * Em ** 2 + 0.2327 * Em ** 3)
    out[hi] = np.exp(-0.89 - 3.262 * np.log(E[hi]))
    return out * 1e-4  # m^-2 -> cm^-2


VOYAGER_T = 346.0     # MeV/n


def lis_nucleus(Z, T_MeVn):
    """LIS of nucleus Z = 2..28: BON14 at and above VOYAGER_T; below, the proton LIS shape scaled to
    meet BON14 there. Voyager 1 found H and He with the same energy dependence from 3 to 346 MeV/n
    and H/He = 12.2 +- 0.9 (Cummings et al. 2016); the match gives 11.4. BON14 is unconstrained
    there and overestimates He by up to x100 at 3 MeV/n. The same shape for Z > 2 is an assumption."""
    T = np.asarray(T_MeVn, float)
    lo = lis_proton_vp2015(T) * (lis_bon14(Z, VOYAGER_T) / lis_proton_vp2015(VOYAGER_T))
    return np.where(T >= VOYAGER_T, lis_bon14(Z, T), lo)


def lis(Z, T_MeVn):
    """Local interstellar spectrum, cm^-2 s^-1 sr^-1 (MeV/n)^-1: Vos & Potgieter (2015) for protons
    (Z=1), Potgieter & Nndanganeni (2013) for electrons (Z=-1), lis_nucleus for Z = 2..28."""
    if Z == 1:
        return lis_proton_vp2015(T_MeVn)
    if Z == -1:
        return lis_electron_pn2013(T_MeVn)
    return lis_nucleus(Z, T_MeVn)

# ---------------------------------------------------------------- modulation ----------

def force_field(Z, T_MeVn, phi_MV, A=None):
    """Force-field modulated intensity (cm^-2 s^-1 sr^-1 (MeV/n)^-1) for species Z.

    Z=-1 denotes electrons. phi_MV is the modulation potential at the point of interest.
    """
    T = np.asarray(T_MeVn, float)
    if Z == -1:
        Tr, Phi = M_E, phi_MV                      # |Z|/A -> energy loss = e*phi
    else:
        A = MASS_NUMBER[Z] if A is None else A
        Tr = M_P if Z == 1 else M_U                # rest energy per nucleon (MeV)
        Phi = phi_MV * Z / A
    Tl = T + Phi
    return lis(Z, Tl) * T * (T + 2 * Tr) / (Tl * (Tl + 2 * Tr))

# ---------------------------------------------------------------- phi(t), phi(r) --------

_PHI_TABLE = None


def _load_phi():
    """Usoskin et al. (2017) monthly modulation potential as an array of (decimal year, phi in MV)."""
    global _PHI_TABLE
    if _PHI_TABLE is None:
        rows = []
        with open(os.path.join(_DATA, 'phi_usoskin2017_monthly.csv')) as f:
            for line in f:
                if line.startswith('#') or line.startswith('year'):
                    continue
                p = line.strip().split(',')
                y = int(p[0])
                for m, v in enumerate(p[1:13]):
                    if v:
                        rows.append((y + (m + 0.5) / 12.0, float(v)))
        _PHI_TABLE = np.array(rows)
    return _PHI_TABLE


def phi_for_date(decimal_year, hold=False):
    """Usoskin et al. (2017) monthly phi (MV), interpolated linearly between the middles of months
    (a month's value sits at year + (month - 0.5) / 12).

    Raises before the table starts. Past its end it raises too, unless hold=True: then it returns
    the newest month's value, which is what a live estimate uses until the next month is
    published (phi_record reports how old that value is)."""
    tab = _load_phi()
    if decimal_year < tab[0, 0] - 0.05 or (not hold and decimal_year > tab[-1, 0] + 0.05):
        raise ValueError('Date outside the bundled phi table (%s). Pass phi_MV explicitly; '
                         'current values: https://cosmicrays.oulu.fi/phi/' % _phi_span())
    return float(np.interp(decimal_year, tab[:, 0], tab[:, 1]))


def _phi_span():
    """The months the table covers, as 'YYYY-MM to YYYY-MM'."""
    tab = _load_phi()
    month = lambda x: '%04d-%02d' % (int(x), int(round((x - int(x)) * 12 - 0.5)) + 1)
    return '%s to %s' % (month(tab[0, 0]), month(tab[-1, 0]))


def phi_record(when):
    """phi for a moment, with the month it comes from and its age.

    `when` is a datetime (naive is UTC). Returns dict(phi=MV, month='YYYY-MM', age_days=d): inside
    the table, phi_for_date at that moment, the calendar month of `when` (clamped to the table)
    and age 0; past the table's end, the newest month's value, that month, and the days from the
    end of that month to `when`. Raises before the table starts. Twin of phiForDate in
    model/src/gcr.js."""
    if when.tzinfo is None:
        when = when.replace(tzinfo=timezone.utc)
    phi = phi_for_date(decimal_year(when), hold=True)
    first, last = _phi_span().split(' to ')
    month = '%04d-%02d' % (when.year, when.month)
    month = min(max(month, first), last)
    ly, lm = int(last[:4]), int(last[5:])
    end = datetime(ly + lm // 12, lm % 12 + 1, 1, tzinfo=timezone.utc)
    age = max(0.0, (when - end).total_seconds() / 86400.0)
    return dict(phi=phi, month=month, age_days=age)


PHI_PRESETS = {
    # Usoskin et al. (2017) series values (MV)
    'solar_min_2009': 390.0,      # deepest minimum of the space age (2009 monthly minimum ~389)
    'solar_min_typical': 480.0,   # e.g. 1965, 1976-77, 1996-97 minima
    'moderate': 650.0,
    'solar_max_typical': 900.0,   # e.g. 1981, 2000-2003 maxima
    'solar_max_extreme': 1100.0,  # 1990-91 monthly peaks reach 1100-1360
}

# Radial gradient calibration: see the module docstring.  g (1/AU) is solved on first use.

def _calibrate_radial(phi0=450.0, R_ref=1.7, Gr=0.027):
    """Fractional decrease of phi per AU that gives protons of rigidity R_ref (GV) the measured
    radial intensity gradient Gr (per AU; De Simone et al. 2011) at phi0 (MV)."""
    from .constants import energy_from_rigidity
    T = energy_from_rigidity(R_ref, 1, 1)
    d = 5.0
    dlnJ_dphi = (np.log(force_field(1, T, phi0 + d)) - np.log(force_field(1, T, phi0 - d))) / (2 * d)
    dphi_dr = Gr / dlnJ_dphi     # MV per AU (negative: phi decreases outward)
    return -dphi_dr / phi0       # fractional decrease of phi per AU (positive)


RADIAL_G = None


def phi_at_r(phi_1AU, r_AU):
    """Modulation potential (MV) at heliocentric distance r_AU, from its 1 AU value: linear decrease
    calibrated to De Simone et al. (2011), tapering to zero at the heliopause (122 AU; Stone et al. 2013)."""
    global RADIAL_G
    if RADIAL_G is None:
        RADIAL_G = _calibrate_radial()
    f = 1.0 - RADIAL_G * (r_AU - 1.0)
    # beyond where the linear form would reach ~25 % of phi0, taper linearly to 0 at the heliopause
    r1 = 1.0 + 0.75 / RADIAL_G
    if r_AU > r1:
        f = 0.25 * max(0.0, (HELIOPAUSE_AU - r_AU) / (HELIOPAUSE_AU - r1))
    return phi_1AU * max(f, 0.0)


def gcr_intensity(Z, T_MeVn, phi_MV, r_AU=1.0):
    """Unshielded interplanetary GCR intensity at r (cm^-2 s^-1 sr^-1 (MeV/n)^-1)."""
    return force_field(Z, T_MeVn, phi_at_r(phi_MV, r_AU))
