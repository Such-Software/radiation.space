"""Solar energetic particles: reference-event proton spectra, heavy ions, radial scaling.

Proton spectra
* Band-function fits to event-integrated, omnidirectional integral fluence in rigidity
  (Tylka & Dietrich 2009 method; parameters as tabulated in Hu & Semones 2022, J. Space Weather
  Space Clim. 12, swsc210063, Table A.1).  Events with separate prompt/ESP fits are summed.
      J(>R) = J0 R^-g1 exp(-R/R0)                         R <= (g2-g1) R0
            = J0 R^-g2 [(g2-g1)R0]^(g2-g1) exp(g1-g2)     R >  (g2-g1) R0     [cm^-2, R in GV]
  The text of that table lost the minus signs of its exponents in extraction, so every value was
  checked on 2026-12-11 against the primary table, Raukunen et al. (2018), J. Space Weather Space
  Clim. 8, A04, Table 2: J0, g1, g2 and R0 are as printed there (R0 = 3.66 GV for the first 75
  minutes of GLE42 included). The check found one sign we had wrong: g1 of the second GLE42
  component is -0.11, not 0.11 (also -0.109 in Pak & Cucinotta 2024, arXiv:2405.00143, Table 1).
  The parameters are therefore the published ones, and the comparison with the GOES >10 and
  >30 MeV fluences of the same events (see validation) is independent of them.
* August 1972: tabulated integral fluences (>1..>60 MeV from data, >100 MeV King 1974) as
  given in J. Space Weather Space Clim. (2014) swsc130038 Table 1; King (1974) exponential
  J(>E) = 7.9e9 exp((30-E)/26.5) used above 100 MeV.
* Peak flux: the fluence spectrum shape is scaled to the observed GOES >10 MeV peak (pfu) from
  the Caltech/SAMPEX "Top 30 SEP events of cycle 23" list (Cane et al. 2006 data), or for
  Aug 1972 to the ECSS-E-ST-10-04C I.2.4.2 statement (>1e6 cm^-2 s^-1 above 10 MeV).
  This ignores spectral evolution during the event (peak spectra are usually harder at high E).

Heavy ions: gradual-event average abundances at equal energy/nucleon relative to O
(Reames 2014, Solar Phys. 289:977, Table 1; H from Reames 1995a column), applied to the proton
spectrum at the same MeV/n.  Unlisted elements are omitted.

Radial scaling (ECSS-E-ST-10-04C 9.2.2d): fluence x r^-2 for r < 1 AU, x1 for r > 1 AU.
Peak flux: r^-2.7 inside 1 AU (Lario et al. 2006, 4-13 MeV; ~r^-1.9 at 27-37 MeV), x1 outside
(conservative, mirrors ECSS).  User-overridable.

Measured spectra (mode='rate'): in place of a reference-event key, a dict gives the
omnidirectional integral intensity J(>E) of protons at 1 AU in cm^-2 s^-1, for example fitted to
the GOES integral channels as 4 pi (I - B):
    {'kind': 'band', 'band': [J0, g1, g2, R0]}       the Band function above, J0 in cm^-2 s^-1
    {'kind': 'table', 'table': [[E, J], ...], 'tail': Ef}
        J(>E) at ascending E (MeV), log-log interpolated; above the last point
        J(>E) = J_n exp(-(E - E_n) / Ef), the exponential form of King (1974), with Ef (MeV)
        fitted to the top two points when 'tail' is absent or None.
Below the first point of a table there is no flux (the spectrum is not extended below the lowest
measured threshold). The rate scales as r^-2.7 inside 1 AU, like the peak flux, and is held
outside. Twin of the 'rate' mode of model/src/sep.js.
"""
import numpy as np
from .constants import rigidity_GV

# Validity floor: Band fits are constrained from ~10 MeV upward (Tylka & Dietrich 2009); below
# 10 MeV they are extrapolations, and below ~1 MeV SEP spectra roll over (transport, wave
# trapping), so nothing is returned below E_MIN.
E_MIN = 1.0   # MeV (MeV/n for ions)
E_MAX = 2.0e4

# name: list of (J0 [cm^-2], g1, g2, R0 [GV]) components ; peak_pfu ; label
EVENTS = {
    'sep1989_sep29': dict(band=[(1.80e5, 2.06, 2.63, 3.66), (2.03e10, -0.11, 4.58, 9.45e-2)],
                          peak_pfu=None, label='GLE42 29 Sep 1989'),
    'sep1989_oct19': dict(band=[(1.22e9, 0.53, 5.81, 1.62e-1), (9.09e9, 0.91, 4.43, 8.44e-2)],
                          peak_pfu=None, label='GLE43 19 Oct 1989'),
    'sep2000_jul14': dict(band=[(2.94e9, 0.51, 7.46, 1.23e-1), (6.01e7, 3.24, 7.85, 2.26e-1)],
                          peak_pfu=2.40e4, label='GLE59 14 Jul 2000 (Bastille Day)'),
    'sep2001_nov04': dict(band=[(2.14e9, 0.24, 6.67, 9.34e-2), (4.78e8, 2.36, 11.2, 1.29e-1)],
                          peak_pfu=3.17e4, label='GLE62 4 Nov 2001'),
    'sep2003_oct28': dict(band=[(8.44e9, 0.01, 6.48, 8.88e-2), (1.12e8, 2.81, 8.92, 1.71e-1)],
                          peak_pfu=2.95e4, label='GLE65 28 Oct 2003 (Halloween)'),
    'sep2005_jan20': dict(band=[(3.80e8, 0.72, 5.78, 2.04e-1)],
                          peak_pfu=1.68e3, label='GLE69 20 Jan 2005 (hardest spectrum)'),
    'sep2006_dec13': dict(band=[(1.33e8, 1.05, 5.80, 1.77e-1)],
                          peak_pfu=6.98e2, label='GLE70 13 Dec 2006 (moderate)'),
    'sep1972_aug04': dict(table=[(1.0, 8.35e10), (10.0, 1.96e10), (30.0, 8.42e9), (60.0, 2.58e9),
                                 (100.0, 5.50e8)],
                          peak_pfu=1e6 / (4 * np.pi), label='Aug 1972 (King 1974; ECSS worst case 10-70 MeV)'),
}
# GLE42: R0 = 3.66 GV is as printed (the first 75 minutes: a weak, hard component).

# Reames (2014) Table 1 (O = 1000), H from Reames (1995a)
SEP_ABUND = {1: 1.57e6, 2: 47000.0, 6: 420.0, 7: 128.0, 8: 1000.0, 10: 157.0, 12: 178.0,
             14: 151.0, 16: 25.0, 18: 4.3, 20: 11.0, 26: 131.0}


def band_integral(R, J0, g1, g2, R0):
    """Band-function integral fluence J(>R), cm^-2, at rigidity R (GV); continuity form of
    Raukunen et al. (2018), Eq. 1, as used by Tylka & Dietrich (2009)."""
    R = np.asarray(R, float)
    Rb = (g2 - g1) * R0
    lo = J0 * R ** -g1 * np.exp(-R / R0)
    hi = J0 * R ** -g2 * Rb ** (g2 - g1) * np.exp(g1 - g2)
    return np.where(R <= Rb, lo, hi)


def check_measured(spec):
    """Validate a measured spectrum dict; return the tail e-folding energy (MeV) of a table, or None
    for a Band function. Raises ValueError on a malformed spectrum."""
    kind = spec.get('kind') if isinstance(spec, dict) else None
    if kind == 'band':
        b = spec.get('band')
        ok = (isinstance(b, (list, tuple)) and len(b) == 4 and all(np.isfinite(float(v)) for v in b)
              and b[0] >= 0 and b[3] > 0 and b[2] > b[1])
        if not ok:
            raise ValueError('SEP spectrum: band must be [J0 >= 0, g1, g2 > g1, R0 > 0]')
        return None
    if kind == 'table':
        t = np.asarray(spec.get('table'), float)
        if t.ndim != 2 or t.shape[0] < 2 or t.shape[1] != 2 or not np.all(np.isfinite(t)):
            raise ValueError('SEP spectrum: table must hold at least two [E, J] rows')
        if np.any(t <= 0) or np.any(np.diff(t[:, 0]) <= 0):
            raise ValueError('SEP spectrum: table energies must ascend and every J must be positive')
        tail = spec.get('tail')
        if tail is None:
            tail = (t[-1, 0] - t[-2, 0]) / np.log(t[-2, 1] / t[-1, 1])
        if not (np.isfinite(tail) and tail > 0):
            raise ValueError('SEP spectrum: the tail above the last point needs a positive e-folding energy')
        return float(tail)
    raise ValueError("SEP spectrum: kind must be 'band' or 'table'")


def measured_integral(spec, E_MeV):
    """Omnidirectional integral intensity J(>E) [cm^-2 s^-1] of a measured spectrum at 1 AU (NaN below
    a table's first point)."""
    tail = check_measured(spec)
    E = np.asarray(E_MeV, float)
    if spec['kind'] == 'band':
        return band_integral(rigidity_GV(E, 1, 1), *spec['band'])
    t = np.asarray(spec['table'], float)
    lE, lJ = np.log(t[:, 0]), np.log(t[:, 1])
    out = np.exp(np.interp(np.log(E), lE, lJ, left=np.nan, right=np.nan))
    return np.where(E > t[-1, 0], t[-1, 1] * np.exp(-(E - t[-1, 0]) / tail), out)


def integral_fluence(event, E_MeV):
    """Omnidirectional integral proton fluence F(>E) [cm^-2] at 1 AU; for a measured spectrum
    (a dict), its integral intensity [cm^-2 s^-1]."""
    if isinstance(event, dict):
        return measured_integral(event, E_MeV)
    ev = EVENTS[event]
    E = np.asarray(E_MeV, float)
    if 'band' in ev:
        R = rigidity_GV(E, 1, 1)
        return sum(band_integral(R, *c) for c in ev['band'])
    t = np.array(ev['table'])
    lE, lF = np.log(t[:, 0]), np.log(t[:, 1])
    out = np.exp(np.interp(np.log(E), lE, lF, left=np.nan, right=np.nan))
    hi = E > 100.0
    out = np.where(hi, 7.9e9 * np.exp((30.0 - E) / 26.5), out)
    return out


def differential_fluence(event, E_MeV):
    """-dF/dE [cm^-2 MeV^-1] by numerical derivative in log space."""
    E = np.asarray(E_MeV, float)
    h = 1e-3
    Fp, F0, Fm = (integral_fluence(event, E * (1 + h)), integral_fluence(event, E),
                  integral_fluence(event, E * (1 - h)))
    d = (Fm - Fp) / (2 * h * E)                       # central difference
    d = np.where(np.isnan(Fm), (F0 - Fp) / (h * E), d)  # one-sided at the ends of tabulated events
    d = np.where(np.isnan(Fp), (Fm - F0) / (h * E), d)
    return np.maximum(np.nan_to_num(d, nan=0.0), 0.0)


def proton_spectrum(event, E_MeV, mode='peak', duration_h=None, r_AU=1.0,
                    fluence_exp_in=-2.0, peak_exp_in=-2.7, exp_out=0.0):
    """SEP proton spectrum at heliocentric r.

    mode='fluence' -> differential fluence, cm^-2 MeV^-1 (omni)
    mode='average' -> fluence / duration_h, cm^-2 s^-1 MeV^-1 (omni)
    mode='peak'    -> fluence shape scaled to the >10 MeV peak, cm^-2 s^-1 MeV^-1 (omni)
    mode='rate'    -> a measured spectrum (event is a dict): -dJ/dE, cm^-2 s^-1 MeV^-1 (omni),
                      scaled with distance like the peak flux
    """
    measured = isinstance(event, dict)
    if measured != (mode == 'rate'):
        raise ValueError('mode="rate" takes a measured spectrum dict, and a measured spectrum needs mode="rate"')
    E = np.asarray(E_MeV, float)
    dF = np.where((E >= E_MIN) & (E <= E_MAX), differential_fluence(event, E), 0.0)
    if measured:
        out, k = dF, peak_exp_in
    elif mode == 'fluence':
        out, k = dF, fluence_exp_in
    elif mode == 'average':
        if not duration_h:
            raise ValueError('mode="average" needs duration_h')
        out, k = dF / (duration_h * 3600.0), fluence_exp_in
    elif mode == 'peak':
        ev = EVENTS[event]
        if ev['peak_pfu'] is None:
            raise ValueError('No observed peak flux bundled for %s; use mode="average"' % event)
        F10 = integral_fluence(event, 10.0)
        out, k = dF * (4 * np.pi * ev['peak_pfu'] / F10), peak_exp_in
    else:
        raise ValueError(mode)
    scale = r_AU ** k if r_AU < 1.0 else r_AU ** exp_out
    return out * scale


def ion_spectrum(Z, event, E_MeVn, **kw):
    """Heavy-ion SEP spectrum per MeV/n from the proton spectrum at equal MeV/n."""
    if Z not in SEP_ABUND:
        return np.zeros_like(np.asarray(E_MeVn, float))
    return proton_spectrum(event, E_MeVn, **kw) * SEP_ABUND[Z] / SEP_ABUND[1]
