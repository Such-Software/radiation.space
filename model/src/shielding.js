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
 *   - For nuclei without their own matrix, shieldRep selects the next heavier ion through
 *     silicon, then silicon through calcium and iron through nickel. Fragment charges shift by ΔZ.
 *   - The packed matrices keep every output category and quantize values in steps of 0.06 dex.
 *     Incident protons and helium keep the simulation's 10 output bins per decade; the other
 *     incident species are merged to 5. The Python fold is the reference; the parity tests hold
 *     this one within 3 % of it.
 */

import { EL } from './constants.js';
import { binWeights } from './numerics.js';

const _tables = new WeakMap(); // per table: 'species|thickness' -> unpacked matrix

function _unpack(SH, sp, t) {
  let _shieldCache = _tables.get(SH);
  if (!_shieldCache) _tables.set(SH, (_shieldCache = {}));
  const key = sp + '|' + t;
  if (_shieldCache[key]) return _shieldCache[key];
  const ent = SH.species[sp],
    d = ent && ent.data[String(t)];
  if (!d) return null;
  const raw = typeof atob === 'function' ? atob(d.b64) : Buffer.from(d.b64, 'base64').toString('binary');
  const nb = ent.edges.length - 1,
    nc = SH.cats.length,
    m = ent.merge || 1, // output bins of SH.out_edges_log10 that one stored value covers
    rows = [];
  let p = 0;
  for (let i = 0; i < nb; i++) {
    const r = [];
    for (let c = 0; c < nc; c++) {
      const j0 = raw.charCodeAt(p++),
        n = raw.charCodeAt(p++),
        v = new Float64Array(n * m);
      for (let k = 0; k < n; k++) {
        const q = raw.charCodeAt(p++),
          x = q ? Math.pow(10, d.lmin + (q - 1) * SH.step) : 0;
        for (let u = 0; u < m; u++) v[k * m + u] = x;
      }
      r.push([j0 * m, v]);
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
  // Only the simulated thicknesses have matrices; anything else would come back empty, and an
  // empty result reads as "no radiation inside".
  if (!SH.thicknesses.includes(t))
    throw new Error(`shield: no matrices for ${t} g/cm2; the table holds ${SH.thicknesses.join(', ')}`);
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
  // Onto the energy grid: log-log between the centers of adjacent populated bins. A populated bin
  // beside an empty one keeps its value out to that edge and an empty bin stays empty, as in the
  // Python fold; bridging the gaps would invent flux in the sparse spectra of rare fragments.
  const lc = [];
  for (let j = 0; j < no; j++) lc.push(0.5 * (Math.log(oe[j]) + Math.log(oe[j + 1])));
  for (const key in acc) {
    const [sp, comp] = key.split('|'),
      a = acc[key],
      g = new Float64Array(nE);
    if (!a.some((x) => x > 0)) continue;
    let j = 0;
    for (let i = 0; i < nE; i++) {
      if (E[i] < oe[0] || E[i] > oe[no]) continue;
      while (j < no - 1 && oe[j + 1] <= E[i]) j++;
      if (!(a[j] > 0)) continue;
      const x = Math.log(E[i]),
        nb = Math.min(Math.max(j + (x >= lc[j] ? 1 : -1), 0), no - 1);
      g[i] =
        nb !== j && a[nb] > 0
          ? Math.exp(Math.log(a[j]) + ((x - lc[j]) / (lc[nb] - lc[j])) * (Math.log(a[nb]) - Math.log(a[j])))
          : a[j];
    }
    (data[sp] = data[sp] || {})[comp] = g;
  }
  flags.push(
    'Inside ' +
      t +
      ' g/cm² Al (Geant4 QBBC). We assume isotropic incidence for all sources, including the Sun. Curves identify the original source. For example, GCR neutrons form in the wall when cosmic rays strike it. For ions without a response matrix, we use a representative ion and shift the fragment charges.',
  );
  return { E, data, flags, meta: res.meta, shielded: t };
}
