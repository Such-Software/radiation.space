/**
 * Dose and dose equivalent from a (usually shielded) result.
 *
 *   - Charged particles: a point dose in water, fluence times stopping power. Proton stopping
 *     powers come from Geant4; ions use the Barkas effective charge [ref:barkas_1963]; electrons
 *     and positrons use the ICRU Report 37 collision stopping power [ref:icru_37]
 *     [ref:sternheimer_1984].
 *   - Quality factor: Q(L) of ICRP Publication 60 [ref:icrp_60], from the water LET.
 *   - Neutrons and photons: mean dose and dose equivalent in a water sphere of 15 cm radius per
 *     unit fluence, from Geant4 (engine/scripts/build_neutral_dose.py).
 *
 * The two target definitions differ, so the charged and neutral parts are reported separately as
 * well as summed. Checked against the MSL/RAD cruise measurement [ref:zeitlin_2013]; see the
 * validation results. Expect a factor 2 to 3.
 */

import { M_E } from './constants.js';
import { binIntegrals } from './numerics.js';

/**
 * Collision stopping power of water for electrons or positrons [ref:icru_37].
 * @param {number} E kinetic energy, MeV
 * @param {boolean} positron
 * @returns {number} MeV cm^2 g^-1
 */
export function eCollisionSP(E, positron) {
  // ICRU 37 collision stopping power in water, MeV cm^2/g
  const I = 75e-6,
    ZA = 0.55508,
    C = 3.5017,
    X0 = 0.24,
    X1 = 2.8004,
    a = 0.09116,
    m = 3.4773;
  const tau = E / M_E,
    g = tau + 1,
    b2 = 1 - 1 / (g * g),
    X = Math.log10(Math.sqrt(b2) * g);
  const dl = X >= X1 ? 4.6052 * X - C : X >= X0 ? 4.6052 * X - C + a * Math.pow(X1 - X, m) : 0;
  const F = positron
    ? 2 * Math.log(2) -
      (b2 / 12) * (23 + 14 / (tau + 2) + 10 / Math.pow(tau + 2, 2) + 4 / Math.pow(tau + 2, 3))
    : 1 - b2 + ((tau * tau) / 8 - (2 * tau + 1) * Math.log(2)) / Math.pow(tau + 1, 2);
  return Math.max(
    ((0.153537 * ZA) / b2) * (Math.log((tau * tau * (tau + 2)) / (2 * Math.pow(I / M_E, 2))) + F - dl),
    0,
  );
}

/** ICRP 60 quality factor for unrestricted LET L in water, keV/um [ref:icrp_60]. */
export const qICRP60 = (L) => (L < 10 ? 1 : L <= 100 ? 0.32 * L - 2.2 : 300 / Math.sqrt(L));

/**
 * Dose rate in water.
 * @param {object} res result of evaluate() or shield()
 * @param {object} SH contents of data/shield_data.json (stopping powers and neutral-dose tables)
 * @param {string[]} skipComps component keys to leave out when `skip` is true
 * @param {boolean} skip leave out skipComps; used to exclude event fluences from a rate
 * @returns {{mGy_day: number, mSv_day: number, Q: number, charged_mGy_day: number,
 *   neutral_mGy_day: number, by: Object<string, {mGy_day: number, mSv_day: number}>}}
 */
export function dose(res, SH, skipComps, skip) {
  // water, charged particles only; Gy/s -> mGy/day
  const st = SH.stopping_water,
    E = res.E;
  let D = 0,
    H = 0;
  const by = {}; // by: per-species mGy/day, mSv/day
  const k = 1.602176634e-10 * 86400 * 1e3;
  for (const sp in res.data) {
    if (sp === 'gamma' || sp === 'n') continue;
    const D0 = D,
      H0 = H;
    const isE = sp === 'e-' || sp === 'e+';
    if (!isE && !st.log10S[sp]) continue;
    const F = new Float64Array(E.length);
    for (const c in res.data[sp]) {
      if (skip && skipComps.includes(c)) continue;
      const a = res.data[sp][c];
      for (let i = 0; i < F.length; i++) F[i] += a[i];
    }
    let prev = null;
    for (let i = 0; i < E.length; i++) {
      if (E[i] < (isE ? 0.01 : 1e-3)) continue;
      let S;
      if (isE) S = eCollisionSP(E[i], sp === 'e+');
      else {
        const x = Math.log10(E[i]),
          xs = st.log10E,
          ys = st.log10S[sp];
        let k = 1;
        while (k < xs.length - 1 && xs[k] < x) k++;
        S = Math.pow(10, ys[k - 1] + ((x - xs[k - 1]) / (xs[k] - xs[k - 1])) * (ys[k] - ys[k - 1]));
      }
      const d = F[i] * S,
        h = d * qICRP60(S * 0.1);
      if (prev) {
        const dE = E[i] - prev[0];
        D += 0.5 * (d + prev[1]) * dE;
        H += 0.5 * (h + prev[2]) * dE;
      }
      prev = [E[i], d, h];
    }
    if (D > D0) by[sp] = { mGy_day: (D - D0) * k, mSv_day: (H - H0) * k };
  }
  const Dc = D * k;
  let Dn = 0,
    Hn = 0; // neutrons and photons: Geant4 mean dose in a 15 cm water sphere per unit fluence (pGy cm2)
  if (SH.neutral)
    for (const sp of ['n', 'gamma']) {
      const c = SH.neutral[sp];
      if (!c || !res.data[sp]) continue;
      const F = new Float64Array(E.length);
      for (const cp in res.data[sp]) {
        if (skip && skipComps.includes(cp)) continue;
        const a = res.data[sp][cp];
        for (let i = 0; i < F.length; i++) F[i] += a[i];
      }
      const b = binIntegrals(E, F, c.edges),
        D0 = Dn,
        H0 = Hn;
      for (let i = 0; i < b.length; i++) {
        Dn += b[i] * c.D[i];
        Hn += b[i] * c.H[i];
      }
      if (Dn > D0)
        by[sp] = { mGy_day: (Dn - D0) * 1e-12 * 86400 * 1e3, mSv_day: (Hn - H0) * 1e-12 * 86400 * 1e3 };
    }
  const kn = 1e-12 * 86400 * 1e3;
  return {
    mGy_day: Dc + Dn * kn,
    mSv_day: H * k + Hn * kn,
    Q: (H * k + Hn * kn) / (Dc + Dn * kn),
    charged_mGy_day: Dc,
    neutral_mGy_day: Dn * kn,
    by,
  };
}
