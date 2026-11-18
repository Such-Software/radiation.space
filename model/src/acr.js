/**
 * Anomalous cosmic rays (ACRs): interstellar pickup ions accelerated in the outer heliosphere.
 * They dominate He, N, O and Ne at roughly 2 to 30 MeV/n near solar minimum.
 *
 *   - Oxygen at 1 AU: j_O(E) = 3.452e-5 / (1 + (E / 6 MeV/n)^3.594) cm^-2 s^-1 sr^-1 (MeV/n)^-1,
 *     fitted to HELIOS E6 intensities at 9 to 13 and 13 to 28 MeV/n for 1975 to 1977
 *     [ref:marquardt_2018], Table 1, after subtracting our own GCR oxygen at the same phi.
 *     Below about 9 MeV/n the flattening is an assumption.
 *   - Other elements: constant ratios to oxygen at equal MeV/n [ref:reames_1999], Table 1.
 *   - Solar cycle: intensity scales as the neutron-monitor rate to the 25th power [ref:leske_2005],
 *     with the rate tied to phi by Usoskin et al. (2017), Eq. 4 [ref:usoskin_2017]. It is capped at
 *     the 1975 to 1977 level for deeper minima [ref:leske_2013] [ref:rankin_2022].
 *   - Radial gradients: 49, 35, 13 and 4 %/AU in four zones [ref:rankin_2022], Table 1.
 *   - Charge state: singly charged below 20 MeV/n, fully stripped above [ref:tylka_1997]. This sets
 *     the rigidity used for geomagnetic transmission, so ACRs reach deeper than GCRs.
 *
 * Trapped ACRs (N, O, Ne near L = 2) are scaled from the interplanetary oxygen spectrum
 * [ref:cummings_1993] [ref:leske_1999] [ref:selesnick_2000].
 *
 * Limits: about a factor 2 at solar minimum and 3 near maximum; zero outside 1 to 100 MeV/n.
 */

import { M_U, A_OF } from './constants.js';
import { HELIOPAUSE } from './gcr.js';

/** ACR abundance relative to oxygen by atomic number, at equal MeV/n [ref:reames_1999]. */
export const ACR_RATIO = {
  2: 5.0,
  7: 0.12,
  8: 1.0,
  10: 0.07,
  12: 0.0012,
  14: 0.0017,
  16: 0.0006,
  18: 0.0042,
};

/**
 * Oxygen fit: normalization ACR_K (cm^-2 s^-1 sr^-1 (MeV/n)^-1), break energy ACR_EB (MeV/n) and
 * index ACR_S; reference modulation ACR_PHIREF (MV, 1975 to 1977); NM_B is the offset (MV) in the
 * neutron-monitor relation N = A / (phi + NM_B) [ref:usoskin_2017].
 */
export const ACR_K = 3.452e-5,
  ACR_EB = 6.0,
  ACR_S = 3.594,
  ACR_PHIREF = 516.0,
  NM_B = 1597.0;

/** Radial gradient zones: [outer edge (AU), gradient (per AU)]. The first row applies inside 1 AU. */
export const ACR_GRAD = [
  [1.0, 0.49],
  [5.0, 0.35],
  [15.0, 0.13],
  [90.0, 0.04],
];

/**
 * Trapped ACR parameters: abundance relative to trapped oxygen, enhancement K over the
 * interplanetary intensity, and a Gaussian shell in L centered on L0 with width sig
 * [ref:leske_1999] [ref:selesnick_1995]. The altitude dependence is an assumption.
 */
export const TACR = { ratio: { 8: 1.0, 7: 0.06, 10: 0.035 }, K: 100, L0: 2.0, sig: 0.12 };

/** Solar-cycle factor (1 at or below ACR_PHIREF) for modulation potential phi (MV). */
export const acrSolar = (phi) => Math.min(1, Math.pow((ACR_PHIREF + NM_B) / (phi + NM_B), 25));

/** Radial factor relative to 1 AU: the exponential of the gradient integrated from 1 AU to r (AU). */
export function acrRadial(r) {
  // accelerated inside the heliosphere; Voyager 1 saw them vanish at the heliopause [ref:stone_2013]
  if (r >= HELIOPAUSE) return 0;
  if (r < 1) return Math.exp(-0.49 * (1 - r));
  let ln = 0,
    r0 = 1;
  for (let k = 1; k < ACR_GRAD.length; k++) {
    const [edge, g] = ACR_GRAD[k],
      hi = Math.min(r, edge);
    if (hi > r0) {
      ln += g * (hi - r0);
      r0 = hi;
    }
  }
  return Math.exp(ln);
}

/**
 * ACR intensity.
 * @param {number} Z atomic number (zero for elements without an ACR component)
 * @param {number} E kinetic energy, MeV/n
 * @param {number} phi modulation potential at 1 AU, MV
 * @param {number} r heliocentric distance, AU
 * @returns {number} intensity, cm^-2 s^-1 sr^-1 (MeV/n)^-1
 */
export function acrJ(Z, E, phi, r) {
  if (!ACR_RATIO[Z] || E < 1 || E > 100) return 0;
  return (ACR_K / (1 + Math.pow(E / ACR_EB, ACR_S))) * ACR_RATIO[Z] * acrSolar(phi) * acrRadial(r);
}

/** Rigidity (GV) of an ACR ion: charge 1 below 20 MeV/n, fully stripped above. */
export function acrRig(Z, E) {
  const pc = Math.sqrt(E * (E + 2 * M_U)) * A_OF[Z] * 1e-3;
  return E < 20 ? pc : pc / Z;
}
