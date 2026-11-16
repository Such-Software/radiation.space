/**
 * Relativistic kinematics: kinetic energy per nucleon to magnetic rigidity and back.
 *
 * Rigidity is momentum per unit charge, R = pc / (Ze). It decides how a charged particle moves in
 * a magnetic field, so geomagnetic cutoffs and solar modulation are both expressed in it.
 */

import { M_P, M_U, M_E, A_OF } from './constants.js';

/** Rest mass per nucleon (MeV): the proton mass for Z = 1, the atomic mass unit otherwise. */
export const mOf = (Z) => (Z === 1 ? M_P : M_U);

/**
 * Rigidity of a fully stripped nucleus.
 * @param {number} E kinetic energy, MeV/n
 * @param {number} Z atomic number, 1..28
 * @returns {number} rigidity, GV
 */
export function rigidity(E, Z) {
  const m = mOf(Z),
    A = A_OF[Z];
  return (A / Z) * Math.sqrt(E * (E + 2 * m)) * 1e-3;
}

/**
 * Inverse of {@link rigidity}.
 * @param {number} R rigidity, GV
 * @param {number} Z atomic number, 1..28
 * @returns {number} kinetic energy, MeV/n
 */
export function energyFromR(R, Z) {
  const m = mOf(Z),
    A = A_OF[Z],
    pc = (R * 1e3 * Z) / A;
  return Math.sqrt(pc * pc + m * m) - m;
}

/** Rigidity (GV) of an electron or positron with kinetic energy E (MeV). */
export const rigE = (E) => Math.sqrt(E * (E + 2 * M_E)) * 1e-3;
