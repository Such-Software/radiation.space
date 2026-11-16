/**
 * Photons: the cosmic X-ray and gamma-ray background, the quiet Sun and solar flares.
 *
 *   - Cosmic background, 3 keV to 100 GeV: the analytic fit of Gruber et al. (1999)
 *     [ref:gruber_1999]. INTEGRAL and Swift-BAT find a normalization 8 to 10 % higher near the
 *     30 keV peak [ref:churazov_2007] [ref:ajello_2008].
 *   - Quiet Sun: a Planck spectrum at 5772 K from a disk of radius 695 700 km [ref:prsa_2016],
 *     which integrates to 1361 W m^-2 at 1 AU [ref:kopp_lean_2011]. Real solar ultraviolet and
 *     X-ray emission departs strongly from a blackbody; use this in the infrared and visible only.
 *   - Flare soft X-rays: an isothermal continuum E^-1 exp(-E/kT), with the temperature from the
 *     GOES class by Feldman et al. (1996) [ref:feldman_1996] as quoted in Battaglia et al. (2005)
 *     [ref:battaglia_2005], Eq. 1, normalized so the 1 to 8 angstrom energy flux equals the class.
 *     Line emission is not modeled: about a factor 2 below 10 keV.
 *   - Flare hard X-rays: a power law at peak, with the flux at 35 keV and the photon index from
 *     the GOES class [ref:battaglia_2005]. Measured from 15 to 100 keV, extrapolated to 10 MeV.
 *   - Flare gamma-ray lines: the 2.223 MeV neutron-capture line from the soft X-ray flux, a fit to
 *     the RHESSI flares of Shih et al. (2009) [ref:shih_2009]; the 0.511 MeV line from the 2.223 MeV
 *     line [ref:vestrand_1999]; nuclear de-excitation lines as 2.223 / 0.4 in total [ref:share_2025],
 *     split by approximate Solar Maximum Mission averages [ref:share_murphy_1995]. Scatter between
 *     flares is a factor 3 to 10.
 *
 * Solar photons are a beam, not isotropic: their "omnidirectional" value is the on-axis flux.
 */

import { K_B, T_SUN, H_KEV, C_CM, R_SUN, AU_KM, KEV_ERG } from './constants.js';

/**
 * Cosmic X-ray and gamma-ray background intensity [ref:gruber_1999].
 * @param {number} E photon energy, MeV (zero outside 3 keV to 100 GeV)
 * @returns {number} cm^-2 s^-1 sr^-1 MeV^-1
 */
export function cxb(E) {
  const e = E * 1e3;
  if (e < 3 || e > 1e8) return 0;
  const EF =
    e < 60
      ? 7.877 * Math.pow(e, -0.29) * Math.exp(-e / 41.13)
      : 0.0259 * Math.pow(e / 60, -5.5) + 0.504 * Math.pow(e / 60, -1.58) + 0.0288 * Math.pow(e / 60, -1.05);
  return (EF / e) * 1e3;
}

/**
 * Photon flux from the quiet solar disk.
 * @param {number} E photon energy, MeV
 * @param {number} r heliocentric distance, AU
 * @returns {number} cm^-2 s^-1 MeV^-1, on axis and outside eclipse
 */
export function solarBB(E, r) {
  const e = E * 1e3,
    kT = K_B * T_SUN;
  if (e / kT > 700) return 0;
  const Bn = (2 * e * e) / (Math.pow(H_KEV, 3) * C_CM * C_CM) / Math.expm1(e / kT);
  return Bn * Math.PI * Math.pow(R_SUN / (r * AU_KM), 2) * 1e3;
}

/** GOES class to 1 to 8 angstrom peak flux in W m^-2: 'X2.5' gives 2.5e-4. */
export function goesFlux(cls) {
  const b = { A: 1e-8, B: 1e-7, C: 1e-6, M: 1e-5, X: 1e-4 }[cls[0].toUpperCase()];
  return b * (parseFloat(cls.slice(1)) || 1);
}

/**
 * Temperature and normalization of the isothermal flare continuum for a GOES class.
 * @returns {{norm: number, kT: number, T: number}} kT in keV, T in MK
 */
export function flareNorm(cls) {
  const F = goesFlux(cls),
    T = (Math.log10(F / 3.5) + 9) / 0.185,
    kT = K_B * T * 1e6;
  let s = 0;
  const n = 400;
  for (let i = 0; i < n; i++) {
    const a = 1.55 + ((12.4 - 1.55) * i) / (n - 1),
      w = i === 0 || i === n - 1 ? 0.5 : 1;
    s += w * Math.exp(-a / kT);
  }
  s *= (12.4 - 1.55) / (n - 1);
  return { norm: (F * 1e3) / KEV_ERG / s, kT, T };
}

/** Flare soft X-ray continuum (cm^-2 s^-1 MeV^-1) at energy E (MeV) and distance r (AU); fn from {@link flareNorm}. */
export function flare(E, fn, r) {
  const e = E * 1e3;
  return (((fn.norm * Math.exp(-e / fn.kT)) / e) * 1e3) / (r * r);
}

/** Nuclear de-excitation lines: [energy (MeV), share of the de-excitation total] [ref:share_murphy_1995]. */
export const FLARE_LINES = [
  [4.438, 0.18],
  [6.129, 0.16],
  [1.634, 0.19],
  [1.369, 0.13],
  [1.779, 0.1],
  [0.847, 0.1],
  [0.45, 0.15],
];

/**
 * Peak non-thermal flux at 35 keV and photon index from the GOES flux F (W m^-2)
 * [ref:battaglia_2005]. The index is clamped to 2.3..6 outside the fitted range.
 * @returns {[number, number]} [F35 (photons cm^-2 s^-1 keV^-1 at 1 AU), index]
 */
export function battaglia(F) {
  const F35 = Math.pow(F / 1.8e-5, 1 / 0.83);
  return [F35, Math.min(6, Math.max(2.3, 3.0 * Math.pow(F35, -0.13)))];
}

/** Flare hard X-ray flux (cm^-2 s^-1 MeV^-1) at energy E (MeV), GOES class cls and distance r (AU). */
export function flareHXR(E, cls, r) {
  const [F35, g] = battaglia(goesFlux(cls)),
    e = E * 1e3;
  if (e < 3 || e > 1e4) return 0;
  const I = F35 * (e >= 15 ? Math.pow(e / 35, -g) : Math.pow(15 / 35, -g) * Math.pow(e / 15, -1.5));
  return (I * 1e3) / (r * r);
}

/** Peak gamma-ray line fluxes at 1 AU for a GOES class: rows of [energy (MeV), photons cm^-2 s^-1]. */
export function lineFluxes(cls) {
  const F = goesFlux(cls),
    f2 = 1.35 * Math.pow(F * 1e3, 3.02),
    out = [
      [2.223, f2],
      [0.511, 0.65 * Math.pow(f2, 1.22)],
    ];
  for (const [e, fr] of FLARE_LINES) out.push([e, (f2 / 0.4) * fr]);
  return out;
}

/**
 * Line spectrum on the shared grid (cm^-2 s^-1 MeV^-1) at distance r (AU). Each line is drawn as
 * a Gaussian 3 % wide so that the 50-per-decade grid resolves it; the integrated flux is kept.
 */
export function flareLines(E, lines, r) {
  let s = 0;
  for (const [e0, f] of lines) {
    const x = Math.log(E / e0) / 0.03;
    if (Math.abs(x) < 12) s += (f / (Math.sqrt(2 * Math.PI) * 0.03 * E)) * Math.exp(-0.5 * x * x);
  }
  return s / (r * r);
}
