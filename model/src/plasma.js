/**
 * Low-energy plasma, eV to keV: the solar wind and the hot plasma at geostationary orbit.
 *
 *   - Solar wind at 1 AU, mean values from ECSS-E-ST-10-04C Table 8-2 [ref:ecss_e_st_10_04c]:
 *     468 km/s, 8.7 protons cm^-3, proton temperature 1.2e5 K, electron temperature 1.0e5 K,
 *     alpha to proton ratio 0.047. Density falls as r^-2 and electron temperature as r^-0.64
 *     (8.1.5). The alpha temperature is 1.94 times the proton temperature [ref:wilson_2018].
 *     The supersonic wind ends at the termination shock, which the Voyagers crossed at 94 and
 *     84 AU [ref:stone_2005] [ref:stone_2008]; beyond the model's 90 AU the slowed heliosheath
 *     plasma and, past the heliopause, the interstellar plasma are not modeled and the solar wind
 *     is zero. Both lie below a few keV and carry no dose.
 *   - Geostationary plasma: the ECSS worst-case bi-Maxwellian of Table 8-1. It is a design worst
 *     case for surface charging, not a typical day.
 */

import { C_KMS, K_B, M_P, M_E } from './constants.js';

/** Worst-case geostationary populations: rows of [density (cm^-3), temperature (keV)]. */
export const GEO_WORST = {
  'e-': [
    [0.2, 0.4],
    [1.2, 27.5],
  ],
  H: [
    [0.6, 0.2],
    [1.3, 28.0],
  ],
};

/**
 * Omnidirectional differential flux of an isotropic Maxwellian drifting at speed V
 * (non-relativistic).
 * @param {number} E kinetic energy, MeV
 * @param {number} n density, cm^-3
 * @param {number} kTkeV temperature, keV
 * @param {number} V bulk speed, km/s (0 for a plasma at rest)
 * @param {number} m rest mass, MeV
 * @returns {number} cm^-2 s^-1 MeV^-1
 */
export function dmax(E, n, kTkeV, V, m) {
  const c = C_KMS * 1e5,
    v = Math.sqrt((2 * E) / m) * c,
    Vc = V * 1e5;
  const vth2 = ((2 * kTkeV * 1e-3) / m) * c * c,
    pref = n * Math.pow(Math.PI * vth2, -1.5);
  let ang;
  if (Vc <= 0) ang = 4 * Math.PI * Math.exp((-v * v) / vth2);
  else {
    const x = (2 * v * Vc) / vth2,
      y = (v * v + Vc * Vc) / vth2;
    ang = 2 * Math.PI * (vth2 / (2 * v * Vc)) * (Math.exp(Math.min(x - y, 700)) - Math.exp(-x - y));
  }
  return pref * ang * v * v * v * ((c * c) / (m * v));
}

/** Model termination-shock distance (AU): the solar wind is modeled inside it only. */
export const TERMINATION_SHOCK = 90.0;

/** Solar-wind proton, alpha and electron fluxes (cm^-2 s^-1 MeV^-1) at energy E (MeV) and distance r (AU). */
export function solarWind(E, r) {
  if (r >= TERMINATION_SHOCK) return { H: 0, He: 0, 'e-': 0 };
  const n = 8.7 / (r * r),
    Tp = 1.2e5 * K_B,
    Te = 1.0e5 * K_B * Math.pow(r, -0.64);
  return {
    H: dmax(E, n, Tp, 468, M_P),
    He: dmax(E, 0.047 * n, (1.94 * Tp) / 4, 468, M_P),
    'e-': dmax(E, n * 1.094, Te, 468, M_E),
  };
}
