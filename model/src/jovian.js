/**
 * Jovian electrons: the dominant interplanetary electron population from about 0.2 to 25 MeV in
 * the inner heliosphere during quiet times.
 *
 *   - Spectrum at 1 AU, averaged over the 13-month synodic period:
 *     j(E) = 350 (E / 1 MeV)^-1.63 exp(-(E - 1 MeV) / 9.4 MeV)  electrons m^-2 s^-1 sr^-1 MeV^-1.
 *     Normalization from Nndanganeni & Potgieter (2018) [ref:nndanganeni_potgieter_2018]; shape
 *     from the source spectrum of Vogt et al. (2018) [ref:vogt_2018], Eq. 11, which is consistent
 *     with ISEE-3 at 1 AU [ref:moses_1987].
 *   - Radial dependence: log-linear between 1 AU and the source value at Jupiter's orbit, mirrored
 *     beyond 5.2 AU. This is our own assumption.
 *   - Magnetic connection: a factor exp(k cos D) / I0(k), where D is the angle between Jupiter and
 *     the foot of the Parker spiral through the observer at 5.2 AU for a 400 km/s wind. k = 0.69
 *     gives a ratio of 4 between best and worst connection. The ratio is our own assumption;
 *     measured quiet-time intensities vary by about a factor 10 [ref:mewaldt_1976].
 *
 * Limits: a factor 2 to 3 on the average, with factor 10 swings from corotating interaction
 * regions. Quiet time only; zero outside 0.1 to 100 MeV.
 */

import { AU_KM } from './constants.js';
import { helioLon } from './planets.js';

/**
 * j1: intensity at 1 MeV and 1 AU (m^-2 s^-1 sr^-1 MeV^-1); idx, ecut: spectral index and cutoff
 * (MeV); jJ: source intensity at Jupiter; rJ: Jupiter's distance (AU); k: connection strength;
 * omega: solar rotation rate (rad/s); vsw: solar wind speed (km/s). `grad` is the radial
 * gradient (per AU), derived on the next line.
 */
export const JOV = { j1: 350, idx: 1.63, ecut: 9.4, jJ: 1.029e4, rJ: 5.2, k: 0.69, omega: 2.86e-6, vsw: 400 };
JOV.grad = Math.log(JOV.jJ / JOV.j1) / (JOV.rJ - 1);

/** Modified Bessel function of the first kind, order zero, by its power series. */
export function besselI0(x) {
  let s = 1,
    t = 1;
  for (let k = 1; k < 30; k++) {
    t *= (x / (2 * k)) * (x / (2 * k));
    s += t;
  }
  return s;
}

/**
 * Magnetic connection factor, with mean 1 over longitude.
 * @param {number} dateMs time, milliseconds since the Unix epoch
 * @param {number} r observer heliocentric distance, AU
 * @param {?number} obsLon observer heliocentric longitude, degrees; null means Earth's
 * @returns {number} factor multiplying the synodic-average intensity
 */
export function jovConn(dateMs, r, obsLon) {
  const jl = helioLon('jupiter', dateMs),
    ol = obsLon == null ? helioLon('earth', dateMs) : obsLon;
  const dphi = (((JOV.omega * (JOV.rJ - r) * AU_KM) / JOV.vsw) * 180) / Math.PI,
    foot = (((ol - dphi) % 360) + 360) % 360;
  return Math.exp(JOV.k * Math.cos(((jl - foot) * Math.PI) / 180)) / besselI0(JOV.k);
}

/** Radial factor relative to 1 AU at heliocentric distance r (AU). */
export function jovRadial(r) {
  return r <= JOV.rJ
    ? Math.exp(JOV.grad * (r - 1))
    : Math.exp(JOV.grad * (JOV.rJ - 1) - JOV.grad * (r - JOV.rJ));
}

/**
 * Jovian electron intensity.
 * @param {number} E kinetic energy, MeV
 * @param {number} r heliocentric distance, AU
 * @param {number} conn connection factor from {@link jovConn}
 * @returns {number} cm^-2 s^-1 sr^-1 MeV^-1
 */
export function jovJ(E, r, conn) {
  if (E < 0.1 || E > 100) return 0;
  return JOV.j1 * Math.pow(E, -JOV.idx) * Math.exp(-(E - 1) / JOV.ecut) * 1e-4 * jovRadial(r) * conn;
}
