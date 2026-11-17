/**
 * What the environment becomes inside a spacecraft: fold spectra through Geant4 response
 * matrices for an isotropically irradiated spherical aluminum shell.
 *
 * The matrices were computed with Geant4 11.4.1 and the QBBC physics list [ref:geant4_2003]
 * [ref:geant4_2016] for walls of 0.3, 1, 3, 10, 30, 60 and 100 g/cm^2 (data/shield_data.json, packed by
 * engine/scripts/build_shield_data.py).
 *
 * "Inside" means the mean over the interior of the shell. Oblique paths through the wall make
 * that mean 0.6 to 0.8 of the value at the exact center for thin walls and steep spectra.
 *
 * Limits:
 *   - Incidence is isotropic on a sphere; directed sources such as sunlight are treated the same.
 *   - Nuclei without their own matrix (all but He, C, O, Ne, Mg, Si, Fe) use the nearest heavier
 *     simulated ion, with fragment charges shifted by the charge difference.
 *   - The packed matrices keep every output category but merge output bins to 5 per decade and
 *     quantize values in steps of 0.06 dex. The Python fold is the reference; the parity tests
 *     hold this one within 6 % of it.
 */

import { EL } from './constants.js';
import { binWeights } from './numerics.js';

const _shieldCache = {};

function _unpack(SH, sp, t) {
  const key = sp + '|' + t;
  if (_shieldCache[key]) return _shieldCache[key];
  const ent = SH.species[sp],
    d = ent && ent.data[String(t)];
  if (!d) return null;
  const raw = typeof atob === 'function' ? atob(d.b64) : Buffer.from(d.b64, 'base64').toString('binary');
  const nb = ent.edges.length - 1,
    nc = SH.cats.length,
    rows = [];
  let p = 0;
  for (let i = 0; i < nb; i++) {
    const r = [];
    for (let c = 0; c < nc; c++) {
      const j0 = raw.charCodeAt(p++),
        n = raw.charCodeAt(p++),
        v = new Float64Array(n);
      for (let k = 0; k < n; k++) {
        const q = raw.charCodeAt(p++);
        v[k] = q ? Math.pow(10, d.lmin + (q - 1) * SH.step) : 0;
      }
      r.push([j0, v]);
    }
    rows.push(r);
  }
  return (_shieldCache[key] = { edges: ent.edges, rows });
}
const SHIELD_REP = {
  H: ['p', 0],
  He: ['He', 0],
  'e-': ['e-', 0],
  'e+': ['e-', 0],
  gamma: ['gamma', 0],
  n: ['n', 0],
};
const REP_Z = { C: 6, O: 8, Ne: 10, Mg: 12, Si: 14, Fe: 26 };

/**
 * Which response matrix stands in for a species.
 * @param {string} sp species key
 * @returns {?[string, number]} [matrix species, charge shift], or null when the species is not transported
 */
export function shieldRep(sp) {
  if (SHIELD_REP[sp]) return SHIELD_REP[sp];
  if (REP_Z[sp]) return [sp, 0];
  const Z = EL.indexOf(sp) + 1;
  if (Z < 1) return null;
  if (Z <= 14) {
    for (const r of ['C', 'O', 'Ne', 'Mg', 'Si']) if (REP_Z[r] >= Z) return [r, Z - REP_Z[r]];
  }
  return Z <= 20 ? ['Si', Z - 14] : ['Fe', Z - 26];
}

/**
 * Spectra inside an aluminum shell.
 * @param {object} res result of evaluate()
 * @param {number} t wall thickness, g/cm^2; must be one of SH.thicknesses
 * @param {object} SH contents of data/shield_data.json
 * @returns {object} a result with the same shape. Each curve keeps the name of the outside
 *   population that produced it: "gcr" neutrons are neutrons made in the wall by GCR.
 */
export function shield(res, t, SH) {
  const E = res.E,
    nE = E.length,
    oe = SH.out_edges_log10.map((x) => Math.pow(10, x)),
    no = oe.length - 1,
    data = {},
    flags = res.flags.slice();
  const acc = {}; // key sp|comp -> Float64Array(no)
  for (const sp in res.data) {
    const rep = shieldRep(sp);
    if (!rep) continue;
    const M = _unpack(SH, rep[0], t);
    if (!M) continue;
    for (const comp in res.data[sp]) {
      const b = binWeights(E, res.data[sp][comp], M.edges);
      if (!b.some((x) => x > 0)) continue;
      SH.cats.forEach((c, k) => {
        let osp = c;
        if (rep[1] && k >= 8) osp = EL[Math.min(Math.max(k - 5 + rep[1], 2), 28) - 1]; // shift fragment charge
        const key = osp + '|' + comp;
        const a = acc[key] || (acc[key] = new Float64Array(no));
        for (let i = 0; i < b.length; i++) {
          if (!(b[i] > 0)) continue;
          const [j0, v] = M.rows[i][k];
          for (let q = 0; q < v.length; q++) a[j0 + q] += b[i] * v[q];
        }
      });
    }
  }
  const lc = [];
  for (let j = 0; j < no; j++) lc.push(0.5 * (Math.log(oe[j]) + Math.log(oe[j + 1])));
  for (const key in acc) {
    const [sp, comp] = key.split('|'),
      a = acc[key],
      g = new Float64Array(nE);
    const idx = [];
    for (let j = 0; j < no; j++) if (a[j] > 0) idx.push(j);
    if (idx.length < 2) continue;
    const lo = oe[idx[0]],
      hi = oe[idx[idx.length - 1] + 1];
    for (let i = 0; i < nE; i++) {
      const x = Math.log(E[i]);
      if (E[i] < lo || E[i] > hi) continue;
      let k = 0;
      while (k < idx.length - 2 && lc[idx[k + 1]] < x) k++;
      const j1 = idx[k],
        j2 = idx[k + 1],
        f = Math.min(Math.max((x - lc[j1]) / (lc[j2] - lc[j1]), 0), 1);
      g[i] = Math.exp(Math.log(a[j1]) + f * (Math.log(a[j2]) - Math.log(a[j1])));
    }
    (data[sp] = data[sp] || {})[comp] = g;
  }
  flags.push(
    'Inside ' +
      t +
      ' g/cm² Al (Geant4 QBBC matrices, isotropic incidence; the Sun treated as isotropic). Curves keep the name of the outside population that produced them (e.g. "GCR" neutrons are made in the wall by GCR). Nuclei without their own matrix use the nearest heavier simulated ion with shifted fragment charges.',
  );
  return { E, data, flags, meta: res.meta };
}
