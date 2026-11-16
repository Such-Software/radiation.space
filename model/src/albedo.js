/**
 * Secondaries from the Earth's atmosphere seen in low orbit: albedo neutrons, albedo photons, and
 * splash and re-entrant protons, electrons and positrons.
 *
 * Albedo neutrons, default model ('ogo6'):
 *   - Spectral shape: Kole, Pearce & Munoz Salinas (2015) at the top of the atmosphere
 *     [ref:kole_2015], extended as 1/E below 8 keV.
 *   - Cutoff and solar-cycle dependence: a GCR yield integral above the local cutoff, with the
 *     yield exponent N_KAPPA fitted to the OGO-6 leakage flux at high and low cutoff
 *     [ref:jenkins_1971].
 *   - Geometry: averaged over the Earth disk visible from the spacecraft, then scaled from 100 km
 *     by the inverse-square law of ECSS-E-ST-10-04C Annex I.5 [ref:ecss_e_st_10_04c].
 * The 'kole2015' option evaluates Kole et al. as published; its latitude dependence is close to a
 * step near 45 to 50 degrees magnetic latitude.
 *
 * Albedo photons and charged secondaries use the formulas compiled by Cumani et al. (2019)
 * [ref:cumani_2019] from: Sazonov et al. (2007) below 1.85 MeV [ref:sazonov_2007]; Churazov et al.
 * (2008) for the reflected cosmic X-ray background [ref:churazov_2008]; Mizuno et al. (2004) for
 * 1.85 to 200 MeV photons and for secondary protons, electrons and positrons [ref:mizuno_2004];
 * and Abdo et al. (2009) above 200 MeV [ref:abdo_2009].
 *
 * Limits: neutrons within about 25 % of the measurements listed in the validation results;
 * photons and charged secondaries within about a factor 2. The charged secondaries are the
 * low-latitude set (cutoff near 10 GV) and are too low at high latitude.
 */

import { R_E, A_OF, logspace } from './constants.js';
import { rigidity } from './kinematics.js';
import { forceField } from './gcr.js';
import { cutoff, earthOmega } from './geomagnetic.js';
import { cxb } from './photons.js';

/**
 * N_KAPPA: exponent of the neutron yield per primary nucleon, fitted in the Python engine to the
 * OGO-6 anchors. OGO6: the high-latitude anchor, 0.28 n cm^-2 s^-1 between 1 and 10 MeV at cutoff
 * Rc_lo (GV) and modulation phi (MV) [ref:jenkins_1971].
 */
export const N_KAPPA = 0.25548650757062696,
  OGO6 = { Rc_lo: 0.3, phi: 839.0, flux_1_10: 0.28 };

/**
 * Upward neutron flux at the top of the atmosphere, Kole et al. (2015) as published.
 * @param {number} E kinetic energy, MeV (zero outside 8 keV to 1 GeV)
 * @param {number} lam absolute magnetic latitude, degrees
 * @param {number} phi modulation potential, MV
 * @returns {number} cm^-2 s^-1 MeV^-1
 */
export function kole(E, lam, phi) {
  if (E < 0.008 || E > 1000) return 0;
  const S = (phi - 250) / 859;
  const b = 1.4e-2 + (1.4 - 0.9 * S) * 1e-1 * (1 - Math.tanh(180 - 3.5 * lam));
  const d = -8.0e-3 + (6.0 - S) * 1e-3 * (1 - Math.tanh(180 - 4.4 * lam));
  const A = b + d,
    al = 0.445,
    be = 1.153,
    ga = 0.5,
    de = 2.07;
  const B = A * Math.pow(0.9, -al + be),
    C = B * Math.pow(15, -be + ga),
    D = C * Math.pow(70, -ga + de);
  return E < 0.9
    ? A * Math.pow(E, -al)
    : E < 15
      ? B * Math.pow(E, -be)
      : E < 70
        ? C * Math.pow(E, -ga)
        : D * Math.pow(E, -de);
}
const _diskCache = {};

/**
 * Integral over the visible Earth disk of the limb-darkened X-ray emission pattern of Sazonov
 * et al. (2007), seen from geocentric distance rkm (km). Returns sr. Cached per km.
 */
export function diskIntegral(rkm) {
  const key = Math.round(rkm);
  if (_diskCache[key]) return _diskCache[key];
  const R = R_E + 100,
    amax = Math.asin(Math.min(1, R / rkm)),
    n = 64;
  let s = 0,
    prev = null;
  for (let i = 0; i < n; i++) {
    const a = (amax * i) / (n - 1);
    const sp = Math.min(1, (rkm / R) * Math.sin(a));
    const mu = Math.sqrt(1 - sp * sp);
    const f = (2 * Math.PI * Math.sin(a) * 3 * mu * (1 + mu)) / (5 * Math.PI);
    if (prev !== null) s += (0.5 * (f + prev) * amax) / (n - 1);
    prev = f;
  }
  return (_diskCache[key] = s);
}

/**
 * Omnidirectional photon flux from the Earth: atmospheric emission, reflected cosmic X-ray
 * background and the gamma-ray albedo.
 * @param {number} E photon energy, MeV
 * @param {number} alt altitude, km
 * @param {number} rc local vertical cutoff rigidity, GV (floored at 0.5)
 * @param {number} phiMV modulation potential, MV
 * @returns {number} cm^-2 s^-1 MeV^-1
 */
export function albedoPhoton(E, alt, rc, phiMV) {
  rc = Math.max(rc, 0.5);
  const phi = phiMV / 1e3,
    r = R_E + alt,
    Om = earthOmega(r),
    Ek = E * 1e3;
  let low = 0;
  if (Ek < 1850) {
    const Ftot =
      (1.47 * 0.0178) /
      (Math.pow(phi / 2.8, 0.4) + Math.pow(phi / 2.8, 1.5)) /
      Math.sqrt(1 + Math.pow(rc / (1.3 * Math.pow(phi, 0.25) * (1 + 2.5 * Math.pow(phi, 0.4))), 2));
    const saz = (Ftot * diskIntegral(r)) / (Math.pow(Ek / 44, -5) + Math.pow(Ek / 44, 1.4));
    const A =
      ((((1.22 / (Math.pow(Ek / 28.5, -2.54) + Math.pow(Ek / 51.3, 1.57) - 0.37)) *
        (2.93 + Math.pow(Ek / 3.08, 4))) /
        (1 + Math.pow(Ek / 3.08, 4))) *
        (0.123 + Math.pow(Ek / 91.83, 3.44))) /
      (1 + Math.pow(Ek / 91.83, 3.44));
    low = (saz + cxb(E) * 1e-3 * A * Om) * 1e3;
  }
  const sc = Math.pow(rc / 4.5, -1.13);
  let mid = 0;
  if (E >= 1.85 && E < 20) mid = 1010 * Math.pow(E, -1.34) * sc * 1e-4 * Om;
  else if (E >= 20 && E < 200) mid = 7290 * Math.pow(E, -2) * sc * 1e-4 * Om;
  const hi = E >= 200 ? 7290 * Math.pow(200, -2) * sc * 1e-4 * Math.pow(E / 200, -2.8) * Om : 0;
  return low + mid + hi;
}

/** Secondary (splash plus re-entrant) proton intensity, cm^-2 s^-1 sr^-1 MeV^-1 [ref:mizuno_2004]. */
export function secP(E) {
  if (E < 1) return 0;
  return (
    (E < 100
      ? 0.136 * Math.pow(E / 100, -1)
      : 0.123 * Math.pow(E / 1000, -0.155) * Math.exp(-Math.pow(E / 510, 0.845))) * 1e-4
  );
}

/** Secondary electron intensity, or positron when pos is true: cm^-2 s^-1 sr^-1 MeV^-1 [ref:mizuno_2004]. */
export function secE(E, pos) {
  if (E < 1) return 0;
  const j =
    E < 100
      ? 0.3 * Math.pow(E / 100, -1)
      : E < 3000
        ? 0.3 * Math.pow(E / 100, -2.2)
        : 0.3 * Math.pow(E / 100, -2.2) * Math.pow(E / 3000, -4);
  return j * 1e-4 * (pos ? 3.33 : 1);
}

const _YE = logspace(0, 6, 1500),
  _RG = logspace(-2, 3, 400),
  _yieldCache = {};

/**
 * Neutron yield from GCR protons and helium above each rigidity of an internal grid, for
 * modulation potential phi (MV). Arbitrary units; only ratios are used. Cached per 0.1 MV.
 */
export function yieldCum(phi) {
  const key = Math.round(phi * 10) / 10;
  if (_yieldCache[key]) return _yieldCache[key];
  const P = new Float64Array(_RG.length);
  for (const Z of [1, 2]) {
    const A = A_OF[Z],
      n = _YE.length,
      R = new Float64Array(n),
      c = new Float64Array(n);
    for (let i = 0; i < n; i++) R[i] = rigidity(_YE[i], Z);
    let prev = forceField(Z, _YE[0], phi) * A * Math.pow(_YE[0] / 1e3, N_KAPPA);
    for (let i = 1; i < n; i++) {
      const f = forceField(Z, _YE[i], phi) * A * Math.pow(_YE[i] / 1e3, N_KAPPA);
      c[i] = c[i - 1] + 0.5 * (f + prev) * (_YE[i] - _YE[i - 1]);
      prev = f;
    }
    const tot = c[n - 1];
    for (let k = 0; k < _RG.length; k++) {
      const x = _RG[k];
      let v;
      if (x <= R[0]) v = 0;
      else if (x >= R[n - 1]) v = tot;
      else {
        let j = 1;
        while (R[j] < x) j++;
        v = c[j - 1] + ((x - R[j - 1]) / (R[j] - R[j - 1])) * (c[j] - c[j - 1]);
      }
      P[k] += tot - v;
    }
  }
  return (_yieldCache[key] = P);
}

/** Neutron yield (arbitrary units) above cutoff Rc (GV) at modulation potential phi (MV). */
export function yieldAt(Rc, phi) {
  const P = yieldCum(phi),
    x = Math.max(Rc, _RG[0]);
  if (x >= _RG[_RG.length - 1]) return P[P.length - 1];
  let j = 1;
  while (_RG[j] < x) j++;
  return P[j - 1] + ((x - _RG[j - 1]) / (_RG[j] - _RG[j - 1])) * (P[j] - P[j - 1]);
}

/**
 * Albedo-neutron spectral shape with unit amplitude: the Kole et al. (2015) power-law segments
 * (breaks at 0.9, 15 and 70 MeV) with a 1/E extension from 8 keV down to 1 eV. E in MeV.
 */
export function nShape(E) {
  if (E < 1e-6 || E > 1000) return 0;
  const al = 0.445,
    be = 1.153,
    ga = 0.5,
    de = 2.07;
  const B = Math.pow(0.9, -al + be),
    C = B * Math.pow(15, -be + ga),
    D = C * Math.pow(70, -ga + de);
  if (E < 0.008) return (Math.pow(0.008, -al) * 0.008) / E;
  return E < 0.9
    ? Math.pow(E, -al)
    : E < 15
      ? B * Math.pow(E, -be)
      : E < 70
        ? C * Math.pow(E, -ga)
        : D * Math.pow(E, -de);
}
let _shape110 = null;

/** Integral of {@link nShape} from 1 to 10 MeV, the band of the OGO-6 anchor. Cached. */
export function nShapeIntegral1to10() {
  if (_shape110 === null) {
    let s = 0;
    const n = 400;
    let prev = nShape(1);
    for (let i = 1; i < n; i++) {
      const e0 = Math.pow(10, (i - 1) / (n - 1)),
        e1 = Math.pow(10, i / (n - 1)),
        f = nShape(e1);
      s += 0.5 * (f + prev) * (e1 - e0);
      prev = f;
    }
    _shape110 = s;
  }
  return _shape110;
}

/** Amplitude that scales {@link nShape} to cm^-2 s^-1 MeV^-1 at cutoff Rc (GV) and potential phi (MV). */
export function neutronOGO6Norm(Rc, phi) {
  return (OGO6.flux_1_10 * yieldAt(Rc, phi)) / yieldAt(OGO6.Rc_lo, OGO6.phi) / nShapeIntegral1to10();
}

/**
 * Neutron yield averaged over the Earth disk visible from a spacecraft. Each surface element is
 * weighted by the solid angle it subtends and takes its cutoff from a centered dipole.
 * @param {number} mlatDeg absolute magnetic latitude of the spacecraft, degrees
 * @param {number} alt altitude, km
 * @param {number} phi modulation potential, MV
 * @param {number} kp planetary Kp index
 * @returns {number} yield, same arbitrary units as {@link yieldAt}
 */
export function diskYield(mlatDeg, alt, phi, kp) {
  const R = R_E + 100,
    r = R_E + Math.max(alt, 101),
    pmax = Math.acos(R / r),
    lam = (mlatDeg * Math.PI) / 180,
    np_ = 16,
    nb = 24;
  let sw = 0,
    sy = 0;
  for (let a = 0; a < np_; a++) {
    const P = ((a + 0.5) / np_) * pmax,
      d2 = R * R + r * r - 2 * R * r * Math.cos(P);
    const ce = (r * Math.cos(P) - R) / Math.sqrt(d2),
      w = (Math.sin(P) * Math.max(ce, 0)) / d2;
    if (w <= 0) continue;
    for (let b = 0; b < nb; b++) {
      const B = ((b + 0.5) / nb) * 2 * Math.PI;
      const sl = Math.max(
        -1,
        Math.min(1, Math.sin(lam) * Math.cos(P) + Math.cos(lam) * Math.sin(P) * Math.cos(B)),
      );
      const L = 1 / Math.max(1 - sl * sl, 1e-6);
      sw += w;
      sy += w * yieldAt(cutoff(L, kp, false), phi);
    }
  }
  return sy / sw;
}
