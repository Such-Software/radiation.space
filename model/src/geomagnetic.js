/**
 * Geomagnetic shielding: vertical cutoff rigidity, penumbral transmission and the Earth's shadow.
 *
 *   - Vertical cutoff: Stormer, Rc = 14.5 GV / L^2 in McIlwain L [ref:smart_shea_2009].
 *   - Storm-time weakening: the cutoff latitude moves equatorward by 0.75 degrees of invariant
 *     latitude per Kp step, the "as much as approximately three quarters of a degree" per Kp step
 *     of [ref:shea_smart_2015] (an upper bound there) taken here as the shift.
 *   - No shielding above L = 5: the ECSS-E-ST-10-04C convention [ref:ecss_e_st_10_04c], 9.2.4.
 *   - Penumbra: the smooth step 1 / (1 + (R/Rc)^-12), exponent 6 for electrons and positrons
 *     [ref:cumani_2019].
 *   - Shadow: the solid angle of the Earth plus a 100 km atmosphere is removed from the sky.
 *
 * Limits: expect 10 to 20 % in Rc against trajectory-traced grids. L itself comes precomputed
 * from the IGRF through IRBEM (see data/orbit_data.json); nothing here traces field lines.
 */

import { R_E } from './constants.js';

/**
 * Vertical cutoff rigidity.
 * @param {number} L McIlwain L, Earth radii
 * @param {number} kp planetary Kp index, 0..9
 * @param {boolean} openL5 when true, L > 5 is treated as unshielded
 * @returns {number} cutoff rigidity, GV (0 means no cutoff)
 */
export function cutoff(L, kp, openL5) {
  if (openL5 && L > 5) return 0;
  if (L < 1) return 14.5 / Math.pow(Math.max(L, 0.5), 2);
  let lam = Math.acos(Math.sqrt(Math.min(1 / L, 1)));
  lam = Math.min(lam + (0.75 * kp * Math.PI) / 180, (89.99 * Math.PI) / 180);
  return 14.5 * Math.pow(Math.cos(lam), 4);
}

/**
 * Fraction of particles of rigidity R (GV) that pass a cutoff Rc (GV). s sets the sharpness of
 * the penumbra: 12 for protons and ions, 6 for electrons and positrons.
 */
export const trans = (R, Rc, s = 12) => (Rc <= 0 ? 1 : 1 / (1 + Math.pow(Math.max(R, 1e-12) / Rc, -s)));

/** Solid angle (sr) of the Earth plus a 100 km atmosphere seen from geocentric distance rkm. */
export const earthOmega = (rkm) => {
  const s = Math.min(1, (R_E + 100) / rkm);
  return 2 * Math.PI * (1 - Math.sqrt(1 - s * s));
};

/** Fraction of the sky not blocked by the Earth at geocentric distance rkm. */
export const openSky = (rkm) => 1 - earthOmega(rkm) / (4 * Math.PI);
