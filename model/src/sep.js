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
 * Caveat that matters: the R0 exponents in our copy of the Hu & Semones table lost their minus
 * signs in text extraction. The values used here were chosen so that the model reproduces the
 * GOES >10 and >30 MeV fluences of the same events; see the validation results.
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
      [2.03e10, 0.11, 4.58, 9.45e-2],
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
 * Omnidirectional integral proton fluence of an event at 1 AU.
 * @param {string} ev key of {@link EVENTS}
 * @param {number} E threshold kinetic energy, MeV
 * @returns {number} fluence above E, cm^-2 (NaN outside the tabulated range of a table event)
 */
export function sepIntegral(ev, E) {
  const e = EVENTS[ev];
  if (e.band) {
    const R = rigidity(E, 1);
    return e.band.reduce((s, c) => s + bandInt(R, c), 0);
  }
  if (E > 100) return 7.9e9 * Math.exp((30 - E) / 26.5);
  const t = e.table,
    x = Math.log(E);
  for (let i = 0; i < t.length - 1; i++) {
    const a = Math.log(t[i][0]),
      b = Math.log(t[i + 1][0]);
    if (x >= a && x <= b)
      return Math.exp(Math.log(t[i][1]) + ((x - a) / (b - a)) * (Math.log(t[i + 1][1]) - Math.log(t[i][1])));
  }
  return NaN;
}

/** Differential fluence -dJ/dE (cm^-2 MeV^-1) by a centered numerical derivative. */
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
 * @param {string} ev key of {@link EVENTS}
 * @param {number} E kinetic energy, MeV (zero outside 1 MeV to 20 GeV)
 * @param {'peak'|'average'|'fluence'} mode peak flux, event average, or event fluence
 * @param {number} hours event duration for 'average', h
 * @param {number} r heliocentric distance, AU
 * @returns {number} cm^-2 s^-1 MeV^-1 ('fluence': cm^-2 MeV^-1); NaN for 'peak' without a recorded peak
 */
export function sepProton(ev, E, mode, hours, r) {
  if (E < 1 || E > 2e4) return 0;
  const e = EVENTS[ev];
  let v = sepDiff(ev, E),
    k;
  if (mode === 'fluence') k = -2;
  else if (mode === 'average') {
    v /= hours * 3600;
    k = -2;
  } else {
    if (!e.peak) return NaN;
    v *= (4 * Math.PI * e.peak) / sepIntegral(ev, 10);
    k = -2.7;
  }
  return v * (r < 1 ? Math.pow(r, k) : 1);
}
