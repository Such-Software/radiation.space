/**
 * Galactic cosmic rays: local interstellar spectra, force-field solar modulation and a radial
 * dependence, for Z = 1..28 and electrons.
 *
 * Model chain:
 *   - Proton local interstellar spectrum (LIS): Vos & Potgieter (2015) [ref:vos_potgieter_2015].
 *     This is the LIS against which the monthly modulation potential of Usoskin et al. (2017)
 *     [ref:usoskin_2017] was calibrated, so phi values from that series are consistent with it.
 *   - Z = 2..28 LIS: Badhwar-O'Neill 2014 boundary spectra [ref:oneill_2015], Table 1, above
 *     346 MeV/n; below, the proton shape measured by Voyager 1 [ref:cummings_2016].
 *   - Electron LIS: Potgieter & Nndanganeni (2013) [ref:potgieter_nndanganeni_2013], Eq. 2.
 *   - Modulation: the force-field approximation [ref:gleeson_axford_1968] in the formalism of
 *     Usoskin et al. (2005) [ref:usoskin_2005], with Phi = phi Z / A for each species.
 *   - Radial dependence: phi(r) = phi(1 AU) [1 - g (r - 1)], with g calibrated so that 1.7 GV
 *     protons show the 2.7 %/AU gradient measured by PAMELA and Ulysses [ref:de_simone_2011],
 *     and phi falling to zero at the heliopause, 122 AU [ref:stone_2013].
 *
 * Limits: the force field is a one-parameter fit, not a transport solution. It is least accurate
 * below about 100 MeV/n and for electrons, whose drifts depend on the sign of their charge. The
 * radial model is an engineering approximation; treat it as coarse beyond about 5 AU.
 */

import { M_P, M_E, A_OF } from './constants.js';
import { mOf } from './kinematics.js';

/**
 * Badhwar-O'Neill 2014 LIS parameters by atomic number: [gamma, delta, j0], with j0 in
 * m^-2 s^-1 sr^-1 (MeV/n)^-1 at 35 GeV/n [ref:oneill_2015]. The Z = 1 row is not used:
 * protons take the Vos & Potgieter LIS.
 */
export const BON14 = {
  1: [2.75, -2.82, 9.5e-4],
  2: [2.8, -2.0, 4.53e-5],
  3: [3.21, -0.69, 6.37e-8],
  4: [2.93, 1.5, 1.2e-7],
  5: [3.0, -0.4, 2.4e-7],
  6: [2.7, -2.0, 1.6e-6],
  7: [2.95, -0.6, 2.65e-7],
  8: [2.73, -1.9, 1.5e-6],
  9: [3.08, 0.4, 1.63e-8],
  10: [2.75, -1.6, 2.35e-7],
  11: [2.73, -1.8, 4.6e-8],
  12: [2.7, -2.4, 3.03e-7],
  13: [2.75, -1.4, 5.3e-8],
  14: [2.65, -2.4, 2.65e-7],
  15: [3.15, 2.0, 5.68e-9],
  16: [2.7, -1.0, 5.78e-8],
  17: [3.13, 2.0, 5.99e-9],
  18: [2.9, 0.6, 1.68e-8],
  19: [3.13, 0.8, 7.9e-9],
  20: [2.75, -1.6, 3.23e-8],
  21: [3.15, 0.4, 3.5e-9],
  22: [3.0, -0.5, 1.44e-8],
  23: [3.0, -0.5, 7.14e-9],
  24: [2.9, -1.0, 1.78e-8],
  25: [2.8, -1.0, 1.39e-8],
  26: [2.6, -2.4, 2.0e-7],
  27: [2.6, -2.5, 1.11e-9],
  28: [2.55, -2.4, 1.19e-8],
};

/**
 * RADIAL_G: fractional decrease of phi per AU, fitted in the Python engine (gcr._calibrate_radial)
 * to the 2.7 %/AU proton gradient at 1.7 GV. HELIOPAUSE: distance (AU) at which phi reaches zero.
 */
export const RADIAL_G = 0.027019885868642846,
  HELIOPAUSE = 122.0;

/**
 * Proton LIS of Vos & Potgieter (2015) [ref:vos_potgieter_2015].
 * @param {number} T kinetic energy, MeV
 * @returns {number} intensity, cm^-2 s^-1 sr^-1 MeV^-1
 */
export function lisP(T) {
  const t = T / 1e3,
    g = 1 + T / M_P,
    b2 = 1 - 1 / (g * g);
  return ((2.7 * Math.pow(t, 1.12)) / b2) * Math.pow((t + 0.67) / 1.67, -3.93) * 1e-4;
}

/**
 * BON14 boundary spectrum: j0 ((T + E0)/(TN + E0))^-gamma (beta/betaN)^delta with E0 = 938 MeV and
 * TN = 35 GeV/n [ref:oneill_2015].
 * @param {number} Z atomic number, 2..28
 * @param {number} T kinetic energy, MeV/n
 * @returns {number} intensity, cm^-2 s^-1 sr^-1 (MeV/n)^-1
 */
export function lisBON(Z, T) {
  const [gm, dl, j0] = BON14[Z];
  const E0 = 938.0,
    TN = 35000.0;
  const b = Math.sqrt(1 - Math.pow(E0 / (T + E0), 2)),
    bN = Math.sqrt(1 - Math.pow(E0 / (TN + E0), 2));
  return j0 * Math.pow((T + E0) / (TN + E0), -gm) * Math.pow(b / bN, dl) * 1e-4;
}

/**
 * Electron spectrum at the heliopause, Potgieter & Nndanganeni (2013), Eq. 2
 * [ref:potgieter_nndanganeni_2013].
 * @param {number} T kinetic energy, MeV
 * @returns {number} intensity, cm^-2 s^-1 sr^-1 MeV^-1
 */
export function lisE(T) {
  const E = T / 1e3;
  let j;
  if (E <= 1) j = Math.exp(-2.0 - 1.511 * Math.log(E));
  else if (E > 10) j = Math.exp(-0.89 - 3.262 * Math.log(E));
  else j = (0.1349 - 6.6e-3 * E + 15.49e-5 * E * E) / (1 - 1.3187 * E + 1.081 * E * E + 0.2327 * E * E * E);
  return j * 1e-4;
}

/**
 * Below VOYAGER_T (MeV/n) nuclei take the proton LIS shape, scaled to meet BON14 at VOYAGER_T.
 * Voyager 1 found H and He in the local interstellar medium with the same energy dependence from
 * 3 to 346 MeV/n and H/He = 12.2 ± 0.9 [ref:cummings_2016]; the match gives 11.4. BON14 is not
 * constrained there and overestimates He by up to ×100 at 3 MeV/n. Applying the same shape to
 * Z > 2 is our assumption.
 */
export const VOYAGER_T = 346.0;
export function lisNucleus(Z, T) {
  return T >= VOYAGER_T ? lisBON(Z, T) : (lisP(T) * lisBON(Z, VOYAGER_T)) / lisP(VOYAGER_T);
}

/** LIS for species Z: 1 protons, 2..28 nuclei, -1 electrons. */
export const lis = (Z, T) => (Z === 1 ? lisP(T) : Z === -1 ? lisE(T) : lisNucleus(Z, T));

/**
 * Force-field modulated intensity: j(T) = j_LIS(T + Phi) T (T + 2 m) / [(T + Phi)(T + Phi + 2 m)],
 * with Phi = phi Z / A in MeV/n [ref:gleeson_axford_1968] [ref:usoskin_2005].
 * @param {number} Z atomic number, or -1 for electrons
 * @param {number} T kinetic energy, MeV (MeV/n for nuclei)
 * @param {number} phi modulation potential at the point of interest, MV
 * @returns {number} intensity, cm^-2 s^-1 sr^-1 (MeV/n)^-1
 */
export function forceField(Z, T, phi) {
  let Tr, Phi;
  if (Z === -1) {
    Tr = M_E;
    Phi = phi;
  } else {
    Tr = mOf(Z);
    Phi = (phi * Z) / A_OF[Z];
  }
  const Tl = T + Phi;
  return (lis(Z, Tl) * T * (T + 2 * Tr)) / (Tl * (Tl + 2 * Tr));
}

/**
 * Monthly modulation potential for a moment, from the published monthly series of Usoskin et al.
 * (2017) [ref:usoskin_2017] as packed in data/phi_monthly.json, which the caller loads and passes
 * (the model does no I/O). Twin of phi_record (and phi_for_date with hold=True) in the Python
 * engine.
 *
 * A month's value sits at year + (month - 0.5) / 12 in decimal years (the fraction of the UTC
 * calendar year elapsed), and phi is interpolated linearly between those points. Past the newest
 * month the newest value is held, and `ageDays` counts the days from the end of that month, so a
 * caller can say how old the value is. Before the first month it throws.
 *
 * @param {number} ms time, milliseconds since the Unix epoch
 * @param {{first: string, mv: number[]}} table data/phi_monthly.json: `first` is 'YYYY-MM', and
 *   mv[k] is the value of the k-th month after it, MV
 * @returns {{phi: number, month: string, ageDays: number}} phi in MV; the month it describes
 *   ('YYYY-MM': the calendar month of `ms`, or the newest month when `ms` is past it); age in days
 *   (0 inside the table)
 */
export function phiForDate(ms, table) {
  const [y0, m0] = table.first.split('-').map(Number),
    mv = table.mv,
    n = mv.length;
  const d = new Date(ms),
    y = d.getUTCFullYear(),
    t0 = Date.UTC(y, 0, 1),
    dy = y + (ms - t0) / (Date.UTC(y + 1, 0, 1) - t0);
  // Fractional index into mv: month k sits at y0 + (m0 - 1 + k + 0.5) / 12.
  const x = (dy - (y0 + (m0 - 1 + 0.5) / 12)) * 12;
  const lastIdx = y0 * 12 + m0 - 1 + n - 1,
    ly = Math.floor(lastIdx / 12),
    lm = (lastIdx % 12) + 1;
  if (x < -0.6) {
    // The Python engine refuses dates more than 0.05 years before the first month's middle.
    throw new RangeError(`phiForDate: ${d.toISOString()} is before the phi table (${table.first})`);
  }
  let phi;
  if (x <= 0) phi = mv[0];
  else if (x >= n - 1) phi = mv[n - 1];
  else {
    const i = Math.floor(x);
    phi = mv[i] + (x - i) * (mv[i + 1] - mv[i]);
  }
  const pad = (v) => String(v).padStart(2, '0');
  const last = `${ly}-${pad(lm)}`;
  let month = `${y}-${pad(d.getUTCMonth() + 1)}`;
  if (month < table.first) month = table.first;
  if (month > last) month = last;
  const end = Date.UTC(ly, lm, 1);
  return { phi, month, ageDays: Math.max(0, (ms - end) / 864e5) };
}

/**
 * Modulation potential at heliocentric distance r. Linear in r out to the point where it has
 * fallen to a quarter of its 1 AU value, then linear to zero at the heliopause.
 * @param {number} phi modulation potential at 1 AU, MV
 * @param {number} r heliocentric distance, AU
 * @returns {number} modulation potential at r, MV
 */
export function phiAtR(phi, r) {
  let f = 1 - RADIAL_G * (r - 1);
  const r1 = 1 + 0.75 / RADIAL_G;
  if (r > r1) f = 0.25 * Math.max(0, (HELIOPAUSE - r) / (HELIOPAUSE - r1));
  return phi * Math.max(f, 0);
}
