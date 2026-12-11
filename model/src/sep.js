/**
 * Solar energetic particles: proton spectra of reference events, heavy ions and radial scaling.
 *
 * Proton spectra are Band functions fitted to event-integrated integral fluence in rigidity, the
 * method of Tylka & Dietrich (2009) [ref:tylka_dietrich_2009] [ref:band_1993], with parameters as
 * tabulated by Hu & Semones (2022) [ref:hu_semones_2022], Table A.1, in the continuity form of
 * Raukunen et al. (2018) [ref:raukunen_2018], Eq. 1:
 *
 *     J(>R) = J0 R^-g1 exp(-R/R0)                           R <= (g2 - g1) R0
 *           = J0 R^-g2 [(g2 - g1) R0]^(g2 - g1) exp(g1 - g2)  R >  (g2 - g1) R0     [cm^-2, R in GV]
 *
 * Events with separate prompt and shock-peak fits are summed.
 *
 * Our copy of the Hu & Semones table lost the minus signs of its exponents in text extraction, so
 * every value was checked against the primary table, Raukunen et al. (2018), Table 2
 * [ref:raukunen_2018]: the parameters here are as printed there, including g1 = -0.11 for the
 * second component of GLE42. The comparison with the GOES >10 and >30 MeV fluences of the same
 * events (the validation results) is therefore independent of them.
 *
 * August 1972 uses tabulated integral fluences and, above 100 MeV, the exponential of King (1974)
 * [ref:king_1974]: J(>E) = 7.9e9 exp((30 - E)/26.5) cm^-2.
 *
 * Peak flux: the fluence spectrum is rescaled to the observed GOES >10 MeV peak. This ignores
 * spectral evolution during the event; peak spectra are usually harder at high energy.
 *
 * Heavy ions: gradual-event abundances relative to oxygen at equal energy per nucleon
 * [ref:reames_2014], Table 1, applied to the proton spectrum.
 *
 * Radial scaling inside 1 AU: fluence as r^-2 [ref:ecss_e_st_10_04c] 9.2.2d, peak flux as r^-2.7
 * [ref:lario_2006]. Outside 1 AU both are held at the 1 AU value, which is conservative.
 *
 * Measured spectra ('rate' mode): instead of a reference event, a spectrum object gives the
 * omnidirectional integral intensity J(>E) of protons at 1 AU in cm^-2 s^-1, for example fitted to
 * the GOES integral channels as 4 pi (I - B):
 *
 *     { kind: 'band', band: [J0, g1, g2, R0] }     the Band function above, J0 in cm^-2 s^-1
 *     { kind: 'table', table: [[E, J], ...], tail } J(>E) at ascending E (MeV), log-log
 *                                                   interpolated; above the last point
 *                                                   J(>E) = J_n exp(-(E - E_n) / tail), the
 *                                                   exponential form of King (1974) [ref:king_1974],
 *                                                   with tail (MeV) fitted to the top two points
 *                                                   when it is not given
 *
 * Below the first point of a table there is no flux: the spectrum is not extended below the
 * lowest measured threshold. The rate scales as r^-2.7 inside 1 AU, as the peak flux does, and is
 * held outside.
 */

import { rigidity } from './kinematics.js';

/** Gradual-event SEP abundances by atomic number, on the scale O = 1000 [ref:reames_2014]. */
export const SEP_ABUND = {
  1: 1.57e6,
  2: 47000,
  6: 420,
  7: 128,
  8: 1000,
  10: 157,
  12: 178,
  14: 151,
  16: 25,
  18: 4.3,
  20: 11,
  26: 131,
};

/**
 * Reference events. `band` rows are [J0 (cm^-2), g1, g2, R0 (GV)]; `table` rows are
 * [E (MeV), J(>E) (cm^-2)]; `peak` is the observed >10 MeV peak intensity in
 * cm^-2 s^-1 sr^-1 (GOES proton flux units), or null when no peak is on record.
 */
export const EVENTS = {
  sep1989_sep29: {
    band: [
      [1.8e5, 2.06, 2.63, 3.66],
      [2.03e10, -0.11, 4.58, 9.45e-2],
    ],
    peak: null,
    label: 'GLE42 29 Sep 1989',
  },
  sep1989_oct19: {
    band: [
      [1.22e9, 0.53, 5.81, 1.62e-1],
      [9.09e9, 0.91, 4.43, 8.44e-2],
    ],
    peak: null,
    label: 'GLE43 19 Oct 1989',
  },
  sep2000_jul14: {
    band: [
      [2.94e9, 0.51, 7.46, 1.23e-1],
      [6.01e7, 3.24, 7.85, 2.26e-1],
    ],
    peak: 2.4e4,
    label: 'GLE59 14 Jul 2000 (Bastille Day)',
  },
  sep2001_nov04: {
    band: [
      [2.14e9, 0.24, 6.67, 9.34e-2],
      [4.78e8, 2.36, 11.2, 1.29e-1],
    ],
    peak: 3.17e4,
    label: 'GLE62 4 Nov 2001',
  },
  sep2003_oct28: {
    band: [
      [8.44e9, 0.01, 6.48, 8.88e-2],
      [1.12e8, 2.81, 8.92, 1.71e-1],
    ],
    peak: 2.95e4,
    label: 'GLE65 28 Oct 2003 (Halloween)',
  },
  sep2005_jan20: {
    band: [[3.8e8, 0.72, 5.78, 2.04e-1]],
    peak: 1.68e3,
    label: 'GLE69 20 Jan 2005 (hardest)',
  },
  sep2006_dec13: {
    band: [[1.33e8, 1.05, 5.8, 1.77e-1]],
    peak: 6.98e2,
    label: 'GLE70 13 Dec 2006 (moderate)',
  },
  sep1972_aug04: {
    table: [
      [1, 8.35e10],
      [10, 1.96e10],
      [30, 8.42e9],
      [60, 2.58e9],
      [100, 5.5e8],
    ],
    peak: 1e6 / (4 * Math.PI),
    label: 'Aug 1972 (King; ECSS worst case)',
  },
};

/** Band-function integral fluence J(>R) in cm^-2 for rigidity R (GV) and one parameter row. */
export function bandInt(R, [J0, g1, g2, R0]) {
  const Rb = (g2 - g1) * R0;
  return R <= Rb
    ? J0 * Math.pow(R, -g1) * Math.exp(-R / R0)
    : J0 * Math.pow(R, -g2) * Math.pow(Rb, g2 - g1) * Math.exp(g1 - g2);
}

/**
 * Check a measured spectrum object (see the module comment) and return the e-folding energy of its
 * tail (MeV) for a table, or null for a Band function. Throws on a malformed object.
 * @param {object} spec measured spectrum
 * @returns {?number}
 */
export function checkMeasured(spec) {
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);
  if (spec?.kind === 'band') {
    const b = spec.band;
    if (!Array.isArray(b) || b.length !== 4 || !b.every(fin) || b[0] < 0 || !(b[3] > 0) || !(b[2] > b[1]))
      throw new Error('SEP spectrum: band must be [J0 >= 0, g1, g2 > g1, R0 > 0]');
    return null;
  }
  if (spec?.kind === 'table') {
    const t = spec.table;
    if (!Array.isArray(t) || t.length < 2 || !t.every((r) => Array.isArray(r) && fin(r[0]) && fin(r[1])))
      throw new Error('SEP spectrum: table must hold at least two [E, J] rows');
    for (let i = 0; i < t.length; i++)
      if (!(t[i][0] > 0 && t[i][1] > 0) || (i && !(t[i][0] > t[i - 1][0])))
        throw new Error('SEP spectrum: table energies must ascend and every J must be positive');
    const n = t.length,
      tail =
        spec.tail != null ? spec.tail : (t[n - 1][0] - t[n - 2][0]) / Math.log(t[n - 2][1] / t[n - 1][1]);
    if (!fin(tail) || !(tail > 0))
      throw new Error('SEP spectrum: the tail above the last point needs a positive e-folding energy');
    return tail;
  }
  throw new Error("SEP spectrum: kind must be 'band' or 'table'");
}

/**
 * Integral intensity of a measured spectrum at 1 AU.
 * @param {object} spec measured spectrum (see the module comment)
 * @param {number} E threshold kinetic energy, MeV
 * @returns {number} omnidirectional intensity above E, cm^-2 s^-1 (NaN below a table's first point)
 */
export function measuredIntegral(spec, E) {
  const tail = checkMeasured(spec);
  if (spec.kind === 'band') return bandInt(rigidity(E, 1), spec.band);
  const t = spec.table,
    n = t.length;
  if (E > t[n - 1][0]) return t[n - 1][1] * Math.exp(-(E - t[n - 1][0]) / tail);
  return logLogTable(t, E);
}

/** Log-log interpolation in rows [x, y] at x; NaN outside the rows. */
function logLogTable(t, E) {
  const x = Math.log(E);
  for (let i = 0; i < t.length - 1; i++) {
    const a = Math.log(t[i][0]),
      b = Math.log(t[i + 1][0]);
    if (x >= a && x <= b)
      return Math.exp(Math.log(t[i][1]) + ((x - a) / (b - a)) * (Math.log(t[i + 1][1]) - Math.log(t[i][1])));
  }
  return NaN;
}

/**
 * Omnidirectional integral proton fluence of an event at 1 AU, or the integral intensity of a
 * measured spectrum.
 * @param {string|object} ev key of {@link EVENTS}, or a measured spectrum object
 * @param {number} E threshold kinetic energy, MeV
 * @returns {number} fluence above E, cm^-2 (a measured spectrum: intensity, cm^-2 s^-1); NaN
 *   outside the tabulated range of a table
 */
export function sepIntegral(ev, E) {
  if (typeof ev !== 'string') return measuredIntegral(ev, E);
  const e = EVENTS[ev];
  if (e.band) {
    const R = rigidity(E, 1);
    return e.band.reduce((s, c) => s + bandInt(R, c), 0);
  }
  if (E > 100) return 7.9e9 * Math.exp((30 - E) / 26.5);
  return logLogTable(e.table, E);
}

/**
 * Differential fluence -dJ/dE (cm^-2 MeV^-1) by a centered numerical derivative; for a measured
 * spectrum, the differential intensity (cm^-2 s^-1 MeV^-1).
 */
export function sepDiff(ev, E) {
  const h = 1e-3,
    Fm = sepIntegral(ev, E * (1 - h)),
    F0 = sepIntegral(ev, E),
    Fp = sepIntegral(ev, E * (1 + h));
  let d = (Fm - Fp) / (2 * h * E);
  if (isNaN(Fm)) d = (F0 - Fp) / (h * E);
  if (isNaN(Fp)) d = (Fm - F0) / (h * E);
  return isNaN(d) ? 0 : Math.max(d, 0);
}

/**
 * SEP proton spectrum at heliocentric distance r.
 * @param {string|object} ev key of {@link EVENTS}, or a measured spectrum object ('rate' mode)
 * @param {number} E kinetic energy, MeV (zero outside 1 MeV to 20 GeV)
 * @param {'peak'|'average'|'fluence'|'rate'} mode peak flux, event average or event fluence of a
 *   reference event; 'rate' for a measured spectrum
 * @param {number} hours event duration for 'average', h
 * @param {number} r heliocentric distance, AU
 * @returns {number} cm^-2 s^-1 MeV^-1 ('fluence': cm^-2 MeV^-1); NaN for 'peak' without a recorded peak
 */
export function sepProton(ev, E, mode, hours, r) {
  const measured = typeof ev !== 'string';
  if (measured !== (mode === 'rate'))
    throw new Error(
      "SEP: 'rate' mode takes a measured spectrum object, and a measured spectrum needs 'rate' mode",
    );
  if (E < 1 || E > 2e4) return 0;
  let v = sepDiff(ev, E),
    k;
  if (measured) k = -2.7;
  else if (mode === 'fluence') k = -2;
  else if (mode === 'average') {
    v /= hours * 3600;
    k = -2;
  } else {
    const e = EVENTS[ev];
    if (!e.peak) return NaN;
    v *= (4 * Math.PI * e.peak) / sepIntegral(ev, 10);
    k = -2.7;
  }
  return v * (r < 1 ? Math.pow(r, k) : 1);
}
